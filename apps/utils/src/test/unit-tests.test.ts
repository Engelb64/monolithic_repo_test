import { CloudWatchEvents } from "aws-sdk";
import type { Operation } from "fast-json-patch";
import * as _ from "lodash";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CardStatus } from "@core/cards-sdk";
import { BookingType, getBookingType, type IExpense, type IExpenseSummary } from "@core/center-sdk";
import {
  ApiResponse,
  AWSUtils,
  FeatureTogglesV2,
  Time,
  type Api,
  type IScopedFeatureToggle,
} from "@core/common";
import { MockFeatureFlagsClient } from "@core/feature-flags/src/server";
import { CenterLogger } from "@core/logger";
import { QueueType } from "@core/sqs";
import {
  Expect,
  LocalDynamoDBHelper,
  Mocks,
  MockSQSClient,
  type AllowedApiRequestTypes,
  type IApiRequest,
} from "@core/test-utils";
import { EventStoreDDL, FeatureTogglesDDL } from "@core/test-utils/src/DynamoSchemas";
import { getMockContext, UnitTestRequest } from "@core/test-utils/src/Mocks";
import { SpotnanaPnrHandler, type TripDetailsResponse } from "@core/tmcs";

import packageJSON from "../../package.json";
import { API, LogRequestValidator } from "../api";
import { Expenses } from "../expenses";
import OpenAPI from "../swagger.json";
import { Synthesize } from "../synthesize";
import { Toggles, type BulkToggleRequest } from "../toggles";
import EventStore from "../togglesEventStore";
import devToggles from "./dev-toggles.json";
import expenses from "./expenses.json";

let FeatureTogglesStub;

type IBasicApiResponse = { statusCode: number; body?: object };

const protoUser = {
  billingAddress: {
    address: "855 106th Ave NE, #100",
    city: "Bellevue",
    country: "USA",
    postalCode: "98004",
    state: "WA",
  },
  cards: [],
  defaultApprover: {
    ruleID: "5bac238f6b1bb72fb6adb7b2-da",
  },
  emailAddress: "fm@michael.xyz",
  emailVerified: false,
  firstName: "Finance",
  ID: "5bac238f6b1bb72fb6adb7b2",
  lastName: "Manager",
  loginID: "fm@michael.xyz",
  orgID: "ORG-A-ID",
  pushDeviceTokens: {
    ios: [
      "arn:aws:sns:us-west-2:563373298995:endpoint/APNS/APNS_DEV/bd7fb454-7da1-3654-bd59-ee7d8f4d0cbb",
    ],
  },
  roles: ["FM"],
};

const travelUser = structuredClone(protoUser);
travelUser.loginID = "traveler@michael.xyz";
travelUser.firstName = "Rover";
travelUser.lastName = "Traveler";
travelUser.ID = "traveler";

const comdataOrg = {
  shippingAddress: {
    country: "USA",
    state: "WA",
    city: "BELLEVUE",
    address2: "Suite 200",
    address1: "855 106th Ave NE",
    postalCode: "98004",
  },
  createdOn: "2020-01-16T00:34:14.700Z",
  programID: null,
  currencyCode: "USD",
  cardPrograms: [
    {
      comdataID: {
        customerID: "CG2C5",
        accountCode: "AG847",
      },
      bankSetup: {
        name: null,
        error: null,
        infoEntered: false,
        pennyTransfersVerified: false,
      },
      name: "Comdata Credit",
      active: true,
      ID: "AG847|CG2C5",
      issueCards: true,
      programID: "Comdata Credit",
    },
  ],
  ID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
  stakeholderID: null,
  name: "Center (credit)",
  kycAMLComplete: true,
  timeZone: "America/Los_Angeles",
  status: "active",
  sandbox: false,
  partnerFields: {
    spotnana: {
      orgID: "spotnanaOrgID",
    },
  },
};

const testCard = {
  cardReferenceID: "test-card-token",
  orgID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
  last4: "1234",
  cardProgramInstanceID: "string",
  type: "debit",
  limit: 100000,
  comdataID: {
    accountCode: "AG847",
    customerID: "CG2C5",
  },
  timeStamp: "string",
  cardholderID: "5bac238f6b1bb72fb6adb7b2",
  statusCode: CardStatus.Open,
  expirationYYMM: "2201",
};

const travelTolerances = {
  hotel: {
    transactionDate: 2,
    percentageAmount: 0.05,
    incidentalThresholdAmount: 8000,
  },
  vehicleRental: {
    incidentalThresholdAmount: 8000,
    pickUpDate: 3,
    transactionDate: 2,
    dropOffDate: 3,
    percentageAmount: 0.05,
  },
  airfare: {
    incidentalThresholdAmount: 10000,
    departureDate: 1,
    transactionDate: 1,
    percentageAmount: 0.05,
  },
};

const targetingGroup = {
  name: "Smart Receipts",
  tags: [],
  creationDate: 1715897896850,
  lastModifiedDate: 1716328215779,
  key: "smart-receipts-disabled",
  included: ["65e76a0bb99b28b9cbb5dcd3"],
  excluded: [],
  includedContexts: [
    {
      values: ["cfb4afbc-0000-4dfb-9f90-522be42b5200"],
      contextKind: "organization",
    },
  ],
  excludedContexts: [],
  _links: {},
  rules: [],
  version: 41,
  deleted: false,
  generation: 1,
};

const automationTolerances = {
  airfare: {
    incidentalThresholdAmount: 10000,
    percentageAmount: 0.01,
    transactionDate: 1,
    startDate: 1,
    departureDate: 1,
  },
  hotel: {
    incidentalThresholdAmount: 8000,
    transactionDate: 2,
    startDate: 2,
    endDate: 2,
    percentageAmount: 0.05,
  },
  vehicleRental: {
    incidentalThresholdAmount: 8000,
    transactionDate: 2,
    startDate: 2,
    endDate: 2,
    percentageAmount: 0.05,
    pickUpDate: 3,
    dropOffDate: 2,
  },
};

const getUserID = (n: number): string => {
  return `USER-${n}`;
};

class MockServiceRequest extends Mocks.ServiceRequest {
  send(): any {
    if (this.httpMethod === "GET" && this.resourcePath == "/v3.0/{userID}/private") {
      const { userID } = this.pathParams;
      const users = { [protoUser.ID]: _.clone(protoUser), [travelUser.ID]: travelUser };
      for (const id of _.range(0, 10)) {
        const user = _.clone(protoUser);
        user.ID = getUserID(id);
        users[user.ID] = user;
      }
      return users[userID];
    } else if (
      this.httpMethod === "GET" &&
      (this.resourcePath == "/v3.0/{organizationID}/private" ||
        this.resourcePath == "/v3.0/{organizationID}")
    ) {
      return comdataOrg;
    } else if (
      this.httpMethod === "GET" &&
      this.resourcePath == "/v3.0/{cardReferenceID}/private"
    ) {
      return testCard;
    } else if (this.httpMethod === "GET" && this.resourcePath == "/v3.0/search/{orgID}/private") {
      const transactionID = this.queryParams["transactionid"];
      const match: IExpense[] = [];
      for (const expense of expenses as IExpense[]) {
        if (expense.transactionID === transactionID) {
          match.push(expense);
        }
      }
      return match;
    } else if (this.httpMethod === "POST" && this.resourcePath === "/v3.0/synthetic/expense") {
      // synthetic card expense
      return { expense: { ID: "new" } };
    } else if (this.httpMethod === "POST" && this.resourcePath === "/v3.0") {
      // OOP EXPENSE
    } else {
      return ApiResponse.notFound();
    }
  }
}

const travelTasksSQS = new MockSQSClient({ type: QueueType.TravelTasks, name: "travel-tasks" });

