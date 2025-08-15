import { expect, vi } from "vitest";

import { clearCache } from "@core/cache-injector";
import type { ApprovalStatusType, IExpense } from "@core/center-sdk";
import { RoleCode, S3UtilsV2, Utils, type IContext, type IUser } from "@core/common";
import { getDBClient, type IV1Event } from "@core/dynamodb";
import { MongoInstance, type IDatabaseCreate, type IMongoConfig } from "@core/mongo";
import { QueueType } from "@core/sqs";
import { Expect, LocalDynamoDBHelper, Mocks, MockSQSClient, testLog } from "@core/test-utils";
import { EventStoreDDL, PoliciesDDL, RulesDDL } from "@core/test-utils/src/DynamoSchemas";

import { API } from "../api";
import { ElasticClient } from "../Elastic";
import { DEFAULT_APPROVER_LOOKUP_KEY } from "../engine/Actions";
import { EventStore as EventStoreClient } from "../EventStore";
import type { IEvaluatedRuleListItem, IRuleListItemView, RuleType } from "../rules";
import { TravelPolicyCollection, TravelPolicyRuleGroupCollection } from "../schema";
import OpenAPI from "../swagger.json";
import { ExpenseEventType } from "../Types";
import { MockServiceRequest, Users } from "./external-services";
import approvalRules from "./mockSchemas/approval-rules-mapping.json";
import multiSetElastic from "./mockSchemas/multisetelastic-mapping-v2.json";

const [ApprovalRulesMapping] = Object.values(approvalRules);

const [MappingRulesMapping] = Object.values(multiSetElastic);

export const { UnitTestRequest, SNS, S3 } = Mocks;
vi.stubEnv("CID_LOG_LEVEL", "error");

export const MONGO_DB_NAME = "policies-tests";

export const dynamoHelper = new LocalDynamoDBHelper("policies");

export const ctx = Mocks.getMockContext({
  service: "policies",
  useLogger: false,
  params: {
    dbClient: dynamoHelper.DBClientFactory(),
    DwollaTransferLegacyClient: new MockSQSClient({
      type: QueueType.DwollaTransferLegacy,
      name: "dwolla-transfer-legacy.fifo",
    }),
    LambdaServiceRequest: MockServiceRequest,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    SNS,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    S3,
    ElasticClient: new ElasticClient("elastic/actions-multiset-elastic-config.json"),
    IsUnitTest: true,
    s3UtilsV2: new S3UtilsV2(),
    eventStoreClient: EventStoreClient.createEventStore(),
    OpenAPI,
  },
  mockConfigs: {
    mongodb: {
      privateEndpoint: "mongodb://localhost:27017",
      defaultDatabase: MONGO_DB_NAME,
    } as IMongoConfig,
    "elastic/actions-multiset-elastic-config": {
      elasticClusterUri: "http://localhost:9200",
      indexName: "multiset_policies",
      excludeFields: ["approvals", "events", "splits"],
      rejectUnauthorized: false,
    },
  },
});
export const api = new API(ctx.params);

export const callAPI = (request) => UnitTestRequest.callAPI(api, request, ctx);

