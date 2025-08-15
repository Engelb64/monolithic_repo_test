import _ from "lodash";
import { beforeAll, describe, expect, it } from "vitest";

import { BookingType } from "@core/center-sdk";
import { type IUser } from "@core/common";
import * as Test from "@core/test-utils";
import { authTestUser, getAuthToken, TestCredentials } from "@core/test-utils";

import { RuleType } from "../rules";

const environment = "stage";
const ctx = Test.Mocks.getMockContext({
  service: "policies-tests",
  useLogger: true,
  params: { IsIntegrationTest: true },
  overrideEnv: environment,
});

let fmToken: string;
let travelManagerToken: string;
let ea1UserID: string;
let spUserID: string;

// @ts-expect-error TS2322
let rulesToDelete: string[] = null;

describe("Policies, integration", { timeout: 100_000, retry: 2 }, () => {
  beforeAll(
    async () => {
      Test.log(`Test environment is ${environment}.`);

      Test.log("Loading credentials for finance manager...");
      fmToken = await getAuthToken(ctx, TestCredentials.ios.FM);

      Test.log("Loading credentials for spender...");
      const spTestUser = await authTestUser(ctx, TestCredentials.ios.SP);
      const spUser = await Users.getByLoginID(spTestUser.loginID, 200);
      spUserID = spUser.ID;
      expect(spUserID).to.equal(spTestUser.userID);
      Test.log(`Spender's login ID is ${spTestUser.loginID}.`);

      Test.log("Loading credentials for EA1 spender...");
      const ea1TestUser = await authTestUser(ctx, TestCredentials.ios.ea1SP);
      const ea1User = await Users.getByLoginID(ea1TestUser.loginID, 200);
      ea1UserID = ea1User.ID;
      expect(ea1UserID).to.equal(ea1TestUser.userID);
      Test.log(`EA1's login ID is ${ea1TestUser.loginID}.`);

      // Test.log("Loading credentials for v3test spender...");
      // const ea1TestUser = await authTestUser(ctx, TestCredentials.v3test.SP3);
      // const ea1User = await Users.getByLoginID(ea1TestUser.loginID, 200);
      // ea1UserID = ea1User.ID;
      // expect(ea1UserID).to.equal(ea1TestUser.userID);
      // Test.log(`EA1's login ID is ${ea1TestUser.loginID}.`);

      Test.log("Loading credentials for travel manager...");
      travelManagerToken = await getAuthToken(ctx, TestCredentials.travel.TM);
    },
    // This setup is slow
    100_000,
  );

  it("should get list of rules", async () => {
    const response = await Rules.getByType(RuleType.customApprovalRouting, 200);

    rulesToDelete = response?.data.map((rule) => rule.ID);
  });

  it("should delete rules from previous test", async () => {
    for (const ruleID of rulesToDelete) {
      await Rules.delete(ruleID, 204);
    }

    const response = await Rules.getByType(RuleType.customApprovalRouting, 200);

    expect(response?.data.length).to.equal(0);
  });

  it("should create and delete a custom approval rules", async () => {
    const customApprovalRule = Rules.genericCustomRuleBody({ ID: spUserID }, { ID: ea1UserID });
    // let response = await Rules.create(customApprovalRule, 200);
    // let response1 = await Rules.create(customApprovalRule, 200);

    const responses = await Promise.all([
      Rules.create(customApprovalRule, 200),
      Rules.create(customApprovalRule, 200),
      Rules.create(customApprovalRule, 200),
      Rules.create(customApprovalRule, 200),
      Rules.create(customApprovalRule, 200),
      Rules.create(customApprovalRule, 200),
      Rules.create(customApprovalRule, 200),
    ]);

    for (const response of responses) {
      await Rules.delete(response?.data.ID, 204);
    }

    const getResponse = await Rules.getByType(RuleType.customApprovalRouting, 200);
    _.each(getResponse?.data, (rule) => {
      // expect(rule.ID).to.not.equal(ruleID);
      _.each(responses, (newRule) => {
        expect(rule.ID).to.not.equal(newRule?.data.ID);
      });
    });
  });

  it("should return error for travel policy groups requests if miss policyID", async () => {
    await TravelPolicy.getPolicyGroups(null, travelManagerToken, 500);
  });

  it("should return error for policy groups requests if wrong policyID", async () => {
    await TravelPolicy.getPolicyGroups("wrongID", travelManagerToken, 500);
  });

  it("should get list of Travel rules", async () => {
    const policies = await TravelPolicy.getPolicies(travelManagerToken, 200);
    const defaultPolicy = policies.find((policy) => policy.type === "DEFAULT");
    expect(defaultPolicy).not.to.be.undefined;
    expect(defaultPolicy?.ID).not.to.be.undefined;

    const groups = await TravelPolicy.getPolicyGroups(defaultPolicy?.ID, travelManagerToken, 200);
    // group should have three policy groups by booking type - airfare,vehicleRental,hotel
    expect(groups.length).to.equal(3);

    const types = new Set([BookingType.vehicleRental, BookingType.hotel, BookingType.airfare]);

    groups.forEach((group) => {
      expect(group?.policyID).not.to.be.undefined;
      expect(group?.rules).not.to.be.undefined;
      expect(group?.ID).not.to.be.undefined;
      expect(types.has(group.type)).to.be.true;
    });
  });

  //todo temp commented (endpoint was not exist on stable and test failed)
  // it("should create and delete a custom approval rules bulk", async function() {
  // 	let customApprovalRule = Rules.genericCustomRuleBody({ID: spUserID}, {ID: ea1UserID});
  // 	const rules = [];
  // 	for (let i = 0; i < 1; i++) {
  // 		rules.push(customApprovalRule);
  // 	}
  //
  // 	const response = await Rules.createBulk(rules, 200);
  //
  // 	for (let item of response.body) {
  // 		await Rules.delete(item.ruleID, 204);
  // 	}
  // })
});