export const dynamoHelper = new LocalDynamoDBHelper("utils");

const ctx = getMockContext({
  service: "utils-tests",
  useLogger: true,
  params: {
    LambdaServiceRequest: MockServiceRequest,
    CloudWatchEvents,
    Processor: Mocks,
    Level2SQS: new MockSQSClient({
      type: QueueType.Level2Data,
      name: "level2-data-processor.fifo",
    }),
    TravelTasksSQS: travelTasksSQS,
    dbClient: dynamoHelper.DBClientFactory(),
    eventStore: EventStore.createEventStore(),
    IsUnitTest: true,
    OpenAPI,
    featureFlags: new MockFeatureFlagsClient({
      targetingGroup,
      keys: {
        "configure-travel-automation-tolerances": automationTolerances,
      },
    }),
  },
  mockConfigs: {
    "feature-toggles": devToggles,
  },
});
ctx.logger = new CenterLogger(packageJSON.name, packageJSON.version);

Expect.exists(ctx.config?.buckets?.config);
vi.stubEnv("CID_CONFIG_BUCKET", ctx.config.buckets.config);

const api = new API(ctx.params);
const callAPI = async <T = any, Q = AllowedApiRequestTypes>(request: IApiRequest<Q>) =>
  UnitTestRequest.callAPI<T, Q>(api, request, ctx);

async function setup() {
  await dynamoHelper.TearDownThenSetup(ctx, EventStoreDDL, FeatureTogglesDDL);

  vi.spyOn(AWSUtils, "createDynamoDB").mockImplementation(() => {
    return dynamoHelper.DocumentClientFactory(ctx);
  });
  vi.spyOn(FeatureTogglesV2, "getTableName").mockImplementation(() => {
    return dynamoHelper.getTableName(FeatureTogglesV2.TABLE, ctx);
  });

  // Some tests modify ctx.user, so let's grab a copy to restore it
  const currentUser = structuredClone(ctx.user);

  return () => {
    ctx.user = structuredClone(currentUser);
    vi.restoreAllMocks();
  };
}

async function teardown() {
  await dynamoHelper.Cleanup();
}

const getAllAvailableToggles = async (statusCode) => {
  const request = {
    httpMethod: "GET",
    url: "/v3.0/toggles",
  };

  const response: any = await callAPI(request).catch((err) => {
    expect(err).to.not.exist;
  });

  expect(response.statusCode).to.equal(statusCode);
  return response;
};

const invokeDeleteForOrg = async (orgID, toggleID): Promise<IBasicApiResponse> => {
  const request = {
    httpMethod: "DELETE",
    url: "/v3.0/toggles/{toggleID}/{orgID}",
    pathParams: { orgID, toggleID },
  };

  return await callAPI<IBasicApiResponse>(request);
};

const invokeDeleteForUser = async (orgID, userID, toggleID): Promise<IBasicApiResponse> => {
  const request = {
    httpMethod: "DELETE",
    url: "/v3.0/toggles/{toggleID}/{orgID}/{userID}",
    pathParams: { orgID, toggleID, userID },
  };

  return await callAPI<IBasicApiResponse>(request);
};

const invokeDeleteForAll = async (toggleID): Promise<IBasicApiResponse> => {
  const request = {
    httpMethod: "DELETE",
    url: "/v3.0/toggles/{toggleID}",
    pathParams: { toggleID },
  };

  return await callAPI<IBasicApiResponse>(request);
};

const evaluateTogglesForOrg = async (orgID, headers): Promise<IBasicApiResponse> => {
  const request = {
    httpMethod: "GET",
    url: "/v3.0/toggles/evaluate/{orgID}",
    pathParams: { orgID },
  };

  if (headers) {
    _.set(request, "headers", headers);
  }

  return await callAPI<IBasicApiResponse>(request);
};

const invokeEnableForAll = async (enable: boolean, toggleID: string) => {
  const request = {
    httpMethod: "PATCH",
    url: "/v3.0/toggles/{toggleID}",
    pathParams: { toggleID },
    body: { enabled: enable },
  };

  return await callAPI(request).catch((err) => {
    expect(err).to.not.exist;
  });
};

const invokeSetMinClientVersions = async (
  versions: { android?: string; ios?: string; web?: string },
  toggleID: string,
  statusCode,
) => {
  const request = {
    httpMethod: "PATCH",
    url: "/v3.0/toggles/{toggleID}/clientversions",
    pathParams: { toggleID },
    body: { versions },
  };

  const response: any = await callAPI(request).catch((err) => {
    expect(err).to.not.exist;
  });

  expect(response.statusCode).to.equal(statusCode);
  return response;
};

const invokeDeleteMinClientVersionForAll = async (
  clientID: string,
  toggleID: string,
  statusCode,
) => {
  const request = {
    httpMethod: "DELETE",
    url: "/v3.0/toggles/{toggleID}/clientversions/{clientID}",
    pathParams: { toggleID, clientID },
  };

  const response: any = await callAPI(request).catch((err) => {
    expect(err).to.not.exist;
  });

  expect(response.statusCode).to.equal(statusCode);
  return response;
};

const invokeEnableForOrg = async (enable: boolean, toggleID: string, orgID: string) => {
  const request = {
    httpMethod: "PATCH",
    url: "/v3.0/toggles/{toggleID}/{orgID}",
    pathParams: { toggleID, orgID },
    body: { enabled: enable },
  };

  return await callAPI(request).catch((err) => {
    expect(err).to.not.exist;
  });
};

const invokeEnableForUser = async ({
  enable,
  toggleID,
  orgID,
  userID,
}: {
  enable: boolean;
  orgID: string;
  toggleID: string;
  userID: string;
}) => {
  const request = {
    httpMethod: "PATCH",
    url: "/v3.0/toggles/{toggleID}/{orgID}/{userID}",
    pathParams: { toggleID, orgID, userID },
    body: { enabled: enable },
  };

  return await callAPI(request).catch((err) => {
    expect(err).to.not.exist;
  });
};

const invokeExpenseConsistencyChecker = async (orgID: string) => {
  const request = {
    httpMethod: "POST",
    url: "/v3.0/validation/expenses/{orgID}",
    pathParams: { orgID },
  };

  return await callAPI(request).catch((err) => {
    expect(err).to.not.exist;
  });
};

const invokeBookingMatching = async (body: any, orgID) => {
  const request = {
    httpMethod: "POST",
    url: "/v3.0/synthetic/booking-matching",
    queryParams: {
      orgid: orgID,
    },
    body,
  };

  return await callAPI(request);
};

const invokeGetTargetingGroup = async (key: string) => {
  const request = {
    httpMethod: "GET",
    url: "/v3.0/targeting-groups/{key}",
    pathParams: { key },
  };

  return await callAPI<IBasicApiResponse>(request);
};

const invokeIncludeOrgInTargetingGroup = async ({
  key,
  orgID,
  isIncluded,
}: {
  isIncluded: boolean;
  key: string;
  orgID: string;
}) => {
  const request = {
    httpMethod: "PATCH",
    url: "/v3.0/targeting-groups/included-orgs/{key}/{orgID}",
    pathParams: { key, orgID },
    body: { isIncluded },
  };

  return await callAPI<IBasicApiResponse>(request).catch((err) => {
    expect(err).to.not.exist;
  });
};

