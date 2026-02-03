import { PassThrough, pipeline as pipelineCb } from "stream";
import { promisify } from "util";
import { type DynamoDB } from "aws-sdk";
import moment from "moment";
import { afterAll, beforeAll, expect, vi } from "vitest";

import {
  FeatureTogglesV2,
  IUserWithData,
  RoleCode,
  S3UtilsV2,
  Time,
  Utils,
  type IContext,
  type ITravelArrangerOfInfo,
  type IUser,
  type IUserCostCenter,
} from "@core/common";
import type { ConfigRecord } from "@core/common/src/classes/Config";
import { EventStoreV1, type DynamoDBClient, type IDBEventItem } from "@core/dynamodb";
import { MockFeatureFlagsClient } from "@core/feature-flags/src/server";
import { Expect, LocalDynamoDBHelper, Mocks } from "@core/test-utils";
import {
  AppReviewsDDL,
  EventStoreDDL,
  FeatureTogglesDDL,
  ResetPasswordTokensDDL,
  UsersMappingDDL,
} from "@core/test-utils/src/DynamoSchemas";

import { API } from "../api";
import { EventStore } from "../EventStore";
import swagger from "../swagger.json";
import { Auth0Mock } from "./external-services";

process.env.USER_PASSWORD_RESET_KEY = Utils.newID();

const pipeline = promisify(pipelineCb);

export type ISnapshot = {
  ID: string;
  orgID: string;
  userID: string;
};

export type ICostCenterSnapshot = {
  archived: boolean;
  lastEventTimeStamp: string;
  name: string;
  externalID?: string;
  parentID?: string;
} & ISnapshot;

export const MULTI_ENTITY_EMAIL = "multi-entity@domain.domain";

vi.stubEnv("CID_LOG_LEVEL", "error");
export class CognitoMock {
  adminCreateUser(params) {
    expect(params.UserPoolId).to.exist;
    expect(params.Username).to.exist;
    expect(params.UserAttributes).to.exist;
    expect(params.MessageAction).to.equal("SUPPRESS");
    return {
      promise: function (): Promise<any> {
        return Promise.resolve({});
      },
    };
  }

  adminSetUserPassword(params) {
    expect(params.UserPoolId).to.exist;
    expect(params.Username).to.exist;
    expect(params.Password).to.exist;
    expect(params.Permanent).to.equal(true);
    return {
      promise: function (): Promise<any> {
        return Promise.resolve({});
      },
    };
  }

  adminDisableUser(params) {
    expect(params.UserPoolId).to.exist;
    expect(params.Username).to.exist;
    return {
      promise: function (): Promise<any> {
        return Promise.resolve({});
      },
    };
  }

  adminEnableUser(params) {
    expect(params.UserPoolId).to.exist;
    expect(params.Username).to.exist;
    return {
      promise: function (): Promise<any> {
        return Promise.resolve({});
      },
    };
  }

  adminDeleteUser(params) {
    expect(params.UserPoolId).to.exist;
    expect(params.Username).to.exist;
    return {
      promise: function (): Promise<any> {
        return Promise.resolve({});
      },
    };
  }