export const financeManager = Users.create({
  lastName: "Manager",
  firstName: "Finance",
  roles: [RoleCode.FM],
  costCenterIDs: ["Company"],
  cards: [{ ID: "id-financemanager-card" }],
  emailAddress: "FM@test.policies",
});
export const approver1 = Users.create({
  lastName: "One",
  firstName: "Approver",
  roles: [RoleCode.SP, RoleCode.EA],
  costCenterIDs: ["Engineering"],
  cards: [],
  emailAddress: "AppOne@test.policies",
});
export const approver2 = Users.create({
  lastName: "Two",
  firstName: "Approver",
  roles: [RoleCode.SP, RoleCode.EA],
  costCenterIDs: ["Engineering"],
  cards: [],
  emailAddress: "TwoApp@test.policies",
});
export const approver3 = Users.create({
  lastName: "Three",
  firstName: "Approver",
  roles: [RoleCode.SP, RoleCode.EA],
  costCenterIDs: ["Engineering"],
  cards: [],
  emailAddress: "ThreeApp@test.policies",
});
Users.create({
  lastName: "Four",
  firstName: "Approver",
  roles: [RoleCode.SP, RoleCode.EA],
  costCenterIDs: ["Engineering"],
  cards: [],
  emailAddress: "FourApp@test.policies",
  defaultApprover: null,
  ID: DEFAULT_APPROVER_LOOKUP_KEY,
});
export const spender = Users.create({
  lastName: "Dudette",
  firstName: "Spender",
  roles: [RoleCode.SP],
  costCenterIDs: ["Engineering"],
  cards: [{ ID: "id-closed-card" }, { ID: "id-spender-card" }],
  emailAddress: "DSpenser@test.policies",
  defaultApprover: null,
  ID: null,
  integrationInfo: {
    dwolla: { externalID: Utils.newID(), fundingSources: [{ id: Utils.newID() }] },
  },
});
export const chainRuleSpender = Users.create({
  lastName: "Chained",
  firstName: "Spender",
  roles: [RoleCode.SP],
  costCenterIDs: ["Engineering"],
  cards: [{ ID: "id-chainedspender-card" }],
  emailAddress: "CSpender@test.policies",
  defaultApprover: {
    name: approver3.fullName,
    ID: approver3.ID,
  },
});
export const spender1 = Users.create({
  lastName: "Dude",
  firstName: "Spender",
  roles: [RoleCode.SP],
  costCenterIDs: ["Engineering"],
  cards: [{ ID: "id-closed-card" }, { ID: "id-spender-card" }],
  emailAddress: "Dude1@test.policies",
});
export const spender2 = Users.create({
  lastName: "Dude",
  firstName: "Spender2",
  roles: [RoleCode.SP],
  costCenterIDs: ["Engineering"],
  cards: [{ ID: "id-closed-card" }, { ID: "id-spender-card" }],
  emailAddress: "Dude2@test.policies",
});
export const spender3 = Users.create({
  lastName: "Dude",
  firstName: "Spender3",
  roles: [RoleCode.SP],
  costCenterIDs: ["Engineering"],
  cards: [{ ID: "id-closed-card" }, { ID: "id-spender-card" }],
  emailAddress: "Dude3@test.policies",
});
export const spender4 = Users.create({
  lastName: "Dude",
  firstName: "Spender4",
  roles: [RoleCode.SP],
  costCenterIDs: ["Engineering"],
  cards: [{ ID: "id-closed-card" }, { ID: "id-spender-card" }],
  emailAddress: "Dude4@test.policies",
});
export const spender5 = Users.create({
  lastName: "Dude",
  firstName: "Spender5",
  roles: [RoleCode.SP],
  costCenterIDs: ["Engineering"],
  cards: [{ ID: "id-closed-card" }, { ID: "id-spender-card" }],
  emailAddress: "Dude5@test.policies",
});
export const travelArranger = Users.create({
  lastName: "Travel",
  firstName: "Arranger",
  roles: [RoleCode.SP, RoleCode.travelArranger],
  costCenterIDs: ["Engineering"],
  cards: [{ ID: "id-closed-card" }, { ID: "id-spender-card" }],
  emailAddress: "travelArranger@test.policies",
  defaultApprover: null,
  ID: null,
  integrationInfo: null,
  travelArrangerOf: [{ ID: spender4.ID }],
});
export const travelManager = Users.create({
  lastName: "Travel",
  firstName: "Manager",
  roles: [RoleCode.SP, RoleCode.TM],
  costCenterIDs: ["Engineering"],
  cards: [{ ID: "id-closed-card" }, { ID: "id-spender-card" }],
  emailAddress: "travelManager@test.policies",
  defaultApprover: null,
  ID: null,
  integrationInfo: null,
  travelArrangerOf: [{ ID: spender4.ID! }],
});
export const guestTraveler1 = Users.create({
  lastName: "Traveler",
  firstName: "Guest",
  roles: [RoleCode.guestTraveler, RoleCode.SP],
  costCenterIDs: ["Engineering"],
  cards: [],
  emailAddress: "guestTraveler1@test.policies",
});
ctx.user.orgID = financeManager.orgID!;