describe("Logging Point", () => {
  const detailsLogBody = {
    message: "i'm a log entry",
    details: {
      fieldA: "abc",
    },
  };

  const detailLogBody = {
    message: "missing-account-ID",
    detail: {
      message: "no account ID provided in registerAPNSToken(tokenString:completionHandler:)",
    },
  };

  const invalidLogBody = {
    msg: "missing-account-ID",
    detail: {
      message: "this will blow up",
    },
  };

  describe("addLog", () => {
    it("should succeed", () => {
      try {
        const validator = new LogRequestValidator();
        void validator.validate(detailsLogBody);
      } catch (err) {
        expect(err).to.not.exist;
      }
    });
    it("should succeed", async () => {
      const request = {
        httpMethod: "POST",
        url: "/v3.0/log/{level}",
        pathParams: {
          level: "warn",
        },
        body: detailsLogBody,
      };

      const response = await callAPI(request);
      expect(response.statusCode).to.equal(204);
    });
    it("should succeed with details", async () => {
      const request = {
        httpMethod: "POST",
        url: "/v3.0/log/{level}",
        pathParams: {
          level: "ERROR",
        },
        body: detailLogBody,
      };

      const response = await callAPI(request);
      expect(response.statusCode).to.equal(204);
    });
    it("should fail with msg", async () => {
      const request = {
        httpMethod: "POST",
        url: "/v3.0/log/{level}",
        pathParams: {
          level: "ERROR",
        },
        body: invalidLogBody,
      };

      const response = await callAPI(request);
      expect(response.statusCode).to.equal(400);
    });
  });
});

describe("JSON patch", () => {
  it("should build path", () => {
    const toggleOnlyPatch: Operation = {
      op: "add",
      path: "/new-toggle/enabled",
      value: true,
    };

    const doc = {};
    Toggles.buildPaths(doc, [toggleOnlyPatch]);
    expect(_.get(doc, "new-toggle")).to.exist;
    expect(_.get(doc, "new-toggle.enabled")).to.not.exist;
  });

  it("should build complex path", () => {
    const toggleOnlyPatch: Operation = {
      op: "add",
      path: "/new-toggle/orgs/org-id/enabled",
      value: true,
    };

    const doc = {};
    Toggles.buildPaths(doc, [toggleOnlyPatch]);
    expect(_.get(doc, "new-toggle")).to.exist;
    expect(_.get(doc, "new-toggle.orgs")).to.exist;
    expect(_.get(doc, "new-toggle.orgs.org-id")).to.exist;
    expect(_.get(doc, "new-toggle.orgs.org-id.enabled")).to.not.exist;
  });

  it("should augments complex path", () => {
    const toggleOnlyPatch: Operation = {
      op: "add",
      path: "/new-toggle/orgs/org-id/enabled",
      value: true,
    };

    const doc = { "new-toggle": {} };
    Toggles.buildPaths(doc, [toggleOnlyPatch]);
    expect(_.get(doc, "new-toggle")).to.exist;
    expect(_.get(doc, "new-toggle.orgs")).to.exist;
    expect(_.get(doc, "new-toggle.orgs.org-id")).to.exist;
    expect(_.get(doc, "new-toggle.orgs.org-id.enabled")).to.not.exist;
  });
});

describe("bulkToggle", () => {
  describe("getNamesOfTogglesToFlip", () => {
    // eslint-disable-next-line @typescript-eslint/require-await
    it("should get a unique list of toggle names", async () => {
      const requestBody: BulkToggleRequest = {
        organizations: [
          {
            ID: "1",
            name: "Test 1",
          },
          {
            ID: "2",
            name: "Test 2",
            toggles: {
              toggle2: false,
            },
          },
        ],
        toggles: {
          toggle1: true,
          toggle2: true,
        },
      };

      const namesOfTogglesToFlip = Toggles.getNamesOfTogglesToFlip(requestBody);
      expect(namesOfTogglesToFlip.size).to.equal(2);
      expect(namesOfTogglesToFlip.has("toggle1")).to.be.true;
      expect(namesOfTogglesToFlip.has("toggle2")).to.be.true;
      expect(namesOfTogglesToFlip.has("toggle3")).to.be.false;
    });
  });

  describe("getInvalidToggles", () => {
    // eslint-disable-next-line @typescript-eslint/require-await
    it("should return a non-empty array when one or more toggles are invalid", async () => {
      const allToggles: IScopedFeatureToggle[] = [
        { ID: "global", name: "toggle1", enabled: true },
        { ID: "global", name: "toggle2", enabled: true },
        { ID: "global", name: "toggle3", enabled: true },
      ];
      const togglesToVerify = new Set(["toggle1", "toggle2", "toggle3", "toggle4"]);

      const invalidToggles = Toggles.getInvalidToggles(allToggles, togglesToVerify);
      expect(invalidToggles.size).to.equal(1);
      expect(invalidToggles.has("toggle4"));
    });

    // eslint-disable-next-line @typescript-eslint/require-await
    it("should return an empty array when all toggles are valid", async () => {
      const allToggles: IScopedFeatureToggle[] = [
        { ID: "global", name: "toggle1", enabled: true },
        { ID: "global", name: "toggle2", enabled: true },
        { ID: "global", name: "toggle3", enabled: true },
      ];
      const togglesToVerify = new Set(["toggle1", "toggle2", "toggle3"]);

      const invalidToggles = Toggles.getInvalidToggles(allToggles, togglesToVerify);
      expect(invalidToggles.size).to.equal(0);
    });
  });
});