  adminUpdateUserAttributes(params) {
    expect(params.UserPoolId).to.exist;
    expect(params.Username).to.exist;
    expect(params.UserAttributes).to.exist;
    return {
      promise: function (): Promise<any> {
        return Promise.resolve({});
      },
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  updateUser = () => {};
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  unblockUser = () => {};

  adminGetUser(params) {
    expect(params.UserPoolId).to.exist;
    expect(params.Username).to.exist;
    return {
      promise: function (): Promise<any> {
        if (params.Username === MULTI_ENTITY_EMAIL) {
          return Promise.resolve({
            Enabled: true,
          });
        }
        throw {
          statusCode: 404,
          code: "UserNotFoundException",
        };
      },
    };
  }

  adminUserGlobalSignOut(params) {
    expect(params.UserPoolId).to.exist;
    expect(params.Username).to.exist;
    return {
      promise: function () {
        return Promise.resolve({});
      },
    };
  }
}

class MockRequest extends Mocks.ServiceRequest {
  // eslint-disable-next-line @typescript-eslint/require-await
  async send() {
    const segments = this.lambdaFunctionName.split("-");
    const [lambdaName] = segments;
    switch (lambdaName) {
      case "costcenters": {
        switch (this.resourcePath) {
          case "/v3.0/private": {
            if (this.httpMethod === "GET") {
              return allOrgCostCenters;
            }

            break;
          }

          case "/v3.0": {
            const costCenterIds = this.queryParams?.costcenterid || [];
            const includeSpenders = this.queryParams?.includeSpenders;
            const filteredCostCenters =
              allOrgCostCenters.filter((costCenter) => costCenterIds.includes(costCenter.ID)) || [];

            return filteredCostCenters.map((costCenter) => {
              const { spenders, ...costCenterWithNoSpenders } = costCenter;
              return includeSpenders ? costCenter : costCenterWithNoSpenders;
            });
          }
        }

        break;
      }
      case "users": {
        if (this.httpMethod === "GET" && this.resourcePath === "/v3.0/private") {
          return usersData;
        }
        break;
      }
      case "policies": {
        if (
          this.httpMethod === "GET" &&
          this.resourcePath === "/v3.0/rules" &&
          this.queryParams.type === "expenses.approval.setApprover.custom"
        ) {
          return [];
        }
        if (
          this.httpMethod === "GET" &&
          this.resourcePath === "/v3.0/rules" &&
          this.queryParams.type === "expenses.approval.setApprover.default"
        ) {
          return [
            createNewRule({ id: "000", userID: spender.ID, approverID: null }),
            createNewRule({ id: "001", userID: spenderEA.ID, approverID: spenderEA.ID }),
            createNewRule({ id: "002", userID: otherAdmin.ID, approverID: spender.ID }),
            createNewRule({ id: "003", userID: root.ID, approverID: spender.ID }),
          ];
        }
        break;
      }
      case "organizations": {
        if (
          this.httpMethod === "GET" &&
          this.resourcePath === "/v3.0/{organizationID}/cardprograms" &&
          this.pathParams.organizationID
        ) {
          return [];
        }
        if (
          this.httpMethod === "POST" &&
          this.resourcePath === "/v3.0/search/orgs/multientity/private"
        ) {
          const orgs = this.body?.orgIDs ?? [];

          return orgs.map((ID, i) => ({ ID, name: `Org ${i}` }));
        }
        break;
      }
      case "emails": {
        if (
          this.httpMethod == "POST" &&
          this.resourcePath == "/v3.0/validateemailaddress/private"
        ) {
          return { emailStatus: "deliverable" };
        }

        if (this.httpMethod === "POST" && this.resourcePath === "/v3.0/welcomeemail/private") {
          return {};
        }
        break;
      }
      case "utils": {
        if (this.httpMethod == "DELETE" && this.resourcePath == "/v3.0/emails/suppressed/{email}") {
          return {};
        }
        if (this.httpMethod == "POST" && this.resourcePath == "/v3.0/users/sanction/status") {
          return {};
        }
        break;
      }
      case "cards": {
        if (this.httpMethod === "POST" && this.resourcePath === "/v3.0/search") {
          return { items: [] };
        }

        if (this.httpMethod === "POST" && this.resourcePath === "/v3.0/requests/search") {
          return [];
        }
        break;
      }
      default:
        throw new Error(`unimplemented mock service handler ${this.lambdaFunctionName}`);
    }
  }
}

export const { UnitTestRequest, SNS, LambdaContext } = Mocks;

export const dynamoHelper = new LocalDynamoDBHelper("users");

export const ctx = Mocks.getMockContext({
  service: "users-tests",
  useLogger: true,
  params: {
    CognitoClient: new CognitoMock(),
    Auth0: Auth0Mock,
    dbClient: dynamoHelper.DBClientFactory(),
    eventStoreClient: EventStore.createEventStore(),
    DocumentClientFactory: dynamoHelper.DocumentClientFactory.bind(dynamoHelper),
    LambdaServiceRequest: MockRequest,
    OpenAPI: swagger,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    S3: Mocks.S3,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    SNS,
    s3UtilsV2: new S3UtilsV2(),
    IsUnitTest: true,
    featureFlags: new MockFeatureFlagsClient({
      keys: {
        "release-bulk-admin-lock-and-one-time-card-enhancements": false,
        "kill-switch-decommissioned-org": { enabled: false, message: "" },
        "migration-cognito-to-frontegg": "off",
        "release-effective-approver": false,
        "release-email-change": false,
        "release-manage-phone-numbers": false,
        "release-spotnana-default-approver": false,
        "release-card-reissuance-backend": false,
        "release-scheduled-card-limits": false,
        "release-advanced-card-controls-and-templates": false,
        "release-user-screening-timestamp": false,
      },
    }),
  },
  mockConfigs: {
    cognito: {
      keys: [],
      userPoolID: "test-user-pool",
      clientID: "test-client",
    },
    "auth0-config": {
      baseURI: "https://packmule.auth0.com",
      clientID: "zJ6ZjEQqH3c3Bgf6ogNXSZU7",
      clientSecret: "vGKjsD82sGFhP5_KC9EQRtYxuwjKYCJ4lktc6y0GWGOD0-M",
      domain: "packmule.auth0.com",
    },
    "emails/domains-to-ignore": ["example.com", ".domain"] as ConfigRecord,
    "emails/usebouncer-config": {
      url: "https://example.com",
      apikey: "secret-key",
      timeout: 10000,
    },
  },
});
Expect.exists(ctx.params);
export const api = new API(ctx.params);

ctx.user.hasToggle = () => true;

export const callAPI = (request) => UnitTestRequest.callAPI(api, request, ctx);

const testTables = {
  EventStore_dev: {
    partitionKeyName: "key",
    rangeKey: "timeStamp",
    entries: [],
  },
  UsersMapping_dev: {
    partitionKeyName: "key",
    entries: [],
  },
};

const ccEvents = [
  {
    key: "CenterID",
    entityType: "costCenter",
    eventType: "create",
    data: {
      spenders: [],
      approvers: [],
      ID: "Company",
      name: "Company",
      parentID: null,
      archived: false,
    },
  },
  {
    key: "CenterID",
    entityType: "costCenter",
    eventType: "create",
    data: {
      spenders: [],
      approvers: [],
      ID: "Admin",
      name: "Admin",
      parentID: "Company",
      archived: false,
    },
  },
  {
    key: "CenterID",
    entityType: "costCenter",
    eventType: "create",
    data: {
      spenders: [],
      approvers: [],
      ID: "Engineering",
      name: "Engineering",
      parentID: "Company",
      archived: false,
    },
  },
  {
    key: "CenterID",
    entityType: "costCenter",
    eventType: "create",
    data: {
      spenders: [],
      approvers: [],
      ID: "Bellevue",
      name: "Bellevue",
      parentID: "Engineering",
      archived: false,
    },
  },
  {
    key: "CenterID",
    entityType: "costCenter",
    eventType: "create",
    data: {
      spenders: [],
      approvers: [],
      ID: "Cloud",
      name: "Cloud",
      parentID: "Bellevue",
      archived: false,
    },
  },
  {
    key: "CenterID",
    entityType: "costCenter",
    eventType: "create",
    data: {
      spenders: [],
      approvers: [],
      ID: "Kitchener",
      name: "Kitchener",
      parentID: "Engineering",
      archived: false,
    },
  },
  {
    key: "CenterID",
    entityType: "costCenter",
    eventType: "create",
    data: {
      spenders: [],
      approvers: [],
      ID: "Sales",
      name: "Sales",
      parentID: "Company",
      archived: false,
    },
  },
];
// insert the cost centers now

// @ts-expect-error TS2322
testTables.EventStore_dev.entries = [...testTables.EventStore_dev.entries, ...ccEvents]; //SDB

export const createUser = (
  orgID: string,
  roles: RoleCode[],
  id: string,
  email: string,
  firstName: string,
  lastName: string,
  archived = false,
  delegateOf?: any,
  avatarBackgroundColor?: string,
  travelArrangerOfInfo?: ITravelArrangerOfInfo,
  costCenters?: IUserCostCenter[],
  defaultCostCenter?: IUserCostCenter,
  // eslint-disable-next-line max-params
): IUser => {
  //const email = `${id}@CenterID.domain`;
  const newUserEvent: IDBEventItem = {
    key: orgID,
    entityType: "user",
    eventType: "create",
    orgID,
    timeStamp: Time.now(),
    data: {
      archived,
      avatarBackgroundColor,
      emailAddress: email,
      emailStatus: "uncheck",
      firstName,
      ID: id,
      lastName,
      loginID: email.toLowerCase(),
      loginDecommissioned: false,
      loginRestricted: false,
      orgID,
      roles,
      cards: [],
      costCenters: [
        {
          ID: "fe056ad4-fef7-453e-aac3-caf679741174",
          name: "Costy McCosterson",
        },
        {
          ID: "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          name: "Extra Child",
        },
        {
          ID: "38609db3-1862-4ac2-b3db-95e8a60f1f03",
          name: "Extra Child 3",
        },
      ],
      defaultCostCenter: {
        ID: "fe056ad4-fef7-453e-aac3-caf679741174",
        name: "Costy McCosterson",
      },
      toggles: [],
    },
  };

  if (delegateOf) {
    newUserEvent.data.delegateOf = delegateOf;
  }

  if (travelArrangerOfInfo) {
    newUserEvent.data.travelArrangerOfInfo = travelArrangerOfInfo;
  }

  if (costCenters) {
    newUserEvent.data.costCenters = costCenters;
  }

  if (defaultCostCenter) {
    newUserEvent.data.defaultCostCenter = defaultCostCenter;
  }

  // @ts-expect-error TS2345
  testTables.EventStore_dev.entries.push(newUserEvent);

  return newUserEvent.data;
};

vi.stubEnv("CID_DB_ENV", "dev");
export const lambdaContext = LambdaContext;
export const usersData = Utils.loadJSON(__dirname + "/Users.json");
if (usersData.length != 27) {
  throw new Error("Users.json length has changed. Please ensure tests have been updated to match.");
}

export const userData = {
  TEST_SPENDER_ID: null,
  TEST_USER_NAME: "USER-FIRST-NAME",
  TEST_USER_SURNAME: "USER-SURNAME",
  TEST_USER_LOGIN: "UNIT_TEST_USER_LOGIN_ID",
  TEST_USER_ORG: "959cda07-d971-4bbe-818a-916e6112c84c",
  TEST_USER_PWD: "Password123",
  TEST_USER_EMAIL: "imalittleteacup@UNITTESTORG.com",
  TEST_USER_ROLES: ["SP"],
  TEST_USER_BILLING_ADDRESS: {
    address: "12345",
    address2: "",
    city: "Bellevue",
    state: "WA",
    postalCode: "98008",
    country: "USA",
  },
};

type IRawUserData = {
  ID: string;
  emailAddress: string;
  firstName: string;
  lastName: string;
  loginID: string;
  orgID: string;
  roles: RoleCode[];
  archived?: boolean;
  avatarBackgroundColor?: string;
  costCenters?: IUserCostCenter[];
  defaultCostCenter?: IUserCostCenter;
  delegateOf?: [string];
  toggles?: string[];
  travelArrangerOfInfo?: ITravelArrangerOfInfo;
};

export const createUserFromData = (data: IRawUserData) => {
  return createUser(
    data.orgID,
    data.roles,
    data.ID,
    data.emailAddress,
    data.firstName,
    data.lastName,
    data.archived,
    data.delegateOf,
    data.avatarBackgroundColor,
    data.travelArrangerOfInfo,
    data.costCenters,
    data.defaultCostCenter,
  );
};

const otherAdminProfile: IRawUserData = {
  emailAddress: "orgAdmin.email@OTHERORG.com",
  firstName: "orgAdmin",
  lastName: "orgAdmin-last",
  loginID: "orgAdmin.email@OTHERORG.com",
  orgID: "OTHERORG",
  roles: [RoleCode.FM],
  ID: Utils.newID(),
  toggles: ["multiEntity"],
};

export const spender = createUserFromData(usersData[0]);
export const spenderEA = createUserFromData(usersData[1]);
export const spenderBV = createUserFromData(usersData[2]);
export const oldSpender = createUserFromData(usersData[3]);
delete oldSpender.emailStatus; // remove this field to force the shape
export const admin = createUserFromData(usersData[4]);
export const fm = createUserFromData(usersData[5]);
export const otherAdmin = createUserFromData(otherAdminProfile);
export const airCanadaAdmin = createUserFromData(usersData[6]);
export const airCanadaFM = createUserFromData(usersData[7]);
export const root = createUserFromData(usersData[8]);
export const deactivatedUser = createUserFromData(usersData[9]);
export const travelArranger = createUserFromData(usersData[10]);
export const travelArrangerEmployeesCompany = createUserFromData(usersData[11]);
export const travelArrangerEmployeesCostCenters = createUserFromData(usersData[12]);
export const travelArrangerGuestTravelersCompany = createUserFromData(usersData[13]);
export const travelArrangerGuestTravelersCostCenters = createUserFromData(usersData[14]);
export const travelArrangerUsers = createUserFromData(usersData[15]);
export const travelArrangerAllUsersCompany = createUserFromData(usersData[16]);
export const travelArrangerAllUsersCostCenters = createUserFromData(usersData[17]);
export const travelManager = createUserFromData(usersData[18]);
export const traveler19 = createUserFromData(usersData[19]);
export const traveler20 = createUserFromData(usersData[20]);
export const traveler21 = createUserFromData(usersData[21]);
export const traveler22 = createUserFromData(usersData[22]);
export const employee23 = createUserFromData(usersData[23]);
export const employee24 = createUserFromData(usersData[24]);
export const employee25 = createUserFromData(usersData[25]);
export const guest = createUserFromData(usersData[26]);

export const CHARACTER_LIMIT = {
  firstName: 15,
  lastName: 20,
  address: 30,
} as const;

const configBucket = "MockConfigBucket";

vi.stubEnv("TSID_ENVIRONMENT", ctx.env);
vi.stubEnv("CID_CONFIG_BUCKET", configBucket);

(Mocks.S3.prototype as any).getSignedUrlPromise = promisify(
  // eslint-disable-next-line @typescript-eslint/no-misused-promises
  Mocks.S3.prototype.getSignedUrl.bind(this),
);
(Mocks.S3.prototype as any).upload = (params, done?: any) => {
  if (!done)
    return {
      promise: async () => {
        const s3 = new Mocks.S3({ region: "us-west-2" });
        const stream = params.Body;
        const streamWriteable = new PassThrough({
          objectMode: true,
          highWaterMark: 16 * 1024 * 1024,
        });

        await pipeline(stream, streamWriteable);

        let fileBuffer = Buffer.alloc(0);
        for await (const chunk of streamWriteable) {
          fileBuffer = Buffer.concat([fileBuffer, chunk]);
        }

        params.Body = fileBuffer;

        const res = s3.putObject(params).promise();
        return { promise: async () => await res };
      },
    };
};
(Mocks.S3.prototype as any).deleteObject = (params, done?: any) => {
  if (!done)
    return {
      promise: () => promisify(Mocks.S3.prototype.deleteObject.bind(Mocks.S3.prototype)),
    };
};

export const formatSNSEvent = (event: IDBEventItem) => {
  return {
    Records: [
      {
        Sns: {
          Type: "Notification",
          // @ts-expect-error TS18048
          TopicArn: `arn:aws:sns:us-west-2:555555555555:eventbus-${event.entityType.toLowerCase()}-${event.eventType.toLowerCase()}-dev`,
          Subject: event.key,
          Message: JSON.stringify(event),
        },
        EventSource: "aws:sns",
        EventVersion: 1,
        // @ts-expect-error TS18048
        EventSubscriptionArn: `arn:aws:sns:us-west-2:555555555555:eventbus-${event.entityType.toLowerCase()}-${event.eventType.toLowerCase()}-dev:5555-5555-5555-5555`,
      },
    ],
  };
};

const tableSchemas: DynamoDB.DocumentClient.CreateTableInput[] = [
  AppReviewsDDL,
  EventStoreDDL,
  FeatureTogglesDDL,
  ResetPasswordTokensDDL,
  UsersMappingDDL,
];

export const clearTables = async () => {
  for (const tableName in testTables) {
    const table = testTables[tableName];
    await dynamoHelper.purgeTable(tableName, ctx, table.partitionKeyName, table.rangeKey);
  }
};

export const rebuildTables = async () => {
  await dynamoHelper.TearDownThenSetup(ctx, ...tableSchemas);
};

export const addEvent = async ({
  orgID,
  eventType,
  entityID,
  data,
}: {
  data;
  entityID;
  eventType;
  orgID;
}): Promise<void> => {
  Expect.exists(ctx.params);
  const { eventStoreClient } = ctx.params;
  const event = eventStoreClient.createEvent(eventType, orgID, { ID: entityID, ...data });
  await eventStoreClient.writeEvent(event, ctx);
  const snsEvent = formatSNSEvent(event);
  await api.invoke(snsEvent, lambdaContext);
};

export const addRuleEvent = async ({
  orgID,
  eventType,
  data,
  context,
}: {
  context: IContext;
  data;
  eventType;
  orgID;
}): Promise<any> => {
  const client = new EventStoreV1(
    "rule",
    "ID",
    "UsersMapping",
    () => {
      return;
    },
    context,
  );
  const event = client.createEvent(eventType, orgID, data);
  await client.writeEvent(event, context);
  const snsEvent = formatSNSEvent(event);
  await api.invoke(snsEvent, lambdaContext);
};

const populateTables = async () => {
  // push in our known state

  Expect.exists(ctx.params);
  const db = ctx.params.dbClient as DynamoDBClient;
  for (const tableName in testTables) {
    switch (tableName) {
      case "EventStore_dev":
        {
          for (const event of testTables[tableName].entries) {
            // add to the EventStore
            const timeStamp = moment.utc().toISOString();
            const writeEvent = {
              // @ts-expect-error TS2698
              ...event,
              timeStamp,
              // @ts-expect-error TS2339
              entityTypeTimeStamp: event.entityType + "|" + timeStamp,
            };

            await db.write({
              tableName: "EventStore",
              itemToPut: writeEvent,
            });

            // simulate eventBus
            const snsEvent = formatSNSEvent(event);
            await api.invoke(snsEvent, lambdaContext);
          }
        }
        continue;

      case "UsersMapping_dev":
        {
          for (const item of testTables.UsersMapping_dev.entries) {
            await db.write({
              tableName: "UsersMapping",
              itemToPut: item,
            });
          }
        }
        continue;
    }
  }
};

export const setupFeatureToggles = () => {
  let userHasStub, orgHasStub, getDBInstanceStub, getTableNameStub, getForOrgStub;
  beforeAll(() => {
    userHasStub = vi.spyOn(FeatureTogglesV2, "userHasToggle").mockResolvedValue(true);
    orgHasStub = vi.spyOn(FeatureTogglesV2, "orgHasToggle").mockResolvedValue(true);
    getDBInstanceStub = vi.spyOn(FeatureTogglesV2, "getDBInstance").mockImplementation(() => {
      return dynamoHelper.DocumentClientFactory(ctx);
    });
    getTableNameStub = vi.spyOn(FeatureTogglesV2, "getTableName").mockImplementation(() => {
      return dynamoHelper.getTableName(FeatureTogglesV2.TABLE, ctx);
    });
    getForOrgStub = vi.spyOn(FeatureTogglesV2, "getForOrg").mockImplementation(() => {
      // This is a list of feature toggles pulled from the test suite while it was still grabbing
      // this data from the "live" dev dynamodb in AWS. It needs to be cleaned up.
      return Promise.resolve([
        // Confirmed needed for tests
        "expenses.reimbursement.direct", // unit-export.test.ts
        "multiEntity", // unit-export.test.ts
        // Maybe safe to remove
        "bulk.expense.unarchive",
        "expense.export.cardLast4",
        "expense.export.employeeID",
        "expense.export.formDriven",
        "expense.mileage",
        "expense.outOfPocket",
        "expense.types.useRecommendationService",
        "ios.mileage.gmaps",
        "toggle.min",
        "toggle.min2",
        "toggle.min3",
        "web.ui.change.avatar.photo",
        "web.ui.change.avatar",
        "web.ui.mileage.gmaps",
        "web.ui.reimbursements.userpolicy",
        "web.ui.spotnana.iframe.newPolicy",
        "web.ui.spotnana.iframe",
        "web.ui.tripsHub",
      ]);
    });
  });
  afterAll(() => {
    userHasStub.mockRestore();
    orgHasStub.mockRestore();
    getDBInstanceStub.mockRestore();
    getDBInstanceStub = undefined;
    getTableNameStub.mockRestore();
    getTableNameStub = undefined;
    getForOrgStub.mockRestore();
    getForOrgStub = undefined;
  });
};

export function setup(...additionalSetup) {
  setupFeatureToggles();
  beforeAll(async () => {
    await setupBase();
    for (const setupFunc of additionalSetup) {
      await setupFunc();
    }
  });
}

export const refreshTables = async function () {
  await clearTables();
  await populateTables();
};

export const addMockSnapshot = async (projection: IUser) => {
  const snapshot: IUserWithData = {
    ...projection,
    key: projection.ID,
    loginID: projection.loginID.toLowerCase(),
    orgID: projection.orgID,
    timeStamp: Time.now(),
  };
  Expect.exists(ctx.params);
  const db = ctx.params.dbClient as DynamoDBClient;
  return await db.write({
    tableName: "UsersMapping",
    itemToPut: {
      ...snapshot,
      defaultApproverName: projection?.defaultApprover?.name || "!",
      defaultCostCenterName: projection?.defaultCostCenter?.name,
    },
  });
};

export const createNewRule = ({
  id,
  userID,
  approverID,
  isDeleted = false,
}: {
  approverID;
  id: string;
  userID: string;
  isDeleted?: boolean;
}) => ({
  ID: id,
  type: "expenses.approval.setApprover.default",
  orgID: ctx.user.orgID,
  evaluation: {
    if: "all",
    conditions: [
      {
        operator: "eq",
        property: "userID",
        value: userID,
      },
      {
        operator: "neq",
        property: "currentApprover.user.ID",
        value: approverID,
      },
    ],
    actions: [
      {
        operator: "setApproverToSpecificUser",
        approver: {
          ID: approverID,
        },
      },
    ],
  },
  status: "active",
  isDeleted,
});

export const createNewCustomRule = ({
  id,
  userID,
  approvers,
  isDeleted = false,
}: {
  approvers;
  id: string;
  userID: string;
  isDeleted?: boolean;
}) => ({
  ID: id,
  type: "expenses.approval.setApprover.custom",
  orgID: ctx.user.orgID,
  evaluation: {
    if: "all",
    conditions: [
      {
        operator: "eq",
        property: "userID",
        value: userID,
      },
    ],
    actions: [
      {
        operator: "setApprover",
        approvers,
      },
    ],
  },
  status: "active",
  isDeleted,
});

export const allOrgCostCenters = [
  {
    ID: "fe056ad4-fef7-453e-aac3-caf679741174",
    spenders: [],
    approvers: [],
    name: "Costy McCosterson",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f77",
    spenders: [],
    approvers: [],
    name: "Extra Child",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f03",
    spenders: [],
    approvers: [],
    name: "Extra Child 3",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f04",
    spenders: [],
    approvers: [],
    name: "Extra Child 4",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f05",
    spenders: [],
    approvers: [],
    name: "Extra Child 5",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f06",
    spenders: [],
    approvers: [],
    name: "Extra Child 6",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f07",
    spenders: [],
    approvers: [],
    name: "Extra Child 7",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f08",
    spenders: [],
    approvers: [],
    name: "Extra Child 8",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f09",
    spenders: [],
    approvers: [],
    name: "Extra Child 9",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f10",
    spenders: [],
    approvers: [],
    name: "Extra Child 10",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f11",
    spenders: [],
    approvers: [],
    name: "Extra Child 11",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f12",
    spenders: [],
    approvers: [],
    name: "Extra Child 12",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f13",
    spenders: [],
    approvers: [],
    name: "Extra Child 13",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f14",
    spenders: [],
    approvers: [],
    name: "Extra Child 14",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f15",
    spenders: [],
    approvers: [],
    name: "Extra Child 15",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f16",
    spenders: [],
    approvers: [],
    name: "Extra Child 16",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f17",
    spenders: [],
    approvers: [],
    name: "Extra Child 17",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f18",
    spenders: [],
    approvers: [],
    name: "Extra Child 18",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f19",
    spenders: [],
    approvers: [],
    name: "Extra Child 19",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f20",
    spenders: [],
    approvers: [],
    name: "Extra Child 20",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f21",
    spenders: [],
    approvers: [],
    name: "Extra Child 21",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f22",
    spenders: [],
    approvers: [],
    name: "Extra Child 22",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f23",
    spenders: [],
    approvers: [],
    name: "Extra Child 23",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f24",
    spenders: [],
    approvers: [],
    name: "Extra Child 24",
    archived: false,
    parentID: "root",
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f25",
    spenders: [],
    approvers: [],
    name: "Extra Child 25",
    archived: false,
    parentID: "root",
  },
  {
    ID: "root",
    spenders: [],
    approvers: [],
    name: "Root",
    archived: false,
  },
  {
    ID: "38609db3-1862-4ac2-b3db-95e8a60f1f33",
    spenders: [],
    approvers: [],
    name: "Archived Cost Center",
    archived: true,
    parentID: "root",
  },
  {
    archived: false,
    name: "Engineering",
    parentID: "root",
    spenders: ["ID-user-21-T.email@UNITTESTORG.com", "ID-user-24-E.email@UNITTESTORG.com"],
    approvers: [],
    ID: "b49a2058-4aca-4011-9f74-994194931623",
  },
  {
    name: "Engineering 2",
    archived: false,
    parentID: "root",
    spenders: ["ID-user-20-T.email@UNITTESTORG.com", "ID-user-22-T.email@UNITTESTORG.com"],
    approvers: [],
    ID: "6b1e2e11-fd06-4ff0-9013-c5153ff71982",
  },
  {
    name: "Sepulkariy",
    archived: false,
    parentID: "root",
    spenders: [
      "ID-user-20-T.email@UNITTESTORG.com",
      "ID-user-21-T.email@UNITTESTORG.com",
      "ID-user-23-E.email@UNITTESTORG.com",
      "ID-user-24-E.email@UNITTESTORG.com",
    ],
    approvers: [],
    ID: "9a2b0e17-a0bf-4511-9da2-0117d00d6ca6",
  },
  {
    archived: false,
    name: "Sepulkariy 2",
    parentID: "root",
    spenders: ["ID-user-21-T.email@UNITTESTORG.com", "ID-user-24-E.email@UNITTESTORG.com"],
    approvers: [],
    ID: "6d165aa5-5b75-4480-ad82-ab21acf4c135",
  },
];

let lastEvent;
export async function receiveEventBusEvent(context, shiftEventNumber = 1): Promise<void> {
  const { eventStoreClient } = context.params;
  const events = await eventStoreClient.getEvents(context.user.orgID, context);
  const topEvent = events[events.length - shiftEventNumber];
  if (topEvent && topEvent !== lastEvent) {
    lastEvent = topEvent;
    const event = formatSNSEvent(lastEvent);
    await api.invoke(event, lambdaContext);
  }
}

export function getBucketName() {
  return "cid-dev-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f";
}

export class S3 {
  static async getObject(params) {
    return new Promise((resolve, reject) => {
      const s3 = new Mocks.S3({ region: "us-west-2" });
      s3.getObject(params, (err, data) => {
        return err ? reject(err) : resolve(data);
      });
    });
  }

  static async putObject(params) {
    return new Promise((resolve, reject) => {
      const s3 = new Mocks.S3({ region: "us-west-2" });
      s3.putObject(params, (err) => {
        return err ? reject(err) : resolve(true);
      });
    });
  }
}

/** @deprecated Stop bypassing Config and queryConfig to store config files! */
const uploadToMockS3 = async (params) => {
  const s3 = new Mocks.S3({ region: "us-west-2" });
  await s3.putObject(params).promise();
  //Make sure it was added to the bucket properly.
  await s3.getObject({ Bucket: params.Bucket, Key: params.Key }).promise();
};

export const setupBase = async () => {
  // Put a bunch of configs into our mock S3 because this lib doesn't use the actual Config class for certain things.
  const auth0Params = {
    Bucket: configBucket,
    Key: "auth0-config.json",
    Body: Buffer.from(JSON.stringify(ctx.params!.mockConfigs["auth0-config"])),
  };
  await uploadToMockS3(auth0Params);

  const usebouncerParams = {
    Bucket: configBucket,
    Key: "emails/usebouncer-config.json",
    Body: JSON.stringify(ctx.params!.mockConfigs["emails/usebouncer-config"]),
  };
  await uploadToMockS3(usebouncerParams);

  const ignoredDomainsParams = {
    Bucket: configBucket,
    Key: "emails/domains-to-ignore.json",
    Body: JSON.stringify(ctx.params!.mockConfigs["emails/domains-to-ignore"]),
  };
  await uploadToMockS3(ignoredDomainsParams);

  await rebuildTables();
};
