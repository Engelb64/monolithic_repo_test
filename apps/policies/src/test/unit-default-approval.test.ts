import type { SNSEvent } from "aws-lambda";
import _ from "lodash";
import { beforeAll, describe, expect, it } from "vitest";

import { RoleCode, Utils } from "@core/common";
import { Expect } from "@core/test-utils";

import { RuleType } from "../rules";
import deleteUserEvent from "./deleteUserSNS.json";
import { Expenses, Users } from "./external-services";
import {
  api,
  approver1,
  ctx,
  evalAndGetApproverIDInActionOn,
  ExpensePolicies,
  financeManager,
  guestTraveler1,
  Rules,
  setContextUser,
  setup,
  spender,
  spender2,
  spender3,
  spender4,
  travelArranger,
  travelManager,
  UnitTestRequest,
} from "./setup-unit-tests";
import SNSTemplate from "./SNSTemplate.json";

describe("Default Approval rules from DynamoDB", () => {
  beforeAll(setup);

  describe("POST /v3.0/rules", () => {
    it("should fail create rule if GT is approver", async () => {
      const oldSpenderUserID = _.clone(spender.ID);
      spender.ID = Utils.newID();

      const ruleBody = {
        type: RuleType.defaultApprovalRouting,
        description: "Simple rule to update",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender.ID,
            },
            {
              operator: "neq",
              property: "currentApprover.user.ID",
              value: approver1.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: guestTraveler1.firstName,
                ID: guestTraveler1.ID,
                lastName: guestTraveler1.lastName,
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };

      const newRuleResponse = await Rules.create(ruleBody, 400);
      expect(newRuleResponse.body).to.exist;
      expect(newRuleResponse.body.errorMessage).to.equal(
        "Invalid request. Invalid rule: GT in approvers list",
      );

      spender.ID = oldSpenderUserID;
    });
  });

  describe("POST /v3.0/rules/bulk", () => {
    it("should create a default approval rules bulk", async () => {
      const ruleBody = {
        type: RuleType.defaultApprovalRouting,
        description: "Simple default rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender3.ID,
            },
            {
              operator: "neq",
              property: "currentApprover.user.ID",
              value: approver1.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Approver",
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };

      const newRuleResponse = await Rules.createBulk([ruleBody], 200);
      Expect.exists(newRuleResponse.body);

      for (const item of newRuleResponse.body) {
        const newRuleBody = await Rules.getByID(item.ruleID, 200);
        expect(newRuleBody.body.evaluation.actions.length).to.equal(1);
        expect(newRuleBody.body.evaluation.conditions.length).to.equal(2);
      }
    });

    it("should fail create a default approval rules bulk if approver is GT", async () => {
      const ruleBody = {
        type: RuleType.defaultApprovalRouting,
        description: "Simple default rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender3.ID,
            },
            {
              operator: "neq",
              property: "currentApprover.user.ID",
              value: approver1.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: guestTraveler1.firstName,
                ID: guestTraveler1.ID,
                lastName: guestTraveler1.lastName,
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };

      const newRuleResponse = await Rules.createBulk([ruleBody], 200);
      Expect.exists(newRuleResponse.body);

      for (const item of newRuleResponse.body as Record<string, unknown>[]) {
        await Rules.getByID(item.ruleID, 400);
        expect(item.error).to.equal("GTs in approvers list");
      }
    });

    it("should return error on wrong rule type create a default approval rules bulk", async () => {
      const ruleBody = {
        type: "IncorrectType",
        description: "Simple default rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender.ID,
            },
            {
              operator: "neq",
              property: "currentApprover.user.ID",
              value: approver1.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Approver",
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };

      const response = await Rules.createBulk([ruleBody], 200);
      expect(response.statusCode).to.equal(200);
      Expect.exists(response.body);

      for (const item of response.body as Record<string, unknown>[]) {
        expect(item).to.not.have.property("ruleID");
        expect(item).to.have.property("error");
        expect(item.error).to.include("is not one of enum values:");
      }
    });
  });

  describe("POST /v3.0", () => {
    it("should auto create a default expense policy", async () => {
      const policies = await ExpensePolicies.getAll(200);
      expect(policies.body.length).to.equal(1);

      const originalPolicy = _.find(policies.body, (policy: any) => {
        return policy.name === "Default Expense Policy";
      });
      expect(originalPolicy).to.exist;
    });

    it("should create a default approval routing rule", async () => {
      const ruleBody = {
        type: RuleType.defaultApprovalRouting,
        description: "Simple default rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender.ID,
            },
            {
              operator: "neq",
              property: "currentApprover.user.ID",
              value: approver1.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Approver",
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };

      const newRuleResponse = await Rules.create(ruleBody, 200);

      const newRuleBody = await Rules.getByID(newRuleResponse.body.ID, 200);
      expect(newRuleBody.body.evaluation.actions.length).to.equal(1);
      expect(newRuleBody.body.evaluation.conditions.length).to.equal(2);
    });

    it("should return error on wrong rule type", async () => {
      const ruleBody = {
        type: "IncorrectType",
        description: "Simple default rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender.ID,
            },
            {
              operator: "neq",
              property: "currentApprover.user.ID",
              value: approver1.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Approver",
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };

      const response = await Rules.create(ruleBody, 400);
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.include("is not one of enum values:");
    });

    it("should return error on non-existent approver user ID", async () => {
      const createRequest = {
        httpMethod: "POST",
        url: "/v3.0/rules",
        body: {
          type: RuleType.defaultApprovalRouting,
          description: "Simple default rule",
          evaluation: {
            if: "all",
            conditions: [
              {
                operator: "eq",
                property: "userID",
                value: spender.ID,
              },
              {
                operator: "neq",
                property: "currentApprover.user.ID",
                value: "BogusApproverID",
              },
            ],
            actions: [
              {
                approver: {
                  firstName: "Test",
                  ID: "BogusApproverID",
                  lastName: "Approver",
                },
                operator: "setApproverToSpecificUser",
              },
            ],
          },
        },
      };

      const response = await UnitTestRequest.callAPI(api, createRequest, ctx);
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.include(
        "Approver user from Default approval rule actions not found",
      );
    });

    it("should return error on create duplicated default approval rule", async () => {
      const oldSpenderUserID = _.clone(spender.ID);
      spender.ID = Utils.newID();
      const createRequest = {
        httpMethod: "POST",
        url: "/v3.0/rules",
        body: {
          type: RuleType.defaultApprovalRouting,
          description: "Simple default rule",
          evaluation: {
            if: "all",
            conditions: [
              {
                operator: "eq",
                property: "userID",
                value: spender.ID,
              },
              {
                operator: "neq",
                property: "currentApprover.user.ID",
                value: approver1.ID,
              },
            ],
            actions: [
              {
                approver: {
                  firstName: "Test",
                  ID: approver1.ID,
                  lastName: "Approver",
                },
                operator: "setApproverToSpecificUser",
              },
            ],
          },
        },
      };

      let response = await UnitTestRequest.callAPI(api, createRequest, ctx);
      expect(response.statusCode).to.equal(200);
      response = await UnitTestRequest.callAPI(api, createRequest, ctx);
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.include("already exists");

      spender.ID = oldSpenderUserID;
    });

    it("should create a default approval routing rule as TA", async () => {
      const defaultUser = ctx.user;
      const ruleBody = {
        type: RuleType.defaultApprovalRouting,
        description: "Simple default rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender4.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Approver",
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };
      setContextUser(ctx, travelArranger);
      const newRuleResponse = await Rules.create(ruleBody, 200);

      const newRuleBody = await Rules.getByID(newRuleResponse.body.ID, 200);
      expect(newRuleBody.body.evaluation.actions.length).to.equal(1);
      expect(newRuleBody.body.evaluation.conditions.length).to.equal(1);

      setContextUser(ctx, defaultUser);
      ctx.user.orgID = financeManager.orgID;
    });

    it("should create a default approval routing rule as TM", async () => {
      const defaultUser = ctx.user;
      const ruleBody = {
        type: RuleType.defaultApprovalRouting,
        description: "Simple default rule",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: guestTraveler1.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Approver",
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };
      setContextUser(ctx, travelManager);

      const newRuleResponse = await Rules.create(ruleBody, 200);

      const newRuleBody = await Rules.getByID(newRuleResponse.body.ID, 200);
      expect(newRuleBody.body.evaluation.actions.length).to.equal(1);
      expect(newRuleBody.body.evaluation.conditions.length).to.equal(1);

      setContextUser(ctx, defaultUser);
      ctx.user.orgID = financeManager.orgID;
    });
  });

  describe("POST /v3.0/expense/workflow/execution", () => {
    it("should set default approver", async () => {
      const expense = Expenses.create(ctx.user.orgID);
      expense.userID = spender2.ID;
      expense.status = "submitted";

      const ruleBody = {
        type: RuleType.defaultApprovalRouting,
        description: "Simple rule to test default approval routing",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender2.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Update",
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };

      await Rules.create(ruleBody, 200);
      setContextUser(ctx, spender);
      const currentApproverID = await evalAndGetApproverIDInActionOn(expense, ctx);
      // @ts-expect-error TS2532
      expect(currentApproverID).to.equal(ruleBody.evaluation.actions[0].approver.ID);
    });
  });

  describe("PUT /v3.0/rules/{ruleID}", () => {
    it("should fail update rule if GT is approver", async () => {
      const oldSpenderUserID = _.clone(spender.ID);
      spender.ID = Utils.newID();

      const ruleBody = {
        type: RuleType.defaultApprovalRouting,
        description: "Simple rule to update",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender.ID,
            },
            {
              operator: "neq",
              property: "currentApprover.user.ID",
              value: approver1.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Update",
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };

      const newRuleResponse = await Rules.create(ruleBody, 200);

      const update = {
        evaluation: {
          actions: [
            {
              approver: {
                firstName: guestTraveler1.firstName,
                ID: guestTraveler1.ID,
                lastName: guestTraveler1.lastName,
              },
              operator: "setApproverToSpecificUser",
            },
          ],
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender.ID,
            },
            {
              operator: "neq",
              property: "currentApprover.user.ID",
              value: approver1.ID,
            },
          ],
        },
      };

      const response = await Rules.update(newRuleResponse.body.ID, update, 400);
      expect(response.body).to.exist;

      const updatedRule = await Rules.getByID(newRuleResponse.body.ID, 200);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. Invalid rule: GT in approvers list",
      );

      // @ts-expect-error TS2532
      const createdRuleApprover = ruleBody.evaluation.actions[0].approver.ID;
      expect(createdRuleApprover).to.equal(updatedRule.body.evaluation.actions[0].approver.ID);

      spender.ID = oldSpenderUserID;
    });
  });

  describe("PUT /v3.0/rules", () => {
    it("should update rules - success", async () => {
      const oldSpenderUserID = _.clone(spender.ID);
      spender.ID = Utils.newID();

      const ruleBody = {
        type: RuleType.defaultApprovalRouting,
        description: "Simple rule to update",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender.ID,
            },
            {
              operator: "neq",
              property: "currentApprover.user.ID",
              value: approver1.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Update",
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };

      const newRuleResponse = await Rules.create(ruleBody, 200);

      const updateBody: any = [
        {
          ID: newRuleResponse.body.ID,
          rule: {
            evaluation: {
              actions: [
                {
                  approver: {
                    firstName: "PDP-11",
                    ID: approver1.ID,
                    lastName: "Digital",
                  },
                  operator: "setApproverToSpecificUser",
                },
              ],
            },
          },
        },
      ];

      const response = await Rules.updateRules(updateBody, 200);
      expect(response.body).to.exist;

      for (const iterator of updateBody) {
        const updatedRuleBody = await Rules.getByID(iterator.ID, 200);
        expect(updatedRuleBody.body.evaluation.actions.length).to.equal(1);

        let updatedRuleApprover = updatedRuleBody.body.evaluation.actions[0].approver;
        const iteratorApprover = iterator.rule.evaluation.actions[0].approver;

        expect(updatedRuleApprover.firstName).to.equal(iteratorApprover.firstName);
        expect(updatedRuleApprover.lastName).to.equal(iteratorApprover.lastName);
        expect(updatedRuleApprover.ID).to.equal(iteratorApprover.ID);

        const responseBodyItem = response.body.find((b) => b.ID === iterator.ID);
        expect(responseBodyItem.rule.evaluation.actions.length).to.equal(1);

        updatedRuleApprover = responseBodyItem.rule.evaluation.actions[0].approver;

        expect(updatedRuleApprover.firstName).to.equal(iteratorApprover.firstName);
        expect(updatedRuleApprover.lastName).to.equal(iteratorApprover.lastName);
        expect(updatedRuleApprover.ID).to.equal(iteratorApprover.ID);

        expect(responseBodyItem.success).to.equal(true);
      }

      spender.ID = oldSpenderUserID;
    });

    it("should fail update rules if GT is approver", async () => {
      const oldSpenderUserID = _.clone(spender.ID);
      spender.ID = Utils.newID();

      const ruleBody = {
        type: RuleType.defaultApprovalRouting,
        description: "Simple rule to update",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender.ID,
            },
            {
              operator: "neq",
              property: "currentApprover.user.ID",
              value: approver1.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Update",
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };

      const newRuleResponse = await Rules.create(ruleBody, 200);

      const updateBody: any = [
        {
          ID: newRuleResponse.body.ID,
          rule: {
            evaluation: {
              actions: [
                {
                  approver: {
                    firstName: guestTraveler1.firstName,
                    ID: guestTraveler1.ID,
                    lastName: guestTraveler1.lastName,
                  },
                  operator: "setApproverToSpecificUser",
                },
              ],
            },
          },
        },
      ];

      const response = await Rules.updateRules(updateBody, 200);
      expect(response.body).to.exist;

      for (const responseItem of response.body) {
        const updatedRule = await Rules.getByID(newRuleResponse.body.ID, 200);
        expect(responseItem.error).to.equal("GTs in approvers list");

        // @ts-expect-error TS2532
        const createdRuleApprover = ruleBody.evaluation.actions[0].approver.ID;
        expect(createdRuleApprover).to.equal(updatedRule.body.evaluation.actions[0].approver.ID);
      }

      spender.ID = oldSpenderUserID;
    });

    it("should update rules - No ID", async () => {
      const oldSpenderUserID = _.clone(spender.ID);
      spender.ID = Utils.newID();

      const ruleBody = {
        type: RuleType.defaultApprovalRouting,
        description: "Simple rule to update",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender.ID,
            },
            {
              operator: "neq",
              property: "currentApprover.user.ID",
              value: approver1.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Update",
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };

      const newRuleResponse = await Rules.create(ruleBody, 200);

      // @ts-expect-error TS2322
      const id: string = null;
      const updateBody: any = [
        {
          ID: id,
          rule: {
            evaluation: {
              actions: [
                {
                  approver: {
                    firstName: "PDP-11",
                    ID: approver1.ID,
                    lastName: "Digital",
                  },
                  operator: "setApproverToSpecificUser",
                },
              ],
            },
          },
        },
      ];

      const response = await Rules.updateRules(updateBody, 200);
      expect(response.body).to.exist;
      expect(response.body.find((b) => b.ID === id).success).to.equal(false);
      expect(response.body.find((b) => b.ID === id).error).to.exist;

      const updatedRuleBody = await Rules.getByID(newRuleResponse.body.ID, 200);
      expect(updatedRuleBody.body.evaluation.actions.length).to.equal(1);

      const updatedRuleApprover = updatedRuleBody.body.evaluation.actions[0].approver;
      // @ts-expect-error TS2532
      const iteratorApprover = ruleBody.evaluation.actions[0].approver;

      expect(updatedRuleApprover.firstName).to.equal(iteratorApprover.firstName);
      expect(updatedRuleApprover.lastName).to.equal(iteratorApprover.lastName);
      expect(updatedRuleApprover.ID).to.equal(iteratorApprover.ID);

      spender.ID = oldSpenderUserID;
    });

    it("should update rules - Not Found", async () => {
      const oldSpenderUserID = _.clone(spender.ID);
      spender.ID = Utils.newID();

      const ruleBody = {
        type: RuleType.defaultApprovalRouting,
        description: "Simple rule to update",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: spender.ID,
            },
            {
              operator: "neq",
              property: "currentApprover.user.ID",
              value: approver1.ID,
            },
          ],
          actions: [
            {
              approver: {
                firstName: "Test",
                ID: approver1.ID,
                lastName: "Update",
              },
              operator: "setApproverToSpecificUser",
            },
          ],
        },
      };

      const newRuleResponse = await Rules.create(ruleBody, 200);

      const id: string = Utils.newID();
      const updateBody: any = [
        {
          ID: id,
          rule: {
            evaluation: {
              actions: [
                {
                  approver: {
                    firstName: "PDP-11",
                    ID: approver1.ID,
                    lastName: "Digital",
                  },
                  operator: "setApproverToSpecificUser",
                },
              ],
            },
          },
        },
      ];

      const response = await Rules.updateRules(updateBody, 200);
      expect(response.body).to.exist;
      expect(response.body.find((b) => b.ID === id).success).to.equal(false);
      expect(response.body.find((b) => b.ID === id).error).to.exist;

      const updatedRuleBody = await Rules.getByID(newRuleResponse.body.ID, 200);
      expect(updatedRuleBody.body.evaluation.actions.length).to.equal(1);

      const updatedRuleApprover = updatedRuleBody.body.evaluation.actions[0].approver;
      // @ts-expect-error TS2532
      const iteratorApprover = ruleBody.evaluation.actions[0].approver;

      expect(updatedRuleApprover.firstName).to.equal(iteratorApprover.firstName);
      expect(updatedRuleApprover.lastName).to.equal(iteratorApprover.lastName);
      expect(updatedRuleApprover.ID).to.equal(iteratorApprover.ID);

      spender.ID = oldSpenderUserID;
    });
  });

  describe(
    "SNS Users",
    {
      // @FIXME was broken in S3
      skip: true,
    },
    () => {
      it("should remove user as spender and approver in default approver rules on delete user SNS events", async () => {
        const carsonRobinson = Users.create({
          lastName: "Robinson",
          firstName: "Carson",
          roles: [RoleCode.SP],
          costCenterIDs: ["Sales"],
          cards: ["card-id"],
        });
        const carsonRobinsonID = carsonRobinson.ID;
        const carsonRobinsonRule: any = {
          type: RuleType.defaultApprovalRouting,
          evaluation: {
            actions: [
              {
                approver: { ID: null },
                operator: "setApproverToSpecificUser",
              },
            ],
            conditions: [
              {
                operator: "eq",
                property: "userID",
                value: carsonRobinsonID,
              },
              {
                operator: "neq",
                property: "currentApprover.user.ID",
                value: null,
              },
            ],
            if: "all",
          },
          description: `Set default approver for user ${carsonRobinsonID}`,
        };

        const {
          body: { ID: carsonRobinsonRuleID },
        } = await Rules.create(carsonRobinsonRule, 200);

        const SNSDeleteUser: SNSEvent = _.clone(SNSTemplate) as SNSEvent;
        const SNSData = SNSDeleteUser.Records[0]?.Sns || { Message: "", TopicArn: "" };

        deleteUserEvent.Message.data.ID = carsonRobinsonID;

        SNSData.Message = JSON.stringify(deleteUserEvent.Message);
        SNSData.TopicArn = deleteUserEvent.TopicArn;

        // Make user an approver for someone else
        let response = await Rules.getAll(200);
        const items = response.body;
        const approvedBy = items.find(
          (rule) =>
            rule.ID !== carsonRobinsonRuleID && rule.type === RuleType.defaultApprovalRouting,
        );
        // const targetUserID = approvedBy.evaluation.conditions.find(cond => cond.operator === "eq").value;
        const update = {
          evaluation: {
            actions: [
              {
                approver: {
                  ID: carsonRobinsonID,
                },
                operator: "setApproverToSpecificUser",
              },
            ],
            conditions: [
              {
                operator: "eq",
                property: "userID",
                value: spender.ID,
              },
              {
                operator: "neq",
                property: "currentApprover.user.ID",
                value: carsonRobinsonID,
              },
            ],
          },
        };

        response = await Rules.update(approvedBy.ID, update, 204);
        response = await Rules.getByID(approvedBy.ID, 200);

        expect(
          response.body.evaluation.actions[0].approver.ID,
          "Checking action creation",
        ).to.equal(carsonRobinsonID);
        // expect(response.body.evaluation.conditions.find(cond => cond.operator === "neq").value, "Checking condition creation").to.equal(carsonRobinsonID);

        // Invoke sns for delete user
        await api.invokeEventBusEvent(SNSDeleteUser, ctx);

        // Check that the default approval rule for that use is deleted
        response = await Rules.getByID(carsonRobinsonRuleID, 200);
        expect(response.body.isDeleted).to.be.true;

        // Check that the deleted user is no longer an approver for someone else
        response = await Rules.getByID(approvedBy.ID, 200);
        expect(response.body.evaluation.actions[0].approver.ID, "Checking action ID").to.be.null;
      });
    },
  );
});