export async function setup() {
  await dynamoHelper.TearDownThenSetup(ctx, EventStoreDDL, RulesDDL, PoliciesDDL);

  if (!api.params?.ElasticClient) {
    throw "Missing params dependency ElasticClient";
  }

  // re-create approval-rules index
  const approvalRulesIndexName = "approval-rules";
  const checkIndexReponse = await api.params.ElasticClient.CheckIndex(approvalRulesIndexName);
  if (checkIndexReponse.body) {
    await api.params.ElasticClient.DeleteIndex(approvalRulesIndexName);
  }
  await api.params.ElasticClient.CreateIndex(approvalRulesIndexName, ApprovalRulesMapping);

  // re-create mapping-rules index
  const mappingRulesIndexName = "multisetelastic_dev_v2";
  const checkMappingIndexReponse = await api.params.ElasticClient.CheckIndex(mappingRulesIndexName);
  if (checkMappingIndexReponse.body) {
    await api.params.ElasticClient.DeleteIndex(mappingRulesIndexName);
  }
  await api.params.ElasticClient.CreateIndex(mappingRulesIndexName, MappingRulesMapping);
}

export const MONGO_COLLECTIONS = [TravelPolicyCollection, TravelPolicyRuleGroupCollection];

export async function setupMongo() {
  const params: IDatabaseCreate = {
    name: MONGO_DB_NAME,
    collections: MONGO_COLLECTIONS,
  };

  await MongoInstance.createDatabase(ctx, params, true);
}

export async function teardown() {
  await dynamoHelper.Cleanup();
  // Close mongodb connection or it won't let the unit test process exit.
  await MongoInstance.close();
}

export class ExpensePolicies {
  static async getAll(expectedStatusCode) {
    const request: any = { httpMethod: "GET", url: "/v3.0" };
    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }
}

export class Rules {
  static async create(rule, expectedStatusCode) {
    testLog("Creating rule...");

    const request = {
      httpMethod: "POST",
      url: "/v3.0/rules",
      body: rule,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body.ID).to.exist;
    }