describe("Feature toggles", () => {
  beforeEach(setup);
  afterAll(teardown);

  describe("getForOrg", () => {
    it("should fail to get details from other org", async () => {
      const orgID = "450ff2a2-c89e-4418-ba97-744f54cb649a";
      ctx.user.orgID = "something-different";

      const request = {
        httpMethod: "GET",
        url: "/v3.0/toggles/evaluate/{orgID}",
        pathParams: {
          orgID,
        },
      };

      const response = await callAPI(request);

      expect(response).to.exist;
      expect(response.statusCode).to.equal(403);
    });

    it("should succeed to get for my org", async () => {
      const orgID = "450ff2a2-c89e-4418-ba97-744f54cb649a";
      ctx.user.orgID = orgID;
      FeatureTogglesStub = vi.spyOn(FeatureTogglesV2, "getForOrg");
      FeatureTogglesStub.mockResolvedValue(Promise.resolve(["b_toggle", "a_toggle", "c_toggle"]));
      const response = await evaluateTogglesForOrg(orgID, null);
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.deep.equal(["a_toggle", "b_toggle", "c_toggle"]);
    });
  });

  describe("getAll", () => {
    it("should succeed", async () => {
      FeatureTogglesStub = vi.spyOn(FeatureTogglesV2, "getGlobal");
      FeatureTogglesStub.mockResolvedValue(
        Promise.resolve([
          { ID: "global", name: "a_toggle", enabled: true },
          { ID: "global", name: "b_toggle", enabled: false },
          { ID: "global", name: "c_toggle", enabled: true },
        ]),
      );

      const request = {
        httpMethod: "GET",
        url: "/v3.0/toggles/evaluate",
      };

      const response = await callAPI(request);

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.deep.equal(["a_toggle", "c_toggle"]);
    });
  });

  describe("getAllAvailableToggles", () => {
    it("should succeed", async () => {
      FeatureTogglesStub = vi.spyOn(FeatureTogglesV2, "getGlobal");
      FeatureTogglesStub.mockResolvedValue(
        Promise.resolve([
          { ID: "global", name: "a_toggle", enabled: true },
          { ID: "global", name: "b_toggle", enabled: false },
          { ID: "global", name: "c_toggle", enabled: true },
        ]),
      );

      const request = {
        httpMethod: "GET",
        url: "/v3.0/toggles",
      };

      const response = await callAPI(request);

      expect(response.body).to.deep.equal({
        a_toggle: {
          enabled: true,
        },
        b_toggle: {
          enabled: false,
        },
        c_toggle: {
          enabled: true,
        },
      });
    });
  });

  describe("delete toggle", () => {
    afterEach(() => {
      if (FeatureTogglesStub) FeatureTogglesStub.mockRestore();
    });

    it("should delete for user", async () => {
      const toggleName = "toggle-a";

      FeatureTogglesStub = vi.spyOn(FeatureTogglesV2, "deleteToggles");
      FeatureTogglesStub.mockImplementation((toggles, entityID) => {
        expect(toggles).to.equal(toggleName);
        expect(entityID).to.equal("USER-3");

        return {};
      });

      await invokeDeleteForUser("ORG-A-ID", "USER-3", toggleName);
    });

    it("should delete for org", async () => {
      const toggleName = "disabled-toggle";
      FeatureTogglesStub = vi.spyOn(FeatureTogglesV2, "deleteToggles");
      FeatureTogglesStub.mockImplementation((toggles, entityID) => {
        expect(toggles).to.equal(toggleName);
        expect(entityID).to.equal("orgmcorg");

        return {};
      });

      await invokeDeleteForOrg("orgmcorg", toggleName);
    });

    it("should delete toggle-a", async () => {
      const toggleName = "toggle-a";
      FeatureTogglesStub = vi.spyOn(FeatureTogglesV2, "deleteToggles");
      FeatureTogglesStub.mockImplementation((toggles, entityID) => {
        expect(toggles).to.equal(toggleName);
        expect(entityID).to.equal("global");

        return {};
      });

      await invokeDeleteForAll(toggleName);
    });
  });

  describe("enable toggle", () => {
    afterEach(() => {
      if (FeatureTogglesStub) FeatureTogglesStub.mockRestore();
    });

    it("should enable for all", async () => {
      const toggleName = "toggle-a";
      FeatureTogglesStub = vi.spyOn(FeatureTogglesV2, "enableToggles");
      FeatureTogglesStub.mockImplementation((toggles, entityID) => {
        expect(toggles).to.equal(toggleName);
        expect(entityID).to.equal("global");

        return {};
      });

      await invokeEnableForAll(true, toggleName);
    });

    it("should disable for all", async () => {
      const toggleName = "toggle-a";
      FeatureTogglesStub = vi.spyOn(FeatureTogglesV2, "disableToggles");
      FeatureTogglesStub.mockImplementation((toggles, entityID) => {
        expect(toggles).to.equal(toggleName);
        expect(entityID).to.equal("global");

        return {};
      });

      // enable the global toggle
      await invokeEnableForAll(false, toggleName);
    });

    it("should enable for org", async () => {
      const toggleName = "toggle-a";
      const orgID = "ORG-A-ID";
      FeatureTogglesStub = vi.spyOn(FeatureTogglesV2, "enableToggles");
      FeatureTogglesStub.mockImplementation((toggles, entityID) => {
        expect(toggles).to.equal(toggleName);
        expect(entityID).to.equal(orgID);

        return {};
      });

      // enable the global toggle
      await invokeEnableForOrg(true, toggleName, orgID);
    });

    it("should disable for org", async () => {
      const toggleName = "toggle-a";
      const orgID = "ORG-A-ID";
      FeatureTogglesStub = vi.spyOn(FeatureTogglesV2, "disableToggles");
      FeatureTogglesStub.mockImplementation((toggles, entityID) => {
        expect(toggles).to.equal(toggleName);
        expect(entityID).to.equal(orgID);

        return {};
      });

      // disable the global toggle
      await invokeEnableForOrg(false, toggleName, orgID);
    });

    it("should enable for user", async () => {
      const toggleID = "toggle-a";
      const userID = getUserID(0);
      const orgID = "ORG-A-ID";
      FeatureTogglesStub = vi.spyOn(FeatureTogglesV2, "enableToggles");
      FeatureTogglesStub.mockImplementation((toggles, entityID) => {
        expect(toggles).to.equal(toggleID);
        expect(entityID).to.equal(userID);

        return {};
      });

      await invokeEnableForUser({ enable: true, toggleID, orgID, userID });
    });

    it("should disable for user", async () => {
      const toggleID = "toggle-a";
      const userID = getUserID(0);
      const orgID = "ORG-A-ID";
      FeatureTogglesStub = vi.spyOn(FeatureTogglesV2, "disableToggles");
      FeatureTogglesStub.mockImplementation((toggles, entityID) => {
        expect(toggles).to.equal(toggleID);
        expect(entityID).to.equal(userID);

        return {};
      });

      await invokeEnableForUser({ enable: false, toggleID, orgID, userID });
    });
  });

  describe("Expense Consistency Checker Tests", () => {
    it("should test expense consistency checker", async () => {
      // We want specific set of transactions from Mocks.ts so setting loginID will help with that
      ctx.user.loginID = "utils@service.com";
      // This tests is for facilitating debugging Expense Consistency Checker logic
      await invokeExpenseConsistencyChecker("1dde52a2-2c26-49a0-bf81-09d6aa541f12");
    });
  });

  describe("set and evaluate minimum client versions on toggles", () => {
    it("should succeed to get toggles for my org depending on user agent version", async () => {
      const orgID = "450ff2a2-c89e-4418-ba97-744f54cb649a";
      ctx.user.orgID = orgID;

      // Evaluating toggles to make sure it works fine without min client versions set
      let response = await evaluateTogglesForOrg(orgID, {
        "User-Agent": "CIDSpendEureka/3.14.19.1 iOS/14.8.1",
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      const toggleName = "toggle.min2";

      const minVersion = { ios: "23.12.521", web: "33.12.332" };
      // enable the global toggle
      await invokeEnableForAll(true, toggleName);
      await invokeSetMinClientVersions(minVersion, toggleName, 204);

      // Should NOT return the toggle
      response = await evaluateTogglesForOrg(orgID, {
        "User-Agent": "CIDSpendEureka/3.14.19.1 iOS/14.8.1",
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.not.deep.equal([toggleName]);

      // Should return the toggle for unknown client
      response = await evaluateTogglesForOrg(orgID, null);
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.deep.equal([toggleName]);

      // One build above min required version should return the toggle
      response = await evaluateTogglesForOrg(orgID, {
        "User-Agent": "CIDSpendEureka/23.12.522.1 iOS/14.8.1",
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.deep.equal([toggleName]);
    });

    it("should set a minimum client version", async () => {
      const toggleName = "toggle.min";

      const minVersion = { ios: "23.12.521", web: "33.12.332" };
      // enable the global toggle
      await invokeEnableForAll(true, toggleName);
      await invokeSetMinClientVersions(minVersion, toggleName, 204);

      let response = await getAllAvailableToggles(200);
      expect(response.body[toggleName]).to.exist;
      expect(response.body[toggleName].minClientVersions).to.deep.equal(minVersion);

      const iosOnlyUpdate = { ios: "1.1.512" };
      await invokeSetMinClientVersions(iosOnlyUpdate, toggleName, 204);
      response = await getAllAvailableToggles(200);

      expect(response.body[toggleName].minClientVersions.ios).to.equal(iosOnlyUpdate.ios);
      expect(response.body[toggleName].minClientVersions.web).to.equal(minVersion.web);
    });

    it("should succeed to delete client version from toggle", async () => {
      const orgID = "450ff2a2-c89e-4418-ba97-744f54cb649a";
      ctx.user.orgID = orgID;

      // Evaluating toggles to make sure it works fine without min client versions set
      let response = await evaluateTogglesForOrg(orgID, {
        "User-Agent": "CIDSpendEureka/3.14.19.1 iOS/14.8.1",
      });
      expect(response).to.exist;
      expect(response.statusCode, "no min client version set").to.equal(200);

      const toggleName = "toggle.min3";

      const minVersion = { ios: "23.12.521", web: "33.12.332" };
      // enable the global toggle
      await invokeEnableForAll(true, toggleName);
      await invokeSetMinClientVersions(minVersion, toggleName, 204);

      // Should NOT return the toggle
      response = await evaluateTogglesForOrg(orgID, {
        "User-Agent": "CIDSpendEureka/3.14.19.1 iOS/14.8.1",
      });
      expect(response).to.exist;
      expect(response.statusCode, "no toggle returned").to.equal(200);
      expect(response.body).to.not.deep.equal([toggleName]);

      await invokeDeleteMinClientVersionForAll("ios", toggleName, 204);

      // Should return the toggle since the min version is deleted
      response = await evaluateTogglesForOrg(orgID, {
        "User-Agent": "CIDSpendEureka/3.14.19.1 iOS/14.8.1",
      });
      expect(response).to.exist;
      expect(response.statusCode, "toggle min version deleted").to.equal(200);
      expect(response.body).to.deep.include(toggleName);
    });
  });
});

describe("TargetingGroups", () => {
  beforeEach(setup);
  afterAll(teardown);

  it("should succeed to get Targeting Group", async () => {
    const key = "smart-receipts";
    ctx.user.orgID = "cfb4afbc-e883-4dfb-9f90-522be42b5242";
    const response = await invokeGetTargetingGroup(key);

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body).to.deep.equal(targetingGroup);
  });

  it("should fail to PATCH targeting group from other org", async () => {
    const orgID = "cfb4afbc-e883-4dfb-9f90-522be42b5242";
    ctx.user.orgID = "cfb4afbc-e883-0000-0000-000000000000";

    const response = await invokeIncludeOrgInTargetingGroup({
      key: "smart-receipt",
      orgID,
      isIncluded: false,
    });

    expect(response).to.exist;
    expect(response?.statusCode).to.equal(403);
  });

  it("should succeed to PATCH targeting group ", async () => {
    const orgID = "cfb4afbc-0000-4dfb-9f90-522be42b5200";
    ctx.user.orgID = "cfb4afbc-0000-4dfb-9f90-522be42b5200";

    const response = await invokeIncludeOrgInTargetingGroup({
      key: "smart-receipt",
      orgID,
      isIncluded: false,
    });

    expect(response).to.exist;
    expect(response?.statusCode).to.equal(200);
  });
});

describe("Synthetic expenses", () => {
  class OrganizationServiceMock {
    static getOrganization;
    static getOrganizationPrivate;
    static getOrganizationsPrivate;
  }

  OrganizationServiceMock.getOrganization = vi.fn();
  OrganizationServiceMock.getOrganizationPrivate = vi.fn();
  OrganizationServiceMock.getOrganizationsPrivate = vi.fn();

  beforeEach(() => {
    // Create mock sandbox organization
    const mockSandboxOrganization = { ...comdataOrg, sandbox: true };

    // OrganizationServiceMock static method stubs
    OrganizationServiceMock.getOrganization.mockResolvedValue(mockSandboxOrganization);
    OrganizationServiceMock.getOrganizationPrivate.mockResolvedValue(mockSandboxOrganization);
    OrganizationServiceMock.getOrganizationsPrivate.mockResolvedValue(mockSandboxOrganization);
  });

  it("should create default DECLINE transaction", async () => {
    const req: Partial<Api.IRequest> = {
      requestBody: {
        orgID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
        cardToken: "TEST-card-token",
        transactionType: "DECLINE",
      },
    };

    const event = await Synthesize.getWebhookTransaction(
      req as Api.IRequest,
      ctx,
      OrganizationServiceMock,
    );
    const [transaction] = event.elements;
    Expect.exists(transaction);
    expect(transaction.idMatchNumber).to.exist;
    expect(transaction.type).to.equal("DECLINE");
    expect(transaction.declineCode).to.equal("54");
    expect(transaction.declineMessage).to.equal("CARD IS NOT ACTIVE");
  });

  it("should create default POST transaction", async () => {
    const req: Partial<Api.IRequest> = {
      requestBody: {
        orgID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
        cardToken: "TEST-card-token",
        transactionType: "POST",
      },
    };
    const event = await Synthesize.getWebhookTransaction(
      req as Api.IRequest,
      ctx,
      OrganizationServiceMock,
    );
    const [transaction] = event.elements;
    Expect.exists(transaction);
    expect(transaction.idMatchNumber).to.exist;
    expect(transaction.type).to.equal("POST");
    expect(transaction.postedAmount).to.equal(100);
    expect(transaction.declineCode).to.not.exist;
  });

  it("should not allow postedAmount greater than card limit", async () => {
    const req: Partial<Api.IRequest> = {
      requestBody: {
        orgID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
        cardToken: "TEST-card-token",
        transactionType: "POST",
        postedAmount: "2000",
      },
    };

    try {
      await Synthesize.getWebhookTransaction(req as Api.IRequest, ctx, OrganizationServiceMock);
    } catch (e) {
      // @ts-expect-error TS18046
      expect(e.statusCode).to.equal(400);
      // @ts-expect-error TS18046
      expect(e.body).to.equal(
        "Invalid request. Card limit 1000 is less than postedAmount 2000 or preAuthAmount 2000",
      );
    }
  });

  it("should not allow preAuthAmount greater than card limit", async () => {
    const req: Partial<Api.IRequest> = {
      requestBody: {
        orgID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
        cardToken: "TEST-card-token",
        transactionType: "POST",
        preAuthAmount: "2000",
      },
    };

    try {
      await Synthesize.getWebhookTransaction(req as Api.IRequest, ctx, OrganizationServiceMock);
    } catch (e) {
      // @ts-expect-error TS18046
      expect(e.statusCode).to.equal(400);
      // @ts-expect-error TS18046
      expect(e.body).to.equal(
        "Invalid request. Card limit 1000 is less than postedAmount 100 or preAuthAmount 2000",
      );
    }
  });

  it("should not allow to create synthetic transaction for real card", async () => {
    const req: Partial<Api.IRequest> = {
      requestBody: {
        orgID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
        cardToken: "real-card-token",
        transactionType: "POST",
      },
    };

    try {
      await Synthesize.getWebhookTransaction(req as Api.IRequest, ctx, OrganizationServiceMock);
    } catch (e) {
      // @ts-expect-error TS18046
      expect(e.statusCode).to.equal(403);
      // @ts-expect-error TS18046
      expect(e.body).to.equal(
        'Forbidden. Synthetic transactions are restricted to test cards only, use card with "TEST-" prefix',
      );
    }
  });

  it("should fail if the organization is not a sandbox organization", async () => {
    const req: Partial<Api.IRequest> = {
      requestBody: {
        orgID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
        cardToken: "TEST-card-token",
        transactionType: "POST",
      },
    };

    // For this test we need to org to not be a sandbox org
    OrganizationServiceMock.getOrganization.mockResolvedValue(comdataOrg);
    OrganizationServiceMock.getOrganizationsPrivate.mockResolvedValue(comdataOrg);

    try {
      await Synthesize.getWebhookTransaction(req as Api.IRequest, ctx, OrganizationServiceMock);
    } catch (e) {
      // @ts-expect-error TS18046
      expect(e.statusCode).to.equal(403);
      // @ts-expect-error TS18046
      expect(e.body).to.equal(
        "Forbidden. Synthetic transactions are restricted to sandbox organizations only",
      );
    }
  });

  it("should fail if the organization is not found", async () => {
    const req: Partial<Api.IRequest> = {
      requestBody: {
        orgID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
        cardToken: "TEST-card-token",
        transactionType: "POST",
      },
    };

    OrganizationServiceMock.getOrganization.mockResolvedValue(undefined);
    OrganizationServiceMock.getOrganizationsPrivate.mockResolvedValue(undefined);

    try {
      await Synthesize.getWebhookTransaction(req as Api.IRequest, ctx, OrganizationServiceMock);
    } catch (e) {
      // @ts-expect-error TS18046
      expect(e.statusCode).to.equal(400);
      // @ts-expect-error TS18046
      expect(e.body).to.equal(
        "Invalid request. Cannot find org 1dde52a2-2c26-49a0-bf81-09d6aa541f12",
      );
    }
  });
});

describe("Project bookings", () => {
  const orgID = "450ff2a2-c89e-4418-ba97-744f54cb649a";
  const startDate = Time.DateTime.local().minus({ days: 1 }).toString();
  const endDate = Time.now();

  it("Successfully project bookings (valid body)", async () => {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/bookings/project",
      body: {
        filters: {
          startDate,
          endDate,
        },
        items: [
          {
            orgID,
          },
        ],
      },
    };

    const response: any = await callAPI(request).catch((err) => {
      expect(err).to.not.exist;
    });

    //Check Result
    expect(response.statusCode).to.equal(200);
    expect(response.body).to.not.empty;
    expect(response.body.result.MessageId).to.exist;
    expect(response.body.message).to.exist;
    expect(response.body.message.projectBookings).to.exist;
    expect(response.body.message.projectBookings[orgID]).to.eq("ALL");

    //Check queue record
    expect(travelTasksSQS.queuedRecords).to.have.lengthOf(
      1,
      "queue contains all bookings for orgID",
    );
    // @ts-expect-error TS2532
    const task = JSON.parse(travelTasksSQS.queuedRecords[0].body);
    expect(task.body.projectBookings[orgID]).to.equal("ALL");
  });

  it("Invalid request. Invalid param filter.endDate", async () => {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/bookings/project",
      body: {
        filters: {
          startDate,
          endDate: null,
        },
        items: [
          {
            orgID,
          },
        ],
      },
    };

    const response: any = await callAPI(request).catch((err) => {
      expect(err).to.not.exist;
    });
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.exist;
    expect(response.body.errorMessage).to.equal(
      "Invalid request. Param instance.filters.endDate is not of a type(s) string",
    );
  });

  it("Invalid request. Param items is not exist", async () => {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/bookings/project",
      body: {
        filters: {
          startDate,
          endDate,
        },
      },
    };

    const response: any = await callAPI(request).catch((err) => {
      expect(err).to.not.exist;
    });
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.exist;
    expect(response.body.errorMessage).to.equal(
      'Invalid request. Param instance requires property "items"',
    );
  });

  it("Invalid request. invalid param items", async () => {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/bookings/project",
      body: {
        filters: {
          startDate,
          endDate,
        },
        items: null,
      },
    };

    const response: any = await callAPI(request).catch((err) => {
      expect(err).to.not.exist;
    });
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.exist;
    expect(response.body.errorMessage).to.equal(
      "Invalid request. Param instance.items is not of a type(s) array",
    );
  });

  it("Invalid request. invalid param item.bookings. Minimum length", async () => {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/bookings/project",
      body: {
        filters: {
          startDate,
          endDate,
        },
        items: [
          {
            bookings: [],
          },
        ],
      },
    };

    const response: any = await callAPI(request).catch((err) => {
      expect(err).to.not.exist;
    });
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.exist;
    expect(response.body.errorMessage).to.include("minimum length of 1");
  });

  it("Invalid request. invalid param item. Minimum length", async () => {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/bookings/project",
      body: {
        filters: {
          startDate,
          endDate,
        },
        items: [],
      },
    };

    const response: any = await callAPI(request).catch((err) => {
      expect(err).to.not.exist;
    });
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.exist;
    expect(response.body.errorMessage).to.include("minimum length of 1");
  });

  describe("booking-matching", () => {
    const orgid = protoUser.orgID;
    let expenseCreateStub, expenseLevel2Stub, expenseSpotnanaStub;
    beforeEach(() => {
      vi.spyOn(Expenses, "isAllowedToCreateSyntheticExpense").mockResolvedValue(true);
      // create an expense
      expenseCreateStub = vi
        .spyOn(Expenses, "create")
        .mockResolvedValue({ ID: "travel-expense" } as unknown as IExpense);
      // trigger level2
      expenseLevel2Stub = vi
        .spyOn(Expenses, "triggerLevel2")
        .mockResolvedValue({} as unknown as IExpenseSummary);
      // trigger spotnana
      expenseSpotnanaStub = vi
        .spyOn(Expenses, "triggerSpotnana")
        .mockResolvedValue({} as unknown as TripDetailsResponse);
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });
    describe("required fields and validation", () => {
      it("should required userID and bookingType", async () => {
        let body = {
          // empty body
        };

        let resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(400);
        expect(resp.body.errorMessage).to.contain("required");

        body = { userID: "test-user" };
        resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(400);
        expect(resp.body.errorMessage).to.contain("required");
      });

      it("should require cardReferenceID if not isOOP", async () => {
        const body = {
          userID: "USER-0",
          bookingType: "airfare",
          isOOP: false,
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(400);
        expect(resp.body.errorMessage).to.contain(
          "cardReferenceID is undefined, but it's required for non-OOP expenses.",
        );
      });

      it("should require a scenario or list of operations", async () => {
        const body = {
          userID: "USER-0",
          bookingType: "airfare",
          isOOP: true,
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(400);
        expect(resp.body.errorMessage).to.contain("either operations or scenario is required.");
      });

      it("should throw on unsupported bookingType", async () => {
        const body = {
          userID: "USER-0",
          bookingType: "not-type",
          isOOP: true,
          scenario: "none",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(400);
        expect(resp.body).to.exist;
        expect(resp.body.errorMessage).to.contain("Invalid request.");
      });

      it("should inform do not currently support multi-traveler if necessary", async () => {
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType: "airfare",
          isOOP: false,
          scenario: "perfect",
          cardReferenceID: "test-card-token",
          travelerIDs: [travelUser.ID, protoUser.ID],
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(400);
      });
    });

    /**
     * Endpoint can simulate perfect match scenarios
     */
    describe("perfect scenario", () => {
      it("should be able to create perfect card scenario for airfare", async () => {
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType: "airfare",
          isOOP: false,
          scenario: "perfect",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(BookingType.airfare);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
        expect(expenseLevel2Stub).toHaveBeenCalledOnce();
        expect(expenseSpotnanaStub).toHaveBeenCalledOnce();
      });

      it("should be able to create perfect card scenario for vehicleRental", async () => {
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType: "vehicleRental",
          isOOP: false,
          scenario: "perfect",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(BookingType.vehicleRental);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
        expect(expenseLevel2Stub).toHaveBeenCalledOnce();
        expect(expenseSpotnanaStub).toHaveBeenCalledOnce();
      });

      it("should NOT be able to create perfect card scenario for hotel", async () => {
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType: "hotel",
          isOOP: false,
          scenario: "perfect",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(400);
        expect(resp.body.errorMessage).to.contain(
          "perfect match is not supported for this booking type",
        );
      });

      it("should support arranger scenario using travelerIDs for airfare", async () => {
        const body = {
          userID: protoUser.ID,
          bookingType: "airfare",
          isOOP: false,
          scenario: "perfect",
          cardReferenceID: "test-card-token",
          travelerIDs: [travelUser.ID],
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        const [pnr] = spotnanaData.tripDetails.pnrs;
        const [traveler] = pnr.travelerDetails;
        const [bookingHistory] = pnr.bookingHistory;
        const booker = bookingHistory.bookerInfo;
        const user = traveler.travelerInfo?.user;
        expect(user).to.exist;
        expect(user.email).to.equal(travelUser.loginID);
        expect(user.name.family1).to.equal(travelUser.lastName);
        expect(user.name.given).to.equal(travelUser.firstName);

        expect(booker).to.exist;
        expect(booker.email).to.equal(protoUser.loginID);
        expect(booker.name).to.equal(`${protoUser.firstName} ${protoUser.lastName}`);
        expect(getBookingType(synthExpense.mcc)).to.equal(BookingType.airfare);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
        expect(expenseLevel2Stub).toHaveBeenCalledOnce();
        expect(expenseSpotnanaStub).toHaveBeenCalledOnce();
      });

      it("should support arranger scenario using travelerIDs for vehicleRental", async () => {
        const bookingType = BookingType.vehicleRental;
        const body = {
          userID: protoUser.ID,
          bookingType,
          isOOP: false,
          scenario: "perfect",
          cardReferenceID: "test-card-token",
          travelerIDs: [travelUser.ID],
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        const [pnr] = spotnanaData.tripDetails.pnrs;
        const [traveler] = pnr.travelerDetails;
        const [bookingHistory] = pnr.bookingHistory;
        const booker = bookingHistory.bookerInfo;
        const user = traveler.travelerInfo?.user;
        expect(user).to.exist;
        expect(user.email).to.equal(travelUser.loginID);
        expect(user.name.family1).to.equal(travelUser.lastName);
        expect(user.name.given).to.equal(travelUser.firstName);

        expect(booker).to.exist;
        expect(booker.email).to.equal(protoUser.loginID);
        expect(booker.name).to.equal(`${protoUser.firstName} ${protoUser.lastName}`);
        expect(getBookingType(synthExpense.mcc)).to.equal(bookingType);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
        expect(expenseLevel2Stub).toHaveBeenCalledOnce();
        expect(expenseSpotnanaStub).toHaveBeenCalledOnce();
      });
    });
    /**
     * Endpoint can simulate good enough match scenarios
     */
    describe("good scenario", { retry: 1 }, () => {
      it("should be able to create good card scenario for airfare", async () => {
        const bookingType = BookingType.airfare;
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType,
          isOOP: false,
          scenario: "good",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(bookingType);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
        expect(expenseLevel2Stub).toBeCalledTimes(0);
        expect(expenseSpotnanaStub).toHaveBeenCalledOnce();
      });

      it("should be able to create good card scenario for vehicleRental", async () => {
        const bookingType = BookingType.vehicleRental;
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType,
          isOOP: false,
          scenario: "good",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(bookingType);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
        expect(expenseLevel2Stub).toBeCalledTimes(0);
        expect(expenseSpotnanaStub).toHaveBeenCalledOnce();
      });

      it("should be able to create good card scenario for hotel", async () => {
        const bookingType = BookingType.hotel;
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType,
          isOOP: false,
          scenario: "good",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(bookingType);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
        // bit of an odd ball, but hotel doesn't have perfect match so make sense,
        // but if we stop can just change test as it isn't fundamental to functionality
        expect(expenseLevel2Stub).toHaveBeenCalledOnce();
        expect(expenseSpotnanaStub).toHaveBeenCalledOnce();
      });

      it("should support arranger scenario using travelerIDs for airfare", async () => {
        const bookingType = BookingType.airfare;
        const body = {
          userID: protoUser.ID,
          bookingType,
          isOOP: false,
          scenario: "good",
          cardReferenceID: "test-card-token",
          travelerIDs: [travelUser.ID],
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        const [pnr] = spotnanaData.tripDetails.pnrs;
        const [traveler] = pnr.travelerDetails;
        const [bookingHistory] = pnr.bookingHistory;
        const booker = bookingHistory.bookerInfo;
        const user = traveler.travelerInfo?.user;
        expect(user).to.exist;
        expect(user.email).to.equal(travelUser.loginID);
        expect(user.name.family1).to.equal(travelUser.lastName);
        expect(user.name.given).to.equal(travelUser.firstName);

        expect(booker).to.exist;
        expect(booker.email).to.equal(protoUser.loginID);
        expect(booker.name).to.equal(`${protoUser.firstName} ${protoUser.lastName}`);
        expect(getBookingType(synthExpense.mcc)).to.equal(bookingType);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
        expect(expenseLevel2Stub).toBeCalledTimes(0);
        expect(expenseSpotnanaStub).toHaveBeenCalledOnce();
      });

      it("should support arranger scenario using travelerIDs for vehicleRental", async () => {
        const bookingType = BookingType.vehicleRental;
        const body = {
          userID: protoUser.ID,
          bookingType,
          isOOP: false,
          scenario: "good",
          cardReferenceID: "test-card-token",
          travelerIDs: [travelUser.ID],
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        const [pnr] = spotnanaData.tripDetails.pnrs;
        const [traveler] = pnr.travelerDetails;
        const [bookingHistory] = pnr.bookingHistory;
        const booker = bookingHistory.bookerInfo;
        const user = traveler.travelerInfo?.user;
        expect(user).to.exist;
        expect(user.email).to.equal(travelUser.loginID);
        expect(user.name.family1).to.equal(travelUser.lastName);
        expect(user.name.given).to.equal(travelUser.firstName);

        expect(booker).to.exist;
        expect(booker.email).to.equal(protoUser.loginID);
        expect(booker.name).to.equal(`${protoUser.firstName} ${protoUser.lastName}`);
        expect(getBookingType(synthExpense.mcc)).to.equal(bookingType);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
        expect(expenseLevel2Stub).toBeCalledTimes(0);
        expect(expenseSpotnanaStub).toHaveBeenCalledOnce();
      });

      it("should support arranger scenario using travelerIDs for hotel", async () => {
        const bookingType = BookingType.hotel;
        const body = {
          userID: protoUser.ID,
          bookingType,
          isOOP: false,
          scenario: "good",
          cardReferenceID: "test-card-token",
          travelerIDs: [travelUser.ID],
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        const [pnr] = spotnanaData.tripDetails.pnrs;
        const [traveler] = pnr.travelerDetails;
        const [bookingHistory] = pnr.bookingHistory;
        const booker = bookingHistory.bookerInfo;
        const user = traveler.travelerInfo?.user;
        expect(user).to.exist;
        expect(user.email).to.equal(travelUser.loginID);
        expect(user.name.family1).to.equal(travelUser.lastName);
        expect(user.name.given).to.equal(travelUser.firstName);

        expect(booker).to.exist;
        expect(booker.email).to.equal(protoUser.loginID);
        expect(booker.name).to.equal(`${protoUser.firstName} ${protoUser.lastName}`);
        expect(getBookingType(synthExpense.mcc)).to.equal(bookingType);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
        expect(expenseLevel2Stub).toHaveBeenCalledOnce();
        expect(expenseSpotnanaStub).toHaveBeenCalledOnce();
      });
    });
    /**
     * Endpoint can simulate conflicting scenarios with many good bookings for one expense
     */
    describe("manyGoodBookings scenario", () => {
      it("should be able to create manyGoodBookings card scenario for airfare", async () => {
        const bookingType = BookingType.airfare;
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType,
          isOOP: false,
          scenario: "manyGoodBookings",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(bookingType);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
        expect(expenseLevel2Stub).toBeCalledTimes(0);
        expect(expenseSpotnanaStub).toBeCalledTimes(2);
      });

      it("should be able to create manyGoodBookings card scenario for vehicleRental", async () => {
        const bookingType = BookingType.vehicleRental;
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType,
          isOOP: false,
          scenario: "manyGoodBookings",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(bookingType);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
        expect(expenseLevel2Stub).toBeCalledTimes(0);
        expect(expenseSpotnanaStub).toHaveBeenCalledTimes(2);
      });

      it("should be able to create manyGoodBookings card scenario for hotel", async () => {
        const bookingType = BookingType.hotel;
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType,
          isOOP: false,
          scenario: "manyGoodBookings",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(bookingType);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
        expect(expenseLevel2Stub).toBeCalledTimes(0);
        expect(expenseSpotnanaStub).toHaveBeenCalledTimes(2);
      });
    });
    /**
     * Endpoint can simulate conflicting scenarios with many good expense in relation to one TMC booking
     */
    describe("manyGoodExpenses scenario", () => {
      it("should be able to create manyGoodExpenses card scenario for airfare", async () => {
        const bookingType = BookingType.airfare;
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType,
          isOOP: false,
          scenario: "manyGoodExpenses",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(bookingType);
        expect(expenseCreateStub).toHaveBeenCalledTimes(2);
        expect(expenseLevel2Stub).toBeCalledTimes(0);
        expect(expenseSpotnanaStub).toHaveBeenCalledOnce();
      });

      it("should be able to create manyGoodExpenses card scenario for vehicleRental", async () => {
        const bookingType = BookingType.vehicleRental;
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType,
          isOOP: false,
          scenario: "manyGoodExpenses",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(bookingType);
        expect(expenseCreateStub).toHaveBeenCalledTimes(2);
        expect(expenseLevel2Stub).toBeCalledTimes(0);
        expect(expenseSpotnanaStub).toHaveBeenCalledOnce();
      });

      it("should be able to create manyGoodExpenses card scenario for hotel", async () => {
        const bookingType = BookingType.hotel;
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType,
          isOOP: false,
          scenario: "manyGoodExpenses",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(bookingType);
        expect(expenseCreateStub).toHaveBeenCalledTimes(2);
        expect(expenseLevel2Stub).toBeCalledTimes(0);
        expect(expenseSpotnanaStub).toHaveBeenCalledOnce();
      });
    });
    /**
     * Endpoint can create data
     */
    describe("none scenario", () => {
      it("should be able to create data to be used manually for none OOP", async () => {
        const body = {
          userID: "USER-0",
          bookingType: "airfare",
          isOOP: true,
          scenario: "none",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(BookingType.airfare);
        expect(expenseCreateStub).toBeCalledTimes(0);
        expect(expenseLevel2Stub).toBeCalledTimes(0);
        expect(expenseSpotnanaStub).toBeCalledTimes(0);
      });

      it("should be able to create none card scenario for airfare", async () => {
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType: "airfare",
          isOOP: false,
          scenario: "none",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(BookingType.airfare);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
      });

      it("should be able to create none card scenario for vehicleRental", async () => {
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType: "vehicleRental",
          isOOP: false,
          scenario: "none",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(BookingType.vehicleRental);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
      });

      it("should be able to create none card scenario for hotel", async () => {
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType: "hotel",
          isOOP: false,
          scenario: "none",
          cardReferenceID: "test-card-token",
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(getBookingType(synthExpense.mcc)).to.equal(BookingType.hotel);
        expect(expenseCreateStub).toHaveBeenCalledOnce();
      });
    });

    /**
     * Endpoint can take a list of operations to use to build 'ad-hoc' scenarios
     */
    describe("operations", () => {
      it("should just prep scenario and not run if no operations given", async () => {
        const bookingType = BookingType.hotel;
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType,
          isOOP: false,
          operations: [],
          cardReferenceID: "test-card-token",
        };

        const resp = await invokeBookingMatching(body, orgid);
        expect(resp).to.exist;
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(expenseCreateStub).toBeCalledTimes(0);
        expect(expenseLevel2Stub).toBeCalledTimes(0);
        expect(expenseSpotnanaStub).toBeCalledTimes(0);
      });

      it("should enforce some ordering", async () => {
        const bookingType = BookingType.hotel;
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType,
          isOOP: false,
          operations: ["level2", "expense"],
          cardReferenceID: "test-card-token",
        };

        const resp = await invokeBookingMatching(body, orgid);
        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(400);
        expect(resp.body.errorMessage).to.contain("expense should always precede creation level2");
      });

      it("should throw if operations do not make sense", async () => {
        const bookingType = BookingType.hotel;
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType,
          isOOP: false,
          operations: ["expense", "cast-spell", "roll-dice"],
          cardReferenceID: "test-card-token",
        };

        const resp = await invokeBookingMatching(body, orgid);
        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(400);
      });

      it("should run operations", async () => {
        const bookingType = BookingType.hotel;
        const body = {
          userID: "5bac238f6b1bb72fb6adb7b2",
          bookingType,
          isOOP: false,
          operations: ["expense", "expense", "level2", "spotnana", "spotnana"],
          cardReferenceID: "test-card-token",
        };

        const resp = await invokeBookingMatching(body, orgid);
        expect(resp.statusCode).to.equal(200);
        const { synthExpense, level2Data, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(level2Data).to.exist;
        expect(spotnanaData).to.exist;
        expect(expenseCreateStub).toBeCalledTimes(2);
        expect(expenseLevel2Stub).toHaveBeenCalledOnce();
        expect(expenseSpotnanaStub).toBeCalledTimes(2);
      });
    });

    describe("below threshold attribute", () => {
      it("airfare - creates data with amount below set threshold", async () => {
        const body = {
          userID: "USER-0",
          bookingType: "airfare",
          isOOP: true,
          scenario: "perfect",
          isBelowThresholdAmount: true,
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;

        const { synthExpense, level2Data, spotnanaData } = resp.body;

        expect(synthExpense).to.exist;
        expect(synthExpense.amount).to.be.lessThan(
          travelTolerances.airfare.incidentalThresholdAmount,
        );
        expect(level2Data.airfare[0].totalFare).to.be.lessThan(
          travelTolerances.airfare.incidentalThresholdAmount,
        );
        const pnrBookingAmount = Math.trunc(
          SpotnanaPnrHandler.getAllPossibleAmounts(spotnanaData).amount,
        );
        expect(pnrBookingAmount).to.be.lessThan(travelTolerances.airfare.incidentalThresholdAmount);
      });
      it("vehicleRental - creates data with amount below set threshold", async () => {
        const body = {
          userID: "USER-0",
          bookingType: "vehicleRental",
          isOOP: true,
          scenario: "perfect",
          isBelowThresholdAmount: true,
        };
        const resp = await invokeBookingMatching(body, orgid);

        expect(resp).to.exist;
        expect(resp.statusCode).to.equal(200);
        expect(resp.body).to.exist;
        const { synthExpense, spotnanaData } = resp.body;
        expect(synthExpense).to.exist;
        expect(synthExpense.amount).to.be.lessThan(
          travelTolerances.vehicleRental.incidentalThresholdAmount,
        );

        const pnrBookingAmount = Math.trunc(
          SpotnanaPnrHandler.getAllPossibleAmounts(spotnanaData).amount,
        );
        expect(pnrBookingAmount).to.be.lessThan(
          travelTolerances.vehicleRental.incidentalThresholdAmount,
        );
      });
    });
    it("vehicleRental - creates data with amount below set threshold", async () => {
      const body = {
        userID: "USER-0",
        bookingType: "hotel",
        isOOP: true,
        scenario: "perfect",
        isBelowThresholdAmount: true,
      };
      const resp = await invokeBookingMatching(body, orgid);

      expect(resp).to.exist;
      expect(resp.statusCode).to.equal(200);
      expect(resp.body).to.exist;
      const { synthExpense, spotnanaData } = resp.body;
      expect(synthExpense).to.exist;
      expect(synthExpense.amount).to.be.lessThan(travelTolerances.hotel.incidentalThresholdAmount);

      const pnrBookingAmount = Math.trunc(
        SpotnanaPnrHandler.getAllPossibleAmounts(spotnanaData).amount,
      );
      expect(pnrBookingAmount).to.be.lessThan(travelTolerances.hotel.incidentalThresholdAmount);
    });
  });
});