class Rules {
  static genericCustomRuleBody(targetUser, approverUser) {
    return {
      type: RuleType.customApprovalRouting,
      description: "Simple default rule",
      evaluation: {
        if: "all",
        conditions: [
          {
            operator: "eq",
            property: "userID",
            value: targetUser.ID,
          },
        ],
        actions: [
          {
            approver: {
              firstName: "Test",
              ID: approverUser.ID,
              lastName: "Approver",
            },
            operator: "setApproverToSpecificUser",
          },
        ],
      },
    };
  }

  static async create(rule, expectedStatusCode) {
    Test.log("Creating rule...");

    const request = {
      method: "POST",
      url: "/policies/v3.0/rules",
      data: rule,
    };

    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response?.data).to.exist;
      expect(response?.data.ID).to.exist;
    }

    return response;
  }

  static async createBulk(rules, expectedStatusCode) {
    Test.log("Creating rules...");

    const request = {
      method: "POST",
      url: "/policies/v3.0/rules/bulk",
      data: rules,
    };
    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    if (expectedStatusCode === 200) {
      expect(response?.data).to.exist;
      response?.data.forEach((item) => {
        expect(item.ruleID).to.exist;
      });
    }

    return response;
  }

  static async update(ruleID, requestBody, expectedStatusCode) {
    Test.log(`Updating rule ${ruleID}...`);

    const request = {
      method: "PUT",
      url: "/policies/v3.0/rules/{ruleID}",
      pathParams: { ruleID },
      data: requestBody,
    };

    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);

    return response;
  }

  static async updateRules(requestBody, expectedStatusCode) {
    Test.log("Updating rules...");

    const request = {
      method: "PUT",
      url: "/policies/v3.0/rules",
      data: requestBody,
    };

    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);

    return response;
  }

  static async getByID(ruleID, expectedStatusCode) {
    Test.log(`Getting rule ${ruleID}...`);

    const request = {
      method: "GET",
      url: `/policies/v3.0/rules/${ruleID}`,
    };

    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response?.data).to.exist;
      expect(response?.data.ID).to.equal(ruleID);
    }

    return response;
  }

  static async getAll(expectedStatusCode) {
    Test.log("Getting all rules...");

    const request = {
      method: "GET",
      url: "/policies/v3.0/rules",
    };

    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response?.data).to.exist;
    }

    return response;
  }

  static async getByType(type: RuleType, expectedStatusCode) {
    Test.log("Getting rules by type...");

    const request = {
      method: "GET",
      url: `/policies/v3.0/rules?type=${type}`,
    };

    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);

    if (expectedStatusCode === 200) {
      expect(response?.data).to.exist;
    }

    return response;
  }

  static async getOrderByType(type: RuleType, expectedStatusCode) {
    const request = {
      method: "GET",
      url: "/v3.0/order/rules/{type}",
      pathParams: { type },
    };

    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async setOrderByType(type: RuleType, ruleIDs: string[], expectedStatusCode) {
    const request = {
      method: "PUT",
      url: "/v3.0/order/rules/{type}",
      pathParams: { type },
      data: {
        ruleIDs,
      },
    };

    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }

  static async delete(ruleID, expectedStatusCode) {
    const request = {
      method: "DELETE",
      url: `/policies/v3.0/rules/${ruleID}`,
    };

    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response;
  }
}

class Users {
  static async getByLoginID(loginID: string, expectedStatusCode: number): Promise<IUser> {
    const urlString = `/users/v3.0/?loginid=${loginID}`;
    const request = {
      method: "GET",
      url: urlString,
    };

    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response?.data;
  }
}

class TravelPolicy {
  static async getPolicies(token, expectedStatusCode) {
    const urlString = "/policies/v3.0/travelpolicygroups";
    const request = {
      method: "GET",
      url: urlString,
    };

    const response = await Test.callAPI(environment, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response?.data;
  }

  static async getPolicyGroups(policyID, token, expectedStatusCode) {
    const urlString = `/policies/v3.0/travelpolicyrulegroup/${policyID}`;
    const request = {
      method: "GET",
      url: urlString,
    };

    if (expectedStatusCode >= 500) {
      await expect(Test.callAPI(environment, token, request)).rejects.toMatchObject({
        status: expectedStatusCode,
      });
    } else {
      const response = await Test.callAPI(environment, token, request);
      expect(response?.status).to.equal(expectedStatusCode);
      return response?.data;
    }
  }
}