    return response;
  }

  static async createBulk(rules, expectedStatusCode) {
    testLog("Creating rules...");

    const request = {
      httpMethod: "POST",
      url: "/v3.0/rules/bulk",
      body: rules,
    };

    const response = await UnitTestRequest.callAPI<{ ruleID: unknown; success: boolean }[]>(
      api,
      request,
      ctx,
    );
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      Expect.exists(response.body);
      response.body.forEach((item) => {
        if (item.success) {
          expect(item.ruleID).to.exist;
        } else {
          expect(item).to.not.have.property("ruleID");
        }
      });
    }

    return response;
  }

  static async update(ruleID, requestBody, expectedStatusCode) {
    testLog(`Updating rule ${ruleID}...`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/rules/{ruleID}",
      pathParams: { ruleID },
      body: requestBody,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async updateRules(requestBody, expectedStatusCode) {
    testLog("Updating rules...");

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/rules",
      body: requestBody,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async getByID(ruleID, expectedStatusCode) {
    testLog(`Getting rule ${ruleID}...`);

    const request = {
      httpMethod: "GET",
      url: "/v3.0/rules/{ruleID}",
      pathParams: { ruleID },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(ruleID);
    }

    return response;
  }

  static async getAll(expectedStatusCode) {
    testLog("Getting all rules...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/rules",
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async getByType(type: RuleType, expectedStatusCode) {
    testLog("Getting rules by type...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/rules",
      queryParams: { type },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async getOrderByType(type: RuleType, expectedStatusCode) {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/order/rules/{type}",
      pathParams: { type },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async setOrderByType(type: RuleType, ruleIDs: string[], expectedStatusCode) {
    const request = {
      httpMethod: "PUT",
      url: "/v3.0/order/rules/{type}",
      pathParams: { type },
      body: {
        ruleIDs,
      },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async delete(ruleID, expectedStatusCode, queryParams?) {
    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/rules/{ruleID}",
      pathParams: { ruleID },
      queryParams,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async getRuleItemByID(ruleID, itemID, expectedStatusCode) {
    testLog(`Getting rule item ${itemID} from rule ${ruleID}...`);

    const request = {
      httpMethod: "GET",
      url: "/v3.0/rules/{ruleID}/items/{itemID}",
      pathParams: { ruleID, itemID },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(itemID);
    }

    return response;
  }

  static async getRuleItemsByRuleID({
    expectedStatusCode,
    ruleID,
    offset,
    limit,
  }: {
    expectedStatusCode: number;
    ruleID: string;
    limit?: number;
    offset?: string;
  }) {
    testLog(`Getting rule items for rule ${ruleID}...`);

    const request = {
      httpMethod: "GET",
      url: "/v3.0/rules/{ruleID}/items",
      pathParams: { ruleID },
      queryParams:
        limit || offset
          ? {
              limit,
              offset,
            }
          : undefined,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body.items).to.be.an("array");
    }

    return response;
  }

  static async createRuleItem(ruleID, ruleItem, expectedStatusCode) {
    testLog("Creating rule item...");

    const request = {
      httpMethod: "POST",
      url: "/v3.0/rules/{ruleID}/items",
      pathParams: { ruleID },
      body: ruleItem,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body.ID).to.exist;
      // await EventBus.receiveEvent();
    }

    return response;
  }

  static async updateRuleItem({
    ruleID,
    itemID,
    requestBody,
    expectedStatusCode,
  }: {
    expectedStatusCode: number;
    itemID: string;
    requestBody: unknown;
    ruleID: string;
  }) {
    testLog(`Updating rule item ${itemID} in rule ${ruleID}...`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/rules/{ruleID}/items/{itemID}",
      pathParams: { ruleID, itemID },
      body: requestBody,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    // if (response.statusCode >= 200 && response.statusCode < 300) {
    // 	await EventBus.receiveEvent();
    // }
    return response;
  }

  static async deleteRuleItem(ruleID, itemIDs, expectedStatusCode) {
    testLog(`Deleting rule items ${itemIDs} in rule ${ruleID}...`);

    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/rules/{ruleID}/items",
      pathParams: { ruleID },
      body: { itemIDs },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async restore(ruleID, expectedStatusCode) {
    const request = {
      httpMethod: "PUT",
      url: "/v3.0/rules/{ruleID}/status",
      pathParams: { ruleID },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async updateMappingRuleItems(ruleID, requestBody, expectedStatusCode) {
    testLog(`Updating mapping rule items in rule ${ruleID}`);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/rules/{ruleID}/items/bulksetvalue",
      pathParams: { ruleID },
      body: requestBody,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static async validateRule(ruleID, expectedStatusCode) {
    testLog(`Validating rule items for rule ${ruleID}...`);

    const request = {
      httpMethod: "POST",
      url: "/v3.0/rules/{ruleID}/items/validate",
      pathParams: { ruleID },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }

  static checkValidatedRuleItems(
    ruleItemsToCheck: IRuleListItemView[],
    correctRuleItemSet: Record<string, Partial<IEvaluatedRuleListItem>[]>,
  ) {
    const ruleItemsToCheckMap = ruleItemsToCheck.reduce(
      (res, item) => ((res[item.ID] = item), res),
      {},
    );
    // check duplicated items
    // @ts-expect-error TS18048
    correctRuleItemSet.duplicated.forEach((duplicate) => {
      // @ts-expect-error TS2538
      const validatedItem = ruleItemsToCheckMap[duplicate.ID];
      expect(validatedItem).to.exist;
      expect(validatedItem.validationErrors).to.be.an("array");
      expect(validatedItem.validationErrors).to.deep.equal(["duplicated"]);
    });
    // check invalid items
    // @ts-expect-error TS18048
    correctRuleItemSet.invalid.forEach((invalid) => {
      // @ts-expect-error TS2538
      const validatedItem = ruleItemsToCheckMap[invalid.ID];
      expect(validatedItem).to.exist;
      expect(validatedItem.validationErrors).to.be.an("array");
      expect(validatedItem.validationErrors).to.deep.equal(["invalid"]);
    });
    // check invalid and duplicated items
    // @ts-expect-error TS18048
    correctRuleItemSet.invalidDuplicated.forEach((invalid) => {
      // @ts-expect-error TS2538
      const validatedItem = ruleItemsToCheckMap[invalid.ID];
      expect(validatedItem).to.exist;
      expect(validatedItem.validationErrors).to.be.an("array");
      expect(validatedItem.validationErrors).to.have.deep.members(["duplicated", "invalid"]);
    });
    // check valid items
    // @ts-expect-error TS18048
    correctRuleItemSet.valid.forEach((valid) => {
      // @ts-expect-error TS2538
      const validatedItem = ruleItemsToCheckMap[valid.ID];
      expect(validatedItem).to.exist;
      expect(validatedItem.validationErrors).to.be.an("undefined");
    });
  }

  static async importRules({
    orgid,
    rule,
    source = "json",
    expectedStatusCode = 200,
  }: {
    expectedStatusCode: number;
    orgid: string;
    rule: unknown;
    source: string;
  }) {
    testLog("Creating rule...");

    const request = {
      httpMethod: "POST",
      url: "/v3.0/rules/import",
      queryParams: {
        source,
        orgid,
      },
      body: rule,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body.ID).to.exist;
    }

    return response;
  }

  static async getMappingRuleItemsFileURI(contentType, expectedStatusCode) {
    testLog("Get URI for list items file...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/rules/items/uploaduri",
      queryParams: { contenttype: contentType },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async verifyMappingRuleItemsFileURI(ruleID, fileName, expectedStatusCode) {
    testLog("Verify file with rule items...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/rules/{ruleID}/items/verifyfile",
      pathParams: { ruleID },
      queryParams: { filename: fileName },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async exportRules(ruleID, expectedStatusCode = 200) {
    testLog("Export mapping rules...");

    const request = {
      httpMethod: "GET",
      url: "/v3.0/rules/{ruleID}/export",
      pathParams: { ruleID },
    };
    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);

    return response;
  }

  static async importRuleMappingItems(ruleID, body, expectedStatusCode) {
    testLog("Import list items from S3 file...");

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/rules/{ruleID}/items/import",
      pathParams: { ruleID },
      body,
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  static async importUsersDefaultApprover(fileName, expectedStatusCode) {
    testLog("Import list items from S3 file...");

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/import/defaultapprover/{filename}",
      pathParams: { filename: fileName },
    };

    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(expectedStatusCode);
    return response;
  }
}

export class EventStore {
  static async getLastEvent(currentCtx: IContext): Promise<IV1Event> {
    const dataStore = await getDBClient(currentCtx).read<IV1Event>("EventStore");
    return dataStore.at(-1)!;
  }

  static async getAllEventsByType(
    eventType: ExpenseEventType,
    expenseID: string,
    currentCtx: IContext,
  ): Promise<IV1Event[]> {
    const dataStore = await getDBClient(currentCtx).read<IV1Event>("EventStore");
    return (
      dataStore?.filter(
        (event) =>
          event.entityType === "expense" &&
          (event.eventType as ExpenseEventType) === eventType &&
          event.data.ID === expenseID,
      ) ?? []
    );
  }

  static async getAllEventsByTypeAfterAll(
    eventType: ExpenseEventType,
    timestamp: string,
    currentCtx: IContext,
  ): Promise<IV1Event[]> {
    const dataStore = await getDBClient(currentCtx).read<IV1Event>("EventStore");
    return (
      dataStore?.filter(
        (event) =>
          event.entityType === "expense" &&
          (event.eventType as ExpenseEventType) === eventType &&
          event.timeStamp > timestamp,
      ) ?? []
    );
  }

  static async getLastEventByType(
    eventType: ExpenseEventType,
    expenseID: string,
    currentCtx: IContext,
  ): Promise<IV1Event | undefined> {
    const allEvents = await this.getAllEventsByType(eventType, expenseID, currentCtx);
    return allEvents.at(-1);
  }

  static async getAllEventsAfterAll(timestamp: string, currentCtx: IContext): Promise<IV1Event[]> {
    const dataStore = await getDBClient(currentCtx).read<IV1Event>("EventStore");
    return (
      dataStore?.filter((event) => event.entityType === "expense" && event.timeStamp > timestamp) ??
      []
    );
  }

  static async getAllEvents(currentCtx: IContext): Promise<IV1Event[]> {
    return getDBClient(currentCtx).read<IV1Event>("EventStore");
  }
}

export const projectBatchEvent = (expense: IExpense, event: any): IExpense => {
  let clonedExpense = structuredClone(expense);
  const { batch } = event.data;
  for (const name in batch) {
    const data = batch[name];
    switch (name) {
      case "approve":
        clonedExpense.status = data.status;
        clonedExpense.approvedDateTime = event.timeStamp;

        // Handle the OOP approval
        if (clonedExpense.isOOP) {
          clonedExpense.postedDateTime = clonedExpense.approvedDateTime;
        }
        break;
      case "reject":
        clonedExpense.status = data.status;
        clonedExpense.rejectedDateTime = event.timeStamp;

        // Handle the OOP rejection
        if (clonedExpense.isOOP) {
          clonedExpense.postedDateTime = clonedExpense.rejectedDateTime;
        }
        break;
      case "sendBack":
        clonedExpense.status = data.status;
        clonedExpense.sentBackDateTime = event.timeStamp;

        delete clonedExpense.rejectedDateTime;
        delete clonedExpense.approvedDateTime;

        // Handle the OOP sendback
        if (clonedExpense.isOOP) {
          clonedExpense.postedDateTime = clonedExpense.dateTime;
        }
        break;
      case "update":
        clonedExpense = { ...clonedExpense, ...data };
        break;
      default:
        console.log("Missing projector");
        break;
    }
  }
  return clonedExpense;
};

export const validateExpense = ({
  expense,
  status,
  approvers,
  currentApprover,
}: {
  currentApprover: string | null;
  expense: IExpense;
  status: string;
  approvers?: { ID: string; status: ApprovalStatusType }[] | null;
}) => {
  expect(expense.status).to.equal(status);
  if (approvers) {
    expect(expense.approvers).to.exist;
    // @ts-expect-error TS18048
    const validApprovers = expense.approvers.filter((approver) => approver.status !== "skipped");
    expect(validApprovers.length).to.equal(approvers.length);
    for (const [i, approver] of approvers.entries()) {
      // @ts-expect-error TS2532
      expect(validApprovers[i].userID).to.equal(approver.ID);
      // @ts-expect-error TS2532
      expect(validApprovers[i].status).to.equal(approver.status);
    }
  }
  if (currentApprover) {
    expect(expense.currentApprover).to.exist;
    // @ts-expect-error TS18048
    expect(expense.currentApprover.user.ID).to.equal(currentApprover);
  } else {
    expect(expense.currentApprover).to.be.null;
  }
};

export const evalAndValidateExpense = async ({
  expense,
  status,
  approvers,
  currentApprover,
  currentCtx,
}: {
  approvers: { ID: string; status: ApprovalStatusType }[] | null;
  currentApprover: string | null;
  currentCtx: IContext;
  expense: IExpense;
  status: string;
}) => {
  clearCache("MOCK_ORG");
  const evalExpense = await evalAndGetExpense(expense, currentCtx);

  validateExpense({
    expense: evalExpense,
    status,
    approvers,
    currentApprover,
  });

  return evalExpense;
};

export const evaluateExpense = async (expense: IExpense, currentCtx: IContext) => {
  clearCache("MOCK_ORG");

  const evalRequest = {
    httpMethod: "PUT",
    url: "/v3.0/expense/workflow/execution",
    body: expense,
  };

  const response = await UnitTestRequest.callAPI(api, evalRequest, currentCtx);
  expect(response.statusCode).to.equal(204);
};

export const evalAndGetExpense = async (expense: IExpense, currentCtx: IContext) => {
  clearCache("MOCK_ORG");

  await evaluateExpense(expense, currentCtx);

  // watch eventStore
  const lastEvent = await EventStore.getLastEvent(currentCtx);
  expect(lastEvent.entityType).to.equal("expense");
  expect(lastEvent.eventType).to.equal(ExpenseEventType.Batch);

  return projectBatchEvent(expense, lastEvent);
};

export const evalAndGetUpdates = async (expense, currentCtx: IContext): Promise<any> => {
  const evalRequest = {
    httpMethod: "POST",
    url: "/v3.0/expense/workflow/execution",
    body: expense,
  };
  const response = await UnitTestRequest.callAPI(api, evalRequest, currentCtx);
  expect(response.statusCode).to.equal(200);

  return response.body.update;
};

export const evalAndGetApproverIDInActionOn = async (
  expense,
  currentCtx: IContext,
): Promise<string> => {
  const evalRequest = {
    httpMethod: "POST",
    url: "/v3.0/expense/workflow/execution",
    body: expense,
  };

  const response = await UnitTestRequest.callAPI(api, evalRequest, currentCtx);
  expect(response.statusCode).to.equal(200);
  const { update } = response.body;
  expect(update).to.exist;
  expect(update.approvers).to.exist;

  const { ID } = update.currentApprover.user;
  expect(ID).to.exist;
  expect(update.approvers.find((approver) => approver.userID === ID)).to.exist;

  return ID;
};

export function addFeatureToggle(user: IUser, toggle: string): IUser {
  // @ts-expect-error TS18048
  if (!user.toggles.includes(toggle)) {
    // @ts-expect-error TS18048
    user.toggles.push(toggle);
  }
  return user;
}

export function setContextUser(
  currentCtx: IContext,
  user: IUser,
  prepareUser?: (user: IUser) => IUser,
): void {
  if (!user) {
    throw new Error("Cannot set empty user to context.");
  }
  currentCtx.user = typeof prepareUser === "function" ? prepareUser(user) : user;
}
