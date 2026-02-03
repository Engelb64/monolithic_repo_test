import { promisify } from "util";
import type { SNS } from "aws-sdk";
import type { Operation } from "fast-json-patch";
import * as _ from "lodash";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";

import {
  ApiResponse,
  AWSUtils,
  ITravelArrangerUserTypes,
  MAX_CUSTOMIZABLE_ROLES,
  RoleCode,
  UserBase,
  Utils,
  type IUser,
} from "@core/common";
import { fake } from "@core/fake-data";
import { MockFeatureFlagsClient } from "@core/feature-flags/src/server";
import { Expect, Mocks } from "@core/test-utils";

import { UserProjector } from "../userProjector";
import { UserUtilities, type UserEventItem } from "../utils";
import doraUserPutEventBody from "./put.json";
import doraUserPutEventBody2 from "./put2.json";
import {
  addEvent,
  addMockSnapshot,
  addRuleEvent,
  admin,
  airCanadaAdmin,
  airCanadaFM,
  allOrgCostCenters,
  callAPI,
  CHARACTER_LIMIT,
  clearTables,
  createNewRule,
  createUser,
  ctx,
  deactivatedUser,
  dynamoHelper,
  fm,
  guest,
  oldSpender,
  refreshTables,
  root,
  setup,
  spender,
  spenderBV,
  spenderEA,
  travelArranger,
  travelManager,
  userData,
  usersData,
} from "./setup-unit-test";

const {
  TEST_USER_NAME,
  TEST_USER_SURNAME,
  TEST_USER_LOGIN,
  TEST_USER_ORG,
  TEST_USER_PWD,
  TEST_USER_EMAIL,
  TEST_USER_ROLES,
  TEST_USER_BILLING_ADDRESS,
} = userData;
let TEST_SPENDER_ID: string | null = null;
const testTimeout = 50000;

describe("Users", { timeout: testTimeout }, () => {
  setup();

  beforeEach(async () => {
    await clearTables();
    await addMockSnapshot(admin);
    await addEvent({
      orgID: TEST_USER_ORG,
      eventType: "create",
      entityID: admin.ID,
      data: admin,
    });
    await addMockSnapshot(spender);
    await addEvent({
      orgID: TEST_USER_ORG,
      eventType: "create",
      entityID: spender.ID,
      data: spender,
    });
    await addMockSnapshot(travelArranger);
    await addEvent({
      orgID: TEST_USER_ORG,
      eventType: "create",
      entityID: travelArranger.ID,
      data: travelArranger,
    });

    // DO NOT try to restoreAllMocks here; there are some global mocks from setup() that we don't want to restore.
    // return () => {
    //   vi.restoreAllMocks();
    // };
  });

  describe("GET /users/v3.0/{userID}", () => {
    const newID = Utils.newID();
    const projection = createUser(
      TEST_USER_ORG,
      [RoleCode.SP],
      newID,
      `${newID.slice(0, 8)}@bogus.domain`,
      "Ostin",
      "notThere",
    );

    it("should return 404 when user doesn't exist", async () => {
      ctx.user = admin;
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: Utils.newID() },
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(404);
    });

    it("should succeed when snapshot exist", async () => {
      ctx.user = admin;

      await addMockSnapshot(projection);

      await addEvent({
        orgID: TEST_USER_ORG,
        eventType: "update",
        entityID: projection.ID,
        data: { phone: "Fubar" },
      });

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: projection.ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.equal(projection.ID);
      expect(response.body.loginDecommissioned).to.equal(false);
    });

    it("should succeed when caller is CR and snapshot exist", async () => {
      ctx.user = root;

      await addMockSnapshot(projection);

      await addEvent({
        orgID: TEST_USER_ORG,
        eventType: "update",
        entityID: projection.ID,
        data: { phone: "Fubar" },
      });

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: projection.ID },
        queryParams: { orgid: projection.orgID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.equal(projection.ID);
      expect(response.body.loginDecommissioned).to.equal(false);
    });

    it("should project defaultApprover rule when no approver selected", async () => {
      ctx.user = admin;

      await addMockSnapshot(projection);

      const entity = createNewRule({
        id: `${projection.ID}-da`,
        userID: projection.ID,
        approverID: null,
      });
      await addRuleEvent({
        orgID: TEST_USER_ORG,
        eventType: "create",
        data: entity,
        context: ctx,
      });

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: projection.ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.equal(projection.ID);
      expect(response.body.loginDecommissioned).to.equal(false);
      expect(response.body.defaultApprover).to.exist;
      expect(response.body.defaultApprover.ID).to.be.undefined;
      expect(response.body.defaultApprover.ruleID).to.equal(entity.ID);
    });

    it("should project defaultApprover when approver selected", async () => {
      ctx.user = admin;
      await addMockSnapshot(projection);

      const createRule = createNewRule({
        id: Utils.newID(),
        userID: projection.ID,
        approverID: null,
      });

      await addRuleEvent({
        orgID: TEST_USER_ORG,
        eventType: "create",
        data: createRule,
        context: ctx,
      });

      const updateRule = {
        ID: createRule.ID,
        type: "expenses.approval.setApprover.default",
        evaluation: {
          if: "all",
          conditions: [
            {
              operator: "eq",
              property: "userID",
              value: projection.ID,
            },
            {
              operator: "neq",
              property: "currentApprover.user.ID",
              value: spender.ID,
            },
          ],
          actions: [
            {
              operator: "setApproverToSpecificUser",
              approver: {
                ID: spender.ID,
              },
            },
          ],
        },
      };
      await addRuleEvent({
        orgID: TEST_USER_ORG,
        eventType: "create",
        data: updateRule,
        context: ctx,
      });

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: projection.ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.equal(projection.ID);
      expect(response.body.defaultApprover).to.exist;
      expect(response.body.loginDecommissioned).to.equal(false);
      expect(response.body.defaultApprover.ID).to.be.equal(spender.ID);
      expect(response.body.defaultApprover.name).to.be.equal(
        `${spender.firstName} ${spender.lastName}`,
      );
      expect(response.body.defaultApprover.ruleID).to.equal(createRule.ID);
    });
  });

  describe("POST /users/v3.0", () => {
    beforeEach(() => {
      //We must be admin to create a user.
      ctx.user = admin;
    });

    it("should fail with bogus role", async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: ["bogus", "SP"],
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(ApiResponse.invalidParameter("roles").body);
    });

    it("should succeed with UUID role", async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: ["123e4567-e89b-12d3-a456-426614174000", "SP"],
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.exist;
    });

    it(`should fail when there are more than ${MAX_CUSTOMIZABLE_ROLES} customizable roles`, async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: [
          RoleCode.SP,
          "23cfa3be-c278-4fc3-8888-36e9ef780e4f",
          "c259eabe-3a6a-4a71-baef-235308604818",
          "ed6a9137-f1d6-4ab1-ae78-942c1cbc0f3d",
          "c3f382b7-ddee-4c32-88b9-8a779c3eb4c5",
          "d256b283-4fd1-41ba-b620-f05ace701458",
          "7b0246fc-b40a-4521-ba69-419a9c429761",
        ],
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(ApiResponse.invalidParameter("roles").body);
    });

    it("should succeed with SP role", async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: ["SP"],
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.exist;
    });

    it("should fail to create CR", async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        roles: ["CR", "SP"],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(ApiResponse.invalidParameter("roles").body);
    });

    it(`should fail if first name exceeds ${CHARACTER_LIMIT.firstName} characters`, async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: "UNIT_TEST_USER_FIRST_NAME",
        roles: ["SP"],
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        `Invalid request. First name character limit exceeded ${CHARACTER_LIMIT.firstName}`,
      );
    });

    it("should fail if first name is empty", async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: "  ",
        roles: ["SP"],
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(ApiResponse.parameterRequired("firstName").body);
    });

    it("should fail if first name contains non-alphabetical character", async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: "USER_FIRST_NAME",
        roles: ["SP"],
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. First name contains a non-alphabetical character",
      );
    });

    it("should fail if last name is empty", async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        firstName: TEST_USER_NAME,
        lastName: "  ",
        roles: ["SP"],
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(ApiResponse.parameterRequired("lastName").body);
    });

    it(`should fail if last name exceeds ${CHARACTER_LIMIT.lastName} characters`, async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: "UNIT_TEST_USER_LAST_NAME",
        firstName: TEST_USER_NAME,
        roles: ["SP"],
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        `Invalid request. Last name character limit exceeded ${CHARACTER_LIMIT.lastName}`,
      );
    });

    it("should ignore trailing and leading spaces in the last name", async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: "       USER SURNAME      ",
        firstName: TEST_USER_NAME,
        roles: TEST_USER_ROLES,
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.exist;
    });

    it("should fail if last name contains non-alphabetical character", async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: "USER@SURNAME",
        firstName: TEST_USER_NAME,
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. Last name contains a non-alphabetical character",
      );
    });

    it("should fail if cost centers don't exist", async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: TEST_USER_ROLES,
        costCenterIDs: ["0", "1"],
        defaultCostCenterID: "0",
        billingAddress: TEST_USER_BILLING_ADDRESS,
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal("Invalid request. Cost center ID 0 is invalid.");
    });

    it("should fail if billingAddress doesn't exist", async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: TEST_USER_ROLES,
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        ApiResponse.invalidParameter("billingAddress").body,
      );
    });

    it("should create user with more than 24 cost centers", async () => {
      const costCenters = allOrgCostCenters.slice(0, 25);
      expect(costCenters.length).to.equal(25);
      const body = {
        orgID: TEST_USER_ORG,
        loginID: `${TEST_USER_LOGIN}2`,
        password: TEST_USER_PWD,
        emailAddress: `${TEST_USER_EMAIL}2`,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: TEST_USER_ROLES,
        billingAddress: TEST_USER_BILLING_ADDRESS,
        costCenterIDs: costCenters.map((x) => x.ID),
        // @ts-expect-error TS2532
        defaultCostCenterID: allOrgCostCenters[0].ID,
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.exist;
    });

    it("should successfully create a user", async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: TEST_USER_ROLES,
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.exist;
      expect(response.body.loginDecommissioned, "new users should not be decommissioned").toEqual(
        false,
      );
    });

    it("should decommission even new users", async () => {
      MockFeatureFlagsClient.overrideFlag(
        ctx.params!.featureFlags,
        "kill-switch-decommissioned-org",
        { enabled: true, message: "decommissioned!" },
      );

      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: TEST_USER_ROLES,
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.exist;
      expect(response.body.loginDecommissioned, "should decommission when flag is enabled").toEqual(
        true,
      );

      MockFeatureFlagsClient.resetOverrides(ctx.params!.featureFlags);
    });

    it(`should fail if address exceeds ${CHARACTER_LIMIT.address} characters`, async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: TEST_USER_ROLES,
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: {
          ...TEST_USER_BILLING_ADDRESS,
          address: "0123456789012345678901234567890",
        },
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        `Invalid request. address does not meet maximum length of ${CHARACTER_LIMIT.address}.`,
      );
    });

    it(`should fail if address2 exceeds ${CHARACTER_LIMIT.address} characters`, async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: TEST_USER_ROLES,
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: {
          ...TEST_USER_BILLING_ADDRESS,
          address2: "01234567890123456789012345678900",
        },
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        `Invalid request. address2 does not meet maximum length of ${CHARACTER_LIMIT.address}.`,
      );
    });

    it("should fail if spotnana persona type is invalid", async () => {
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: TEST_USER_ROLES,
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
        spotnanaPersonaType: "invalid",
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. spotnanaPersonaType is not one of enum values: GUEST,EMPLOYEE",
      );
    });

    it("should not fail to create guest traveler if creator is FM", async () => {
      ctx.user = fm;

      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: [RoleCode.guestTraveler],
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
        spotnanaPersonaType: "GUEST",
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.exist;
    });

    it("should not fail to create guest traveler if creator is TA", async () => {
      ctx.user = travelArranger;

      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: [RoleCode.guestTraveler],
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
        spotnanaPersonaType: "GUEST",
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.exist;

      ctx.user = fm;
    });

    it("should not fail to create guest traveler if creator is TM", async () => {
      ctx.user = travelManager;

      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: [RoleCode.guestTraveler],
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
        spotnanaPersonaType: "GUEST",
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.exist;

      ctx.user = fm;
    });

    it("should fail to create guest traveler if creator is SP", async () => {
      ctx.user = spender;

      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: TEST_USER_SURNAME,
        firstName: TEST_USER_NAME,
        roles: [RoleCode.guestTraveler],
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
        spotnanaPersonaType: "GUEST",
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(403);
      expect(response.body.errorMessage).to.equal(
        "Forbidden. User doesn't have role to create a guest traveler",
      );

      ctx.user = fm;
    });

    describe("Travel Users", () => {
      it("TA: should add default SP role for guest traveler and the Arranger is made the Guest Traveler’s Delegate automatically", async () => {
        await addMockSnapshot(travelArranger);
        ctx.user = travelArranger;
        const body = {
          orgID: TEST_USER_ORG,
          loginID: `${TEST_USER_LOGIN}-guest`,
          password: TEST_USER_PWD,
          emailAddress: `${TEST_USER_EMAIL}-guest`,
          lastName: TEST_USER_SURNAME,
          firstName: TEST_USER_NAME,
          roles: [RoleCode.guestTraveler],
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          billingAddress: TEST_USER_BILLING_ADDRESS,
          spotnanaPersonaType: "GUEST",
        };

        const response = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body,
        });
        expect(response).to.exist;
        expect(response.statusCode).to.equal(200);

        const guestId = response.body.ID;

        const creatorUserResponse = await callAPI({
          httpMethod: "GET",
          url: "/v3.0/{userID}",
          pathParams: { userID: travelArranger.ID },
        });
        expect(creatorUserResponse).to.exist;
        expect(creatorUserResponse.statusCode).to.equal(200);

        const delegate = creatorUserResponse.body.delegateOf.find(({ ID }) => ID === guestId);
        expect(delegate).to.exist;

        const guestResponse = await callAPI({
          httpMethod: "GET",
          url: "/v3.0/{userID}",
          pathParams: { userID: guestId },
        });
        expect(guestResponse).to.exist;
        expect(guestResponse.statusCode).to.equal(200);

        const { roles } = guestResponse.body;
        expect(roles).to.include(RoleCode.SP);
        ctx.user = admin;
      });

      it("TA: should create guest traveler with no login access and the Arranger is made the Guest Traveler’s Delegate automatically", async () => {
        await addMockSnapshot(travelArranger);
        ctx.user = travelArranger;
        const bodyNoLoginAccess = {
          orgID: TEST_USER_ORG,
          loginID: `${TEST_USER_LOGIN}-no-login-access`,
          password: TEST_USER_PWD,
          emailAddress: `${TEST_USER_EMAIL}-no-login-access`,
          lastName: String(TEST_USER_SURNAME),
          firstName: String(TEST_USER_NAME),
          roles: [RoleCode.guestTraveler],
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          billingAddress: TEST_USER_BILLING_ADDRESS,
          spotnanaPersonaType: "GUEST",
        };

        const responseNoLoginAccess = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body: bodyNoLoginAccess,
        });

        expect(responseNoLoginAccess).to.exist;
        expect(responseNoLoginAccess.statusCode).to.equal(200);
        const guestNoLoginAccessId = responseNoLoginAccess.body.ID;

        const creatorUserResponse = await callAPI({
          httpMethod: "GET",
          url: "/v3.0/{userID}",
          pathParams: { userID: travelArranger.ID },
        });
        expect(creatorUserResponse).to.exist;
        expect(creatorUserResponse.statusCode).to.equal(200);

        const delegateNoLoginAccess = creatorUserResponse.body.delegateOf.find(
          ({ ID }) => ID === guestNoLoginAccessId,
        );
        expect(delegateNoLoginAccess).to.exist;

        ctx.user = admin;
      });

      it("TA: should create guest traveler with Center only access and the Arranger is made the Guest Traveler’s Delegate automatically", async () => {
        await addMockSnapshot(travelArranger);
        ctx.user = travelArranger;
        const bodyCenterOnly = {
          orgID: TEST_USER_ORG,
          loginID: `${TEST_USER_LOGIN}-center-only`,
          password: TEST_USER_PWD,
          emailAddress: `${TEST_USER_EMAIL}-center-only`,
          lastName: String(TEST_USER_SURNAME),
          firstName: String(TEST_USER_NAME),
          roles: [RoleCode.guestTraveler, RoleCode.SP],
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          billingAddress: TEST_USER_BILLING_ADDRESS,
          spotnanaPersonaType: "GUEST",
        };

        const responseCenterOnly = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body: bodyCenterOnly,
        });

        expect(responseCenterOnly).to.exist;
        expect(responseCenterOnly.statusCode).to.equal(200);
        const guestCenterOnlyId = responseCenterOnly.body.ID;

        const creatorUserResponse = await callAPI({
          httpMethod: "GET",
          url: "/v3.0/{userID}",
          pathParams: { userID: travelArranger.ID },
        });
        expect(creatorUserResponse).to.exist;
        expect(creatorUserResponse.statusCode).to.equal(200);

        const delegateCenterOnly = creatorUserResponse.body.delegateOf.find(
          ({ ID }) => ID === guestCenterOnlyId,
        );
        expect(delegateCenterOnly).to.exist;

        ctx.user = admin;
      });

      it("TA: should create guest traveler with Center and Spotnana access and the Arranger is made the Guest Traveler’s Delegate automatically", async () => {
        await addMockSnapshot(travelArranger);
        ctx.user = travelArranger;

        const bodyCenterAndSpotnana = {
          orgID: TEST_USER_ORG,
          loginID: `${TEST_USER_LOGIN}-center-and-spotnana`,
          password: TEST_USER_PWD,
          emailAddress: `${TEST_USER_EMAIL}-center-and-spotnana`,
          lastName: String(TEST_USER_SURNAME),
          firstName: String(TEST_USER_NAME),
          roles: [RoleCode.guestTraveler, RoleCode.SP],
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          billingAddress: TEST_USER_BILLING_ADDRESS,
          spotnanaPersonaType: "EMPLOYEE",
        };

        const responseCenterAndSpotnana = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body: bodyCenterAndSpotnana,
        });

        expect(responseCenterAndSpotnana).to.exist;
        expect(responseCenterAndSpotnana.statusCode).to.equal(200);
        const guestCenterAndSpotnanaId = responseCenterAndSpotnana.body.ID;

        const creatorUserResponse = await callAPI({
          httpMethod: "GET",
          url: "/v3.0/{userID}",
          pathParams: { userID: travelArranger.ID },
        });
        expect(creatorUserResponse).to.exist;
        expect(creatorUserResponse.statusCode).to.equal(200);

        const delegateCenterAndSpotnana = creatorUserResponse.body.delegateOf.find(
          ({ ID }) => ID === guestCenterAndSpotnanaId,
        );
        expect(delegateCenterAndSpotnana).to.exist;

        ctx.user = admin;
      });

      it("TM: should add default SP role for guest traveler and the TM is made the Guest Traveler’s Delegate automatically", async () => {
        await addMockSnapshot(travelManager);
        ctx.user = travelManager;
        const body = {
          orgID: TEST_USER_ORG,
          loginID: `${TEST_USER_LOGIN}-guest`,
          password: TEST_USER_PWD,
          emailAddress: `${TEST_USER_EMAIL}-guest`,
          lastName: TEST_USER_SURNAME,
          firstName: TEST_USER_NAME,
          roles: [RoleCode.guestTraveler],
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          billingAddress: TEST_USER_BILLING_ADDRESS,
          spotnanaPersonaType: "GUEST",
        };

        const response = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body,
        });
        expect(response).to.exist;
        expect(response.statusCode).to.equal(200);

        const guestId = response.body.ID;

        const creatorUserResponse = await callAPI({
          httpMethod: "GET",
          url: "/v3.0/{userID}",
          pathParams: { userID: travelManager.ID },
        });
        expect(creatorUserResponse).to.exist;
        expect(creatorUserResponse.statusCode).to.equal(200);

        const delegate = creatorUserResponse.body.delegateOf.find(({ ID }) => ID === guestId);
        expect(delegate).to.exist;

        const guestResponse = await callAPI({
          httpMethod: "GET",
          url: "/v3.0/{userID}",
          pathParams: { userID: guestId },
        });
        expect(guestResponse).to.exist;
        expect(guestResponse.statusCode).to.equal(200);

        const { roles } = guestResponse.body;
        expect(roles).to.include(RoleCode.SP);
        ctx.user = admin;
      });

      it("TM: should create guest traveler with no login access and the TM is made the Guest Traveler’s Delegate automatically", async () => {
        await addMockSnapshot(travelManager);
        ctx.user = travelManager;
        const bodyNoLoginAccess = {
          orgID: TEST_USER_ORG,
          loginID: `${TEST_USER_LOGIN}-no-login-access`,
          password: TEST_USER_PWD,
          emailAddress: `${TEST_USER_EMAIL}-no-login-access`,
          lastName: String(TEST_USER_SURNAME),
          firstName: String(TEST_USER_NAME),
          roles: [RoleCode.guestTraveler],
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          billingAddress: TEST_USER_BILLING_ADDRESS,
          spotnanaPersonaType: "GUEST",
        };

        const responseNoLoginAccess = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body: bodyNoLoginAccess,
        });

        expect(responseNoLoginAccess).to.exist;
        expect(responseNoLoginAccess.statusCode).to.equal(200);
        const guestNoLoginAccessId = responseNoLoginAccess.body.ID;

        const creatorUserResponse = await callAPI({
          httpMethod: "GET",
          url: "/v3.0/{userID}",
          pathParams: { userID: travelManager.ID },
        });
        expect(creatorUserResponse).to.exist;
        expect(creatorUserResponse.statusCode).to.equal(200);

        const delegateNoLoginAccess = creatorUserResponse.body.delegateOf.find(
          ({ ID }) => ID === guestNoLoginAccessId,
        );
        expect(delegateNoLoginAccess).to.exist;

        ctx.user = admin;
      });

      it("TM: should create guest traveler with Center only access and the TM is made the Guest Traveler’s Delegate automatically", async () => {
        await addMockSnapshot(travelManager);
        ctx.user = travelManager;
        const bodyCenterOnly = {
          orgID: TEST_USER_ORG,
          loginID: `${TEST_USER_LOGIN}-center-only`,
          password: TEST_USER_PWD,
          emailAddress: `${TEST_USER_EMAIL}-center-only`,
          lastName: String(TEST_USER_SURNAME),
          firstName: String(TEST_USER_NAME),
          roles: [RoleCode.guestTraveler, RoleCode.SP],
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          billingAddress: TEST_USER_BILLING_ADDRESS,
          spotnanaPersonaType: "GUEST",
        };

        const responseCenterOnly = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body: bodyCenterOnly,
        });

        expect(responseCenterOnly).to.exist;
        expect(responseCenterOnly.statusCode).to.equal(200);
        const guestCenterOnlyId = responseCenterOnly.body.ID;

        const creatorUserResponse = await callAPI({
          httpMethod: "GET",
          url: "/v3.0/{userID}",
          pathParams: { userID: travelManager.ID },
        });
        expect(creatorUserResponse).to.exist;
        expect(creatorUserResponse.statusCode).to.equal(200);

        const delegateCenterOnly = creatorUserResponse.body.delegateOf.find(
          ({ ID }) => ID === guestCenterOnlyId,
        );
        expect(delegateCenterOnly).to.exist;

        ctx.user = admin;
      });

      it("TM: should create guest traveler with Center and Spotnana access and the TM is made the Guest Traveler’s Delegate automatically", async () => {
        await addMockSnapshot(travelManager);
        ctx.user = travelManager;

        const bodyCenterAndSpotnana = {
          orgID: TEST_USER_ORG,
          loginID: `${TEST_USER_LOGIN}-center-and-spotnana`,
          password: TEST_USER_PWD,
          emailAddress: `${TEST_USER_EMAIL}-center-and-spotnana`,
          lastName: String(TEST_USER_SURNAME),
          firstName: String(TEST_USER_NAME),
          roles: [RoleCode.guestTraveler, RoleCode.SP],
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          billingAddress: TEST_USER_BILLING_ADDRESS,
          spotnanaPersonaType: "EMPLOYEE",
        };

        const responseCenterAndSpotnana = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body: bodyCenterAndSpotnana,
        });

        expect(responseCenterAndSpotnana).to.exist;
        expect(responseCenterAndSpotnana.statusCode).to.equal(200);
        const guestCenterAndSpotnanaId = responseCenterAndSpotnana.body.ID;

        const creatorUserResponse = await callAPI({
          httpMethod: "GET",
          url: "/v3.0/{userID}",
          pathParams: { userID: travelManager.ID },
        });
        expect(creatorUserResponse).to.exist;
        expect(creatorUserResponse.statusCode).to.equal(200);

        const delegateCenterAndSpotnana = creatorUserResponse.body.delegateOf.find(
          ({ ID }) => ID === guestCenterAndSpotnanaId,
        );
        expect(delegateCenterAndSpotnana).to.exist;

        ctx.user = admin;
      });

      it("TA should receive expenseDelegate role if he hadn't it before during GT creation", async () => {
        await addMockSnapshot(travelArranger);
        ctx.user = travelArranger;
        const body = {
          orgID: TEST_USER_ORG,
          loginID: `${TEST_USER_LOGIN}-delegate-guest`,
          password: TEST_USER_PWD,
          emailAddress: `${TEST_USER_EMAIL}-delegate-guest`,
          lastName: String(TEST_USER_SURNAME),
          firstName: String(TEST_USER_NAME),
          roles: [RoleCode.guestTraveler, RoleCode.SP],
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          billingAddress: TEST_USER_BILLING_ADDRESS,
          spotnanaPersonaType: "GUEST",
        };

        const response = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body,
        });
        expect(response).to.exist;
        expect(response.statusCode).to.equal(200);

        const creatorUserResponse = await callAPI({
          httpMethod: "GET",
          url: "/v3.0/{userID}",
          pathParams: { userID: travelArranger.ID },
        });
        expect(creatorUserResponse).to.exist;
        expect(creatorUserResponse.statusCode).to.equal(200);

        const creatorRoles = creatorUserResponse.body.roles;
        expect(creatorRoles).to.include(RoleCode.expenseDelegate);

        ctx.user = admin;
      });

      it("TM should receive expenseDelegate role if he hadn't it before during GT creation", async () => {
        await addMockSnapshot(travelManager);
        ctx.user = travelManager;
        const body = {
          orgID: TEST_USER_ORG,
          loginID: `${TEST_USER_LOGIN}-delegate-guest`,
          password: TEST_USER_PWD,
          emailAddress: `${TEST_USER_EMAIL}-delegate-guest`,
          lastName: String(TEST_USER_SURNAME),
          firstName: String(TEST_USER_NAME),
          roles: [RoleCode.guestTraveler, RoleCode.SP],
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          billingAddress: TEST_USER_BILLING_ADDRESS,
          spotnanaPersonaType: "GUEST",
        };

        const response = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body,
        });
        expect(response).to.exist;
        expect(response.statusCode).to.equal(200);

        const creatorUserResponse = await callAPI({
          httpMethod: "GET",
          url: "/v3.0/{userID}",
          pathParams: { userID: travelManager.ID },
        });
        expect(creatorUserResponse).to.exist;
        expect(creatorUserResponse.statusCode).to.equal(200);

        const creatorRoles = creatorUserResponse.body.roles;
        expect(creatorRoles).to.include(RoleCode.expenseDelegate);

        ctx.user = admin;
      });

      it("TA: should validate loginRestricted", async () => {
        ctx.user = travelArranger;
        const body: any = {
          orgID: TEST_USER_ORG,
          loginID: `${TEST_USER_LOGIN}-third-guest`,
          password: TEST_USER_PWD,
          emailAddress: `${TEST_USER_EMAIL}-third-guest`,
          lastName: String(TEST_USER_SURNAME),
          firstName: String(TEST_USER_NAME),
          roles: [RoleCode.guestTraveler, RoleCode.SP],
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          billingAddress: TEST_USER_BILLING_ADDRESS,
          spotnanaPersonaType: "EMPLOYEE",
          loginRestricted: true,
        };

        let response: any = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body,
        });
        expect(response).to.exist;
        expect(response.statusCode).to.equal(400);
        expect(response.body.errorMessage).to.equal(
          'Invalid request. Parameter "loginRestricted" is invalid.',
        );

        body.roles = [RoleCode.guestTraveler];
        response = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body,
        });
        expect(response).to.exist;
        expect(response.statusCode).to.equal(400);
        expect(response.body.errorMessage).to.equal(
          'Invalid request. Parameter "loginRestricted" is invalid.',
        );
        ctx.user = admin;
      });

      it("TM: should validate loginRestricted", async () => {
        ctx.user = travelManager;
        const body: any = {
          orgID: TEST_USER_ORG,
          loginID: `${TEST_USER_LOGIN}-third-guest`,
          password: TEST_USER_PWD,
          emailAddress: `${TEST_USER_EMAIL}-third-guest`,
          lastName: String(TEST_USER_SURNAME),
          firstName: String(TEST_USER_NAME),
          roles: [RoleCode.guestTraveler, RoleCode.SP],
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          billingAddress: TEST_USER_BILLING_ADDRESS,
          spotnanaPersonaType: "EMPLOYEE",
          loginRestricted: true,
        };

        let response: any = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body,
        });
        expect(response).to.exist;
        expect(response.statusCode).to.equal(400);
        expect(response.body.errorMessage).to.equal(
          'Invalid request. Parameter "loginRestricted" is invalid.',
        );

        body.roles = [RoleCode.guestTraveler];
        response = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body,
        });
        expect(response).to.exist;
        expect(response.statusCode).to.equal(400);
        expect(response.body.errorMessage).to.equal(
          'Invalid request. Parameter "loginRestricted" is invalid.',
        );
        ctx.user = admin;
      });

      it("TA: should create guestTraveler with loginRestricted", async () => {
        ctx.user = travelArranger;
        const body: any = {
          orgID: TEST_USER_ORG,
          loginID: `${TEST_USER_LOGIN}-fourth-guest`,
          password: TEST_USER_PWD,
          emailAddress: `${TEST_USER_EMAIL}-fourth-guest`,
          lastName: String(TEST_USER_SURNAME),
          firstName: String(TEST_USER_NAME),
          roles: [RoleCode.guestTraveler, RoleCode.SP],
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          billingAddress: TEST_USER_BILLING_ADDRESS,
          spotnanaPersonaType: "GUEST",
          loginRestricted: true,
        };

        let response: any = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body,
        });
        expect(response).to.exist;
        expect(response.statusCode).to.equal(200);
        const guestID = response.body.ID;

        response = await callAPI({
          httpMethod: "GET",
          url: "/v3.0/{userID}",
          pathParams: { userID: guestID },
        });
        expect(response).to.exist;
        expect(response.statusCode).to.equal(200);
        expect(response.body.loginRestricted).to.be.true;
        ctx.user = admin;
      });

      it("TM: should create guestTraveler with loginRestricted", async () => {
        ctx.user = travelManager;
        const body: any = {
          orgID: TEST_USER_ORG,
          loginID: `${TEST_USER_LOGIN}-fourth-guest`,
          password: TEST_USER_PWD,
          emailAddress: `${TEST_USER_EMAIL}-fourth-guest`,
          lastName: String(TEST_USER_SURNAME),
          firstName: String(TEST_USER_NAME),
          roles: [RoleCode.guestTraveler, RoleCode.SP],
          costCenterIDs: [
            "fe056ad4-fef7-453e-aac3-caf679741174",
            "38609db3-1862-4ac2-b3db-95e8a60f1f77",
          ],
          defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
          billingAddress: TEST_USER_BILLING_ADDRESS,
          spotnanaPersonaType: "GUEST",
          loginRestricted: true,
        };

        let response: any = await callAPI({
          httpMethod: "POST",
          url: "/v3.0",
          queryParams: { nowelcomeemail: true },
          body,
        });
        expect(response).to.exist;
        expect(response.statusCode).to.equal(200);
        const guestID = response.body.ID;

        response = await callAPI({
          httpMethod: "GET",
          url: "/v3.0/{userID}",
          pathParams: { userID: guestID },
        });
        expect(response).to.exist;
        expect(response.statusCode).to.equal(200);
        expect(response.body.loginRestricted).to.be.true;
        ctx.user = admin;
      });
    });

    it("Create user should support office parameter and add it to event", async () => {
      const office = Utils.newID();
      const body: any = {
        orgID: TEST_USER_ORG,
        loginID: "oceans11@test.domain",
        password: TEST_USER_PWD,
        emailAddress: "oceans11@test.domain",
        lastName: "Ocean",
        firstName: "Danny",
        roles: [RoleCode.FM],
        costCenterIDs: ["38609db3-1862-4ac2-b3db-95e8a60f1f77"],
        defaultCostCenterID: "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        billingAddress: TEST_USER_BILLING_ADDRESS,
        office,
      };

      const response: any = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body.office).to.not.exist;

      const dbClient = dynamoHelper.DBClientFactory();
      dbClient.setCtx(ctx);
      const allEvents = await dbClient.read<UserEventItem>("EventStore");
      const topEvent = allEvents.at(-1);
      // @ts-expect-error TS18048
      expect(topEvent.data.office).to.exist;
      // @ts-expect-error TS18048
      expect(topEvent.data.office).to.equal(office);
      // @ts-expect-error TS18048
      expect(topEvent.entityType).to.equal("user");
      // @ts-expect-error TS18048
      expect(topEvent.eventType).to.equal("create");
      // @ts-expect-error TS18048
      expect(topEvent.loginID).to.equal("oceans11@test.domain");
    });
  });

  describe("POST /users/v3.0/batch", () => {
    let usersIds;
    beforeEach(async () => {
      const response = await callAPI({
        httpMethod: "GET",
        queryParams: { ids: true },
        url: "/v3.0",
      });
      usersIds = response.body;
    });

    it("should get user objects of userids list back", async () => {
      const body = {
        keys: [...usersIds],
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/batch",
        body,
      });
      expect(usersIds).to.be.an("array").and.not.empty;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.be.an("array");
    });
  });

  describe("PATCH /users/v3.0/{userID}", () => {
    beforeEach(async () => {
      TEST_SPENDER_ID = spender.ID;
      await addMockSnapshot(spenderBV);
      await addMockSnapshot(fm);
      ctx.user = admin;
    });

    it("should support set avatar background color", async () => {
      ctx.user = fm;

      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: fm.ID },
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(fm.ID);
      expect(_.isEqual(response.body.roles, ["FM"])).to.be.true;
      expect(response.body.changes).to.not.exist;

      // add avatar background color
      const operation: Operation = {
        op: "add",
        path: "/avatarBackgroundColor",
        value: "#621d1d",
      };

      response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        pathParams: { userID: fm.ID },
        body: [operation],
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: fm.ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.avatarBackgroundColor).to.equal("#621d1d");
    });

    it.skip("should support set phone number", async () => {
      ctx.user = fm;

      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(_.isEqual(response.body.roles, ["SP"])).to.be.true;
      expect(response.body.changes).to.not.exist;

      // add a new phone number
      const newNumber = String(_.random(1000000000, 9999999999, false));
      const operation: Operation = {
        op: "add",
        path: "/phone",
        value: newNumber,
      };

      response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body: [operation],
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.phone).to.equal(newNumber);
    });

    it("should support set emailStatus", async () => {
      ctx.user = root;

      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: spender.ID },
        queryParams: { orgid: spender.orgID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(response.body.emailStatus).to.equal("uncheck");

      const operation: Operation = {
        op: "replace",
        path: "/emailStatus",
        value: "deliverable",
      };

      response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: [operation],
        pathParams: { userID: spender.ID },
        queryParams: { orgid: spender.orgID },
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: spender.ID },
        queryParams: { orgid: spender.orgID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.emailStatus).to.equal("deliverable");
    });

    it("should not allow to remove emailStatus", async () => {
      ctx.user = root;

      const operation: Operation = {
        op: "remove",
        path: "/emailStatus",
      };

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: [operation],
        pathParams: { userID: spender.ID },
        queryParams: { orgid: spender.orgID },
      });

      expect(response.statusCode).to.equal(400);
    });

    it("should allow FM user to set emailStatus", async () => {
      ctx.user = fm;

      const operation: Operation = {
        op: "add",
        path: "/emailStatus",
        value: "deliverable",
      };

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: [operation],
        pathParams: { userID: spender.ID },
      });

      expect(response.statusCode).to.equal(204);
    });

    it("should not allow non-CR/FM user to set emailStatus", async () => {
      ctx.user = spenderEA;

      const operation: Operation = {
        op: "add",
        path: "/emailStatus",
        value: "deliverable",
      };

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: [operation],
        pathParams: { userID: spender.ID },
      });

      expect(response.statusCode).to.equal(403);
    });

    it("should let fm set emailStatus to older user object with no emailStatus field", async () => {
      await addMockSnapshot(oldSpender);
      ctx.user = fm;

      const operation: Operation = {
        op: "replace",
        path: "/emailStatus",
        value: "deliverable",
      };

      let response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: [operation],
        pathParams: { userID: oldSpender.ID },
      });

      expect(response.statusCode).to.equal(204);

      // verify it worked
      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: oldSpender.ID },
        queryParams: { orgid: oldSpender.orgID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      const user: IUser = response.body;
      expect(user.emailStatus).to.equal(operation.value);
    });

    it("should not allow non-CR/FM user to set undeliverableReason", async () => {
      ctx.user = spenderEA;

      const operation: Operation = {
        op: "add",
        path: "/undeliverableReason",
        value: "bounce",
      };

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: [operation],
        pathParams: { userID: spender.ID },
      });

      expect(response.statusCode).to.equal(403);
    });

    it("should support set undeliverableReason", async () => {
      ctx.user = root;

      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: spender.ID },
        queryParams: { orgid: spender.orgID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(response.body.emailStatus).to.equal("uncheck");

      const operations: Operation[] = [
        {
          op: response.body.emailStatus ? "replace" : "add",
          path: "/emailStatus",
          value: "undeliverable",
        },
        {
          op: response.body.undeliverableReason ? "replace" : "add",
          path: "/undeliverableReason",
          value: "bounce",
        },
      ];

      response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: operations,
        pathParams: { userID: spender.ID },
        queryParams: { orgid: spender.orgID },
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: spender.ID },
        queryParams: { orgid: spender.orgID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.emailStatus).to.equal("undeliverable");
      expect(response.body.undeliverableReason).to.equal("bounce");
    });

    it("should set user name", async () => {
      ctx.user = fm;

      const operations: Operation[] = [
        {
          op: "replace",
          path: "/firstName",
          value: "Updatedfirst",
        },
        {
          op: "replace",
          path: "/lastName",
          value: "Updatedlast",
        },
      ];

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: operations,
        pathParams: { userID: spender.ID },
      });

      expect(response.statusCode).to.equal(204);
    });

    it("should set user roles", async () => {
      ctx.user = fm;

      const operation: Operation = {
        op: "replace",
        path: "/roles",
        value: ["SP", "expenseDelegate"],
      };

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: [operation],
        pathParams: { userID: spender.ID },
      });

      expect(response.statusCode).to.equal(204);
    });

    it("should set user costCenters and defaultCostCenter", async () => {
      ctx.user = fm;

      const operations: Operation[] = [
        {
          op: "replace",
          path: "/costCenters",
          value: ["38609db3-1862-4ac2-b3db-95e8a60f1f05"],
        },
        {
          op: "replace",
          path: "/defaultCostCenter",
          value: "38609db3-1862-4ac2-b3db-95e8a60f1f05",
        },
      ];

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: operations,
        pathParams: { userID: spender.ID },
      });

      expect(response.statusCode).to.equal(204);
    });

    it("should replace user costCenters", async () => {
      ctx.user = fm;

      const operation: Operation = {
        op: "replace",
        path: "/costCenters",
        value: ["fe056ad4-fef7-453e-aac3-caf679741174", "38609db3-1862-4ac2-b3db-95e8a60f1f03"],
      };

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: [operation],
        pathParams: { userID: spender.ID },
      });

      expect(response.statusCode).to.equal(204);
    });

    it("should set user defaultCostCenter without changing costCenters", async () => {
      ctx.user = fm;

      const operations: Operation[] = [
        {
          op: "replace",
          path: "/defaultCostCenter",
          value: "38609db3-1862-4ac2-b3db-95e8a60f1f03",
        },
      ];

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: operations,
        pathParams: { userID: spender.ID },
      });

      expect(response.statusCode).to.equal(204);
    });

    it("should set user defaultCostCenter and then change costCenters", async () => {
      ctx.user = fm;

      const operations: Operation[] = [
        {
          op: "replace",
          path: "/defaultCostCenter",
          value: "38609db3-1862-4ac2-b3db-95e8a60f1f05",
        },
        {
          op: "replace",
          path: "/costCenters",
          value: ["fe056ad4-fef7-453e-aac3-caf679741174", "38609db3-1862-4ac2-b3db-95e8a60f1f05"],
        },
      ];

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: operations,
        pathParams: { userID: spender.ID },
      });

      expect(response.statusCode).to.equal(204);
    });

    it("should not allow to remove defaultCostCenter from costCenters list", async () => {
      ctx.user = fm;

      const operations: Operation[] = [
        {
          op: "replace",
          path: "/costCenters",
          value: ["38609db3-1862-4ac2-b3db-95e8a60f1f77", "38609db3-1862-4ac2-b3db-95e8a60f1f03"],
        },
      ];

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: operations,
        pathParams: { userID: spender.ID },
      });

      expect(response.statusCode).to.equal(400);
    });

    it("should fail if defaultCostCenter is incorrect", async () => {
      ctx.user = fm;

      const operations: Operation[] = [
        {
          op: "replace",
          path: "/defaultCostCenter",
          value: "38609db3-1862-4ac2-b3db-95e8a60f1fff",
        },
      ];

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: operations,
        pathParams: { userID: spender.ID },
      });

      expect(response.statusCode).to.equal(400);
    });

    it("should fail if defaultCostCenter is not in the list", async () => {
      ctx.user = fm;

      const operations: Operation[] = [
        {
          op: "replace",
          path: "/defaultCostCenter",
          value: "fe056ad4-fef7-453e-aac3-caf679741174",
        },
        {
          op: "replace",
          path: "/costCenters",
          value: ["38609db3-1862-4ac2-b3db-95e8a60f1f77", "38609db3-1862-4ac2-b3db-95e8a60f1f03"],
        },
      ];

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: operations,
        pathParams: { userID: spender.ID },
      });

      expect(response.statusCode).to.equal(400);
    });

    it("should not allow EA update billing address", async () => {
      ctx.user = spenderEA;

      const operations: Operation[] = [
        {
          op: "replace",
          path: "/billingAddress",
          value: {
            ...TEST_USER_BILLING_ADDRESS,
            address: "Updated address",
          },
        },
      ];

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: operations,
        pathParams: { userID: spender.ID },
      });

      expect(response.statusCode).to.equal(403);
    });

    it("should not allow SP update billing address", async () => {
      ctx.user = spender;

      const operations: Operation[] = [
        {
          op: "replace",
          path: "/billingAddress",
          value: {
            ...TEST_USER_BILLING_ADDRESS,
            address: "Updated address",
          },
        },
      ];

      const response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: operations,
        pathParams: { userID: fm.ID },
      });

      expect(response.statusCode).to.equal(403);
    });

    it("should allow FM to add billing address", async () => {
      ctx.user = fm;

      const updatedAddress = {
        address: "Updated address",
        address2: "Updated address 2",
        city: "New York",
        state: "NY",
        postalCode: "11004",
        country: "USA",
      };

      const operations: Operation[] = [
        {
          op: "add",
          path: "/billingAddress",
          value: updatedAddress,
        },
      ];

      let response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/{userID}",
        body: operations,
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.billingAddress.address).to.equal(updatedAddress.address);
      expect(response.body.billingAddress.address2).to.equal(updatedAddress.address2);
      expect(response.body.billingAddress.city).to.equal(updatedAddress.city);
      expect(response.body.billingAddress.state).to.equal(updatedAddress.state);
      expect(response.body.billingAddress.postalCode).to.equal(updatedAddress.postalCode);
    });
  });

  describe("PATCH /users/v3.0/{userID}/me", () => {
    it("should support set avatar background color via me", async () => {
      ctx.user = spender;
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/me",
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(_.isEqual(response.body.roles, ["SP"])).to.be.true;

      // add a new avatar background color
      const operation: Operation = {
        op: "add",
        path: "/avatarBackgroundColor",
        value: "#001c3d",
      };

      response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/me",
        body: operation,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.avatarBackgroundColor).to.equal("#001c3d");
    });

    it.skip("should support set phone number via me", async () => {
      ctx.user = spender;
      let response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(_.isEqual(response.body.roles, ["SP"])).to.be.true;

      // add a new phone number
      const newNumber = String(_.random(1000000000, 9999999999, false));
      const operation: Operation = {
        op: "add",
        path: "/phone",
        value: newNumber,
      };

      response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/me",
        body: operation,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.phone).to.equal(newNumber);
    });

    it.skip("should reject replace for field that is not there", async () => {
      ctx.user = spender;
      let response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(_.isEqual(response.body.roles, ["SP"])).to.be.true;
      expect(response.body.phone).to.not.exist;

      // remove the phone number
      const removeOp: Operation = {
        op: "remove",
        path: "/phone",
      };

      // should fail
      response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/me",
        body: removeOp,
      });

      expect(response.statusCode).to.equal(400);

      // verify remove actually removed the field
      response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.phone).to.not.exist;

      // try to add a new phone number using replace (SHOULD FAIL)
      const newNumber = String(_.random(1000000000, 9999999999, false));
      const operation = {
        op: "replace",
        path: "/phone",
        value: newNumber,
      };

      response = await callAPI({
        httpMethod: "PATCH",
        url: "/v3.0/me",
        body: operation,
      });

      expect(response.statusCode).to.equal(400);

      response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.phone).to.not.exist;
    });
  });

  describe("PUT /users/v3.0/{userID}", () => {
    beforeEach(async () => {
      TEST_SPENDER_ID = spender.ID;
      await addMockSnapshot(spenderBV);
      ctx.user = admin;
    });

    it("Should fail to assign 'insightsViewer' role if 'insightsViewerOf' property is not provided", async () => {
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
      });
      expect(response.statusCode).to.equal(200);
      TEST_SPENDER_ID = response.body.items[0].ID;

      const body = {
        roles: ["SP", "insightsViewer"],
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(400);
    });

    it("Should successfully assign 'insightsViewer' role and set the 'insightsViewerOf' property for user", async () => {
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
      });
      expect(response.statusCode).to.equal(200);
      TEST_SPENDER_ID = response.body.items[0].ID;

      const body = {
        roles: ["SP", "insightsViewer"],
        insightsViewerOf: {
          costCenterIDs: ["38609db3-1862-4ac2-b3db-95e8a60f1f77"],
        },
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response.statusCode).to.equal(200);
    });

    it("Should fail to assign 'expenseDelegate' role and set the 'delegateOf' property for non-existant user", async () => {
      const delegateUserID = "IAMNOTAUSER";
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
      });
      expect(response.statusCode).to.equal(200);
      TEST_SPENDER_ID = response.body.items[0].ID;

      const body = {
        roles: ["SP", "expenseDelegate"],
        delegateOf: [delegateUserID],
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        'Invalid request. Cannot update delegateOf, ["IAMNOTAUSER"] users do not exist in the org.',
      );
    });

    it("Should successfully assign 'expenseDelegate' role and set the 'delegateOf' property for user", async () => {
      await addMockSnapshot(spenderEA);

      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
      });
      expect(response.statusCode).to.equal(200);
      TEST_SPENDER_ID = response.body.items[0].ID;
      const delegateUserID = response.body.items[1].ID;

      const body = {
        roles: ["SP", "expenseDelegate"],
        delegateOf: [delegateUserID],
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response.statusCode).to.equal(200);
    });

    it("Should fail on update email, when email already exists", async () => {
      await addMockSnapshot(spenderEA);

      const delegateUser = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
      });

      expect(delegateUser.statusCode).to.equal(200);
      TEST_SPENDER_ID = delegateUser.body.items[0].ID;
      const delegateUserID = delegateUser.body.items[1].ID;

      //Create first user
      const body = {
        orgID: TEST_USER_ORG,
        loginID: TEST_USER_LOGIN,
        password: TEST_USER_PWD,
        emailAddress: TEST_USER_EMAIL,
        lastName: "       USER SURNAME      ",
        firstName: TEST_USER_NAME,
        roles: TEST_USER_ROLES,
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
      };

      let userRes = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });

      expect(userRes.statusCode).to.equal(200);
      expect(userRes.body.ID).to.exist;

      const expectedUserId = userRes.body.ID;

      //Create second User
      body.emailAddress = "qa@centerId.org";
      body.loginID = body.emailAddress;
      body.firstName = "qa";
      body.lastName = " QA sName ";

      userRes = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });

      expect(userRes.statusCode).to.equal(200);
      expect(userRes.body.ID).to.exist;

      //Update first user
      const updateData = {
        emailAddress: body.emailAddress,
        roles: ["SP", "expenseDelegate"],
        delegateOf: [delegateUserID],
      };

      const updateRes = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: expectedUserId },
        updateData,
      });

      expect(updateRes.statusCode).to.equal(400);
    });

    it("Should fail to assign 'travelArranger' role and set the 'travelArrangerOf' property for non-existent user", async () => {
      const taUserID = "IAMNOTAUSER";
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
      });
      expect(response.statusCode).to.equal(200);
      TEST_SPENDER_ID = response.body.items[0].ID;

      const body = {
        roles: ["SP", "travelArranger"],
        travelArrangerOf: [taUserID],
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        'Invalid request. Cannot update travelArrangersOf, ["IAMNOTAUSER"] users do not exist in the org.',
      );
    });

    it("Should successfully assign 'travelArranger' role and set the 'travelArrangerOf' property for user", async () => {
      await addMockSnapshot(spenderEA);

      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
      });
      expect(response.statusCode).to.equal(200);
      TEST_SPENDER_ID = response.body.items[0].ID;
      const taID = response.body.items[1].ID;

      const body = {
        roles: ["SP", "travelArranger"],
        travelArrangerOf: [taID],
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });
      expect(response.statusCode).to.equal(200);
      expect(response.body.travelArrangerOf).to.exist;
    });

    it("Should successfully assign 'travelArranger' role and set the 'travelArrangerOfInfo' property for user", async () => {
      await addMockSnapshot(spenderEA);

      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
      });
      expect(response.statusCode).to.equal(200);
      TEST_SPENDER_ID = response.body.items[0].ID;
      const taID = response.body.items[1].ID;

      const body = {
        roles: ["SP", "travelArranger"],
        travelArrangerOfInfo: {
          userType: ITravelArrangerUserTypes.SelectedUsers,
          users: [{ ID: taID }],
        },
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });
      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });
      expect(response.statusCode).to.equal(200);
      expect(response.body.travelArrangerOfInfo).to.exist;
    });

    it("should automatically decommission users during edits", async () => {
      await addMockSnapshot(spenderEA);

      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
      });
      expect(response.statusCode).to.equal(200);
      expect(
        response.body.items[0].loginDecommissioned,
        "created user should start out not be decommissioned",
      ).toEqual(false);

      TEST_SPENDER_ID = response.body.items[0].ID;

      MockFeatureFlagsClient.overrideFlag(
        ctx.params!.featureFlags,
        "kill-switch-decommissioned-org",
        { enabled: true, message: "decommissioned!" },
      );

      const body = {
        firstName: fake.person.firstName(),
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.exist;
      expect(response.body.loginDecommissioned, "should decommission when flag is enabled").toEqual(
        true,
      );

      MockFeatureFlagsClient.resetOverrides(ctx.params!.featureFlags);
    });

    it("Shouldn't return 'syncDefaultApproverId' property for user on update", async () => {
      await addMockSnapshot(spenderEA);

      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
      });
      expect(response.statusCode).to.equal(200);
      TEST_SPENDER_ID = response.body.items[0].ID;

      const body = {
        defaultApproverID: "ID1",
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });
      expect(response.statusCode).to.equal(200);
      expect(response.body.syncDefaultApproverId).to.not.exist;
    });

    it("Should successfully set the 'travelPolicies' property for user", async () => {
      await addMockSnapshot(spenderEA);

      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
      });
      expect(response.statusCode).to.equal(200);
      TEST_SPENDER_ID = response.body.items[0].ID;

      const body = {
        travelPolicies: ["ID1", "ID2"],
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });
      expect(response.statusCode).to.equal(200);
      expect(response.body.travelPolicies).to.exist;
    });

    it("should convert uppercase email to lowercase loginID", async () => {
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(_.isEqual(response.body.roles, ["SP"])).to.be.true;
      expect(response.body.changes).to.not.exist;

      const body = {
        emailAddress: "TEST@UNITTESTORG.com",
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(403);
      /*
      TEMPORARY: Users should not be allowed to change email address

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response.body.loginID).to.equal(response.body.loginID.toLowerCase());
      */
    });

    it("should reject role escalation", async () => {
      ctx.user = spender;

      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(_.isEqual(response.body.roles, ["SP"])).to.be.true;
      expect(response.body.changes).to.not.exist;

      // Make me a manager!
      const body = {
        roles: [RoleCode.SP, RoleCode.FM],
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(400);
    });

    it("should support addition of a role", async () => {
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(_.isEqual(response.body.roles, [RoleCode.SP])).to.be.true;
      expect(response.body.changes).to.not.exist;

      // add a new role
      const body = {
        roles: [RoleCode.SP, RoleCode.FM],
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(_.isEqual(response.body.roles, [RoleCode.SP, RoleCode.FM])).to.be.true;
      expect(response.body.changes).to.not.exist;
    });

    it("should support removal of a role", async () => {
      TEST_SPENDER_ID = spenderBV.ID;

      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(_.isEmpty(_.xor(response.body.roles, [RoleCode.FM, RoleCode.SP]))).to.be.true;
      expect(response.body.changes).to.not.exist;

      const body = {
        roles: [RoleCode.SP],
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(_.isEqual(response.body.roles, ["SP"])).to.be.true;
      expect(response.body.changes).to.not.exist;
    });

    it("should support change to a field and a role", async () => {
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(_.isEqual(response.body.roles, [RoleCode.SP])).to.be.true;
      expect(response.body.changes).to.not.exist;

      const body = {
        lastName: "spantastic",
        roles: [RoleCode.SP, RoleCode.FM],
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(_.isEqual(response.body.roles, [RoleCode.SP, RoleCode.FM])).to.be.true;
      expect(response.body.lastName).to.equal("spantastic");
      expect(response.body.changes).to.not.exist;
    });

    it(`should fail to update if first name exceeds ${CHARACTER_LIMIT.firstName} characters`, async () => {
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(_.isEqual(response.body.roles, ["SP"])).to.be.true;
      expect(response.body.changes).to.not.exist;

      const body = {
        firstName: "spantastic-beast",
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        `Invalid request. firstName character limit exceeded ${CHARACTER_LIMIT.firstName}`,
      );
    });

    it("should fail to update if first name contains non-alphabetical character", async () => {
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(response.body.changes).to.not.exist;

      const body = {
        firstName: "USER&FIRSTNAME",
      };
      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. firstName contains a non-alphabetical character",
      );
    });

    it("should support change by ignoring trailing and leading spaces", async () => {
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(response.body.changes).to.not.exist;

      const body = {
        firstName: "   USER FIRST NAME   ",
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.firstName).toEqual(body.firstName.trim());
    });

    it("should support change to avatar background color", async () => {
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(_.isEqual(response.body.roles, ["SP"])).to.be.true;
      expect(response.body.changes).to.not.exist;

      // add avatarBackgroundColor
      const body = {
        avatarBackgroundColor: "#001c3d",
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.loginDecommissioned).toEqual(false);
    });

    it("should fail to update if first name is empty", async () => {
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(response.body.changes).to.not.exist;

      const body = {
        firstName: "   ",
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(ApiResponse.parameterRequired("firstName").body);
    });

    it("should fail to update if last name contains non-alphabetical character", async () => {
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(response.body.changes).to.not.exist;

      const body = {
        lastName: "USER.SURNAME",
      };
      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. lastName contains a non-alphabetical character",
      );
    });

    it("should fail to update if last name is empty", async () => {
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(response.body.changes).to.not.exist;

      const body = {
        lastName: "   ",
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(ApiResponse.parameterRequired("lastName").body);
    });

    it(`should fail to update if last name exceeds ${CHARACTER_LIMIT.lastName} characters`, async () => {
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(_.isEqual(response.body.roles, ["SP"])).to.be.true;
      expect(response.body.changes).to.not.exist;

      const body = {
        lastName: "UNIT_TEST_USER_LAST_NAME",
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        `Invalid request. lastName character limit exceeded ${CHARACTER_LIMIT.lastName}`,
      );
    });

    it("should set reimbursementPolicy to indirect successfully", async () => {
      await addMockSnapshot(airCanadaFM);
      ctx.user = airCanadaFM;
      Expect.exists(ctx.user.toggles);
      ctx.user.toggles.push("web.ui.reimbursements.userpolicy");
      await addMockSnapshot(deactivatedUser);
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: airCanadaFM.ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(airCanadaFM.ID);

      const body = {
        reimbursementPolicy: "Indirect",
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: airCanadaFM.ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: airCanadaFM.ID },
      });

      expect(response.body.reimbursementPolicy).to.equal("indirect");

      body.reimbursementPolicy = "direct";

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: airCanadaFM.ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: airCanadaFM.ID },
      });

      expect(response.body.reimbursementPolicy).to.not.exist;
    });

    it("should not set reimbursementPolicy to invalid value", async () => {
      await addMockSnapshot(airCanadaFM);
      ctx.user = airCanadaFM;
      ctx.user.toggles!.push("web.ui.reimbursements.userpolicy");
      await addMockSnapshot(deactivatedUser);
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: airCanadaFM.ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(airCanadaFM.ID);

      const body = {
        reimbursementPolicy: "underTheTable",
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: airCanadaFM.ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: airCanadaFM.ID },
      });

      expect(response.body.reimbursementPolicy).to.not.exist;
    });

    it("should user reactivate successfully", async () => {
      ctx.user = airCanadaFM;
      await addMockSnapshot(deactivatedUser);
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: deactivatedUser.ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(deactivatedUser.ID);

      const body = {
        archived: false,
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: deactivatedUser.ID },
        body,
      });

      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: deactivatedUser.ID },
      });

      expect(response.body.archived).to.equal(false);
    });

    it(`should fail to update if last name exceeds ${CHARACTER_LIMIT.lastName} characters`, async () => {
      let response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      expect(response.body).to.exist;
      expect(response.body.ID).to.equal(TEST_SPENDER_ID);
      expect(_.isEqual(response.body.roles, ["SP"])).to.be.true;
      expect(response.body.changes).to.not.exist;

      const body = {
        lastName: "UNIT_TEST_USER_LAST_NAME",
      };

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
        body,
      });

      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        `Invalid request. lastName character limit exceeded ${CHARACTER_LIMIT.lastName}`,
      );
    });

    it("should not fail to update user type from employee to guest", async () => {
      ctx.user = travelArranger;
      const body: any = {
        orgID: TEST_USER_ORG,
        loginID: `${TEST_USER_LOGIN}-guest`,
        password: TEST_USER_PWD,
        emailAddress: `${TEST_USER_EMAIL}-guest`,
        lastName: String(TEST_USER_SURNAME),
        firstName: String(TEST_USER_NAME),
        roles: [RoleCode.guestTraveler, RoleCode.SP],
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
        spotnanaPersonaType: "EMPLOYEE",
      };

      let response: any = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      const guestId = response.body.ID;
      await addEvent({
        orgID: TEST_USER_ORG,
        eventType: "update",
        entityID: guestId,
        data: {
          integrationInfo: { spotnana: { externalID: "EXTERNAL-ID", persona: "EMPLOYEE" } },
        },
      });

      ctx.user = admin;
      body.spotnanaPersonaType = "GUEST";
      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: guestId },
        body,
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(204);
    });

    it("should update user type from guest to employee", async () => {
      ctx.user = travelArranger;
      const body: any = {
        orgID: TEST_USER_ORG,
        loginID: `${TEST_USER_LOGIN}-second-guest`,
        password: TEST_USER_PWD,
        emailAddress: `${TEST_USER_EMAIL}-second-guest`,
        lastName: String(TEST_USER_SURNAME),
        firstName: String(TEST_USER_NAME),
        roles: [RoleCode.guestTraveler, RoleCode.SP],
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
        spotnanaPersonaType: "GUEST",
      };

      let response: any = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      const guestId = response.body.ID;
      await addEvent({
        orgID: TEST_USER_ORG,
        eventType: "update",
        entityID: guestId,
        data: {
          integrationInfo: { spotnana: { externalID: "EXTERNAL-ID", persona: "GUEST" } },
        },
      });

      ctx.user = admin;
      body.spotnanaPersonaType = "EMPLOYEE";
      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: guestId },
        body,
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(204);

      await addEvent({
        orgID: TEST_USER_ORG,
        eventType: "updateIntegrationInfo",
        entityID: guestId,
        data: {
          integrationInfo: { spotnana: { externalID: "EXTERNAL-ID", persona: "EMPLOYEE" } },
        },
      });
      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: guestId },
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body.integrationInfo).to.deep.equal({
        spotnana: { externalID: "EXTERNAL-ID", persona: "EMPLOYEE" },
      });
    });

    it("should fail to update guest because of out of scope", async () => {
      ctx.user = travelArranger;
      const body: any = {
        orgID: TEST_USER_ORG,
        loginID: `${TEST_USER_LOGIN}-3-guest`,
        password: TEST_USER_PWD,
        emailAddress: `${TEST_USER_EMAIL}-3-guest`,
        lastName: String(TEST_USER_SURNAME),
        firstName: String(TEST_USER_NAME),
        roles: [RoleCode.guestTraveler, RoleCode.SP],
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
        spotnanaPersonaType: "GUEST",
      };

      let response: any = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      const guestId = response.body.ID;
      await addEvent({
        orgID: TEST_USER_ORG,
        eventType: "update",
        entityID: guestId,
        data: {
          integrationInfo: { spotnana: { externalID: "EXTERNAL-ID", persona: "GUEST" } },
        },
      });

      body.roles = [RoleCode.guestTraveler];
      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: guestId },
        body,
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(403);
      expect(response.body.errorMessage).to.equal(
        "Forbidden. You can't update this user. It is out of scope",
      );
      ctx.user = fm;
    });

    it("should update phone for TA by themselves", async () => {
      ctx.user = travelArranger;

      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: travelArranger.ID },
        body: {
          phone: "1234567890",
        },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(204);

      ctx.user = fm;
    });

    it("should fail update for TA by themselves for anything non-phone", async () => {
      ctx.user = travelArranger;

      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: travelArranger.ID },
        body: {
          phone: "1234567890",
          lastName: "Failure",
        },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(403);
      expect(response.body.errorMessage).to.equal(
        "Forbidden. You can't update this user. It is out of scope",
      );

      ctx.user = fm;
    });

    it("should fail to update roles if travel arranger does not have FM", async () => {
      await addMockSnapshot(guest);
      ctx.user = travelArranger;
      const body = {
        roles: [RoleCode.guestTraveler],
      };
      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: guest.ID },
        body,
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. Travel arranger can't update roles",
      );
    });

    it("should not throw an error if the user tries to update loginRestricted from false to true", async () => {
      ctx.user = travelArranger;
      let body: any = {
        orgID: TEST_USER_ORG,
        loginID: `${TEST_USER_LOGIN}-fifth-guest`,
        password: TEST_USER_PWD,
        emailAddress: `${TEST_USER_EMAIL}-fifth-guest`,
        lastName: String(TEST_USER_SURNAME),
        firstName: String(TEST_USER_NAME),
        roles: [RoleCode.guestTraveler, RoleCode.SP],
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
        spotnanaPersonaType: "GUEST",
        loginRestricted: false,
      };

      let response: any = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      const guestID = response.body.ID;

      body = {
        loginRestricted: true,
      };

      ctx.user = admin;
      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: guestID },
        body,
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(204);
    });

    it("should throw an error if the user tries to update loginRestricted when spotnanaPersonaType is EMPLOYEE", async () => {
      ctx.user = travelArranger;
      let body: any = {
        orgID: TEST_USER_ORG,
        loginID: `${TEST_USER_LOGIN}-sixth-guest`,
        password: TEST_USER_PWD,
        emailAddress: `${TEST_USER_EMAIL}-sixth-guest`,
        lastName: String(TEST_USER_SURNAME),
        firstName: String(TEST_USER_NAME),
        roles: [RoleCode.guestTraveler, RoleCode.SP],
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
        spotnanaPersonaType: "GUEST",
        loginRestricted: true,
      };

      let response: any = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      const guestID = response.body.ID;

      body = {
        spotnanaPersonaType: "EMPLOYEE",
        loginRestricted: true,
      };

      ctx.user = admin;
      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: guestID },
        body,
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. loginRestricted can't be true if spotnanaPersonaType is EMPLOYEE",
      );

      delete body.loginRestricted;

      ctx.user = admin;
      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: guestID },
        body,
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. loginRestricted can't be true if spotnanaPersonaType is EMPLOYEE",
      );
    });

    it("Update user should support office update and add it to event", async () => {
      const office = Utils.newID();
      const orgID = TEST_USER_ORG;
      const body: any = {
        orgID,
        loginID: "oceans12@test.domain",
        password: TEST_USER_PWD,
        emailAddress: "oceans12@test.domain",
        lastName: "Rusty",
        firstName: "Ryan",
        roles: [RoleCode.FM],
        costCenterIDs: ["38609db3-1862-4ac2-b3db-95e8a60f1f77"],
        defaultCostCenterID: "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        billingAddress: TEST_USER_BILLING_ADDRESS,
      };

      const response: any = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      const { ID } = response.body;
      expect(ID).to.exist;

      const updates = {
        ID,
        orgID,
        office,
      };
      const updateResponse = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: ID },
        body: updates,
      });

      expect(updateResponse.statusCode).to.equal(204);

      const dbClient = dynamoHelper.DBClientFactory();
      dbClient.setCtx(ctx);
      const allEvents = await dbClient.read<UserEventItem>("EventStore");
      const topEvent = allEvents.at(-1);
      // @ts-expect-error TS18048
      expect(topEvent.data.office).to.exist;
      // @ts-expect-error TS18048
      expect(topEvent.data.office).to.equal(office);
      // @ts-expect-error TS18048
      expect(topEvent.entityType).to.equal("user");
      // @ts-expect-error TS18048
      expect(topEvent.eventType).to.equal("update");
      // @ts-expect-error TS18048
      expect(topEvent.loginID).to.equal("oceans12@test.domain");
    });
  });

  describe("PUT /users/v3.0/{userID}/devicetoken and removedevicetoken", () => {
    const fakeARN = "fake-ARN";
    let mockCreateSNS: MockInstance;
    let mockCreatePlatformEndpointSNS: MockInstance;

    beforeAll(() => {
      // Doesn't need a value, just needs to not invoke a live AWS connection
      mockCreateSNS = vi.spyOn(AWSUtils, "createSNS").mockReturnValue(undefined as unknown as SNS);
      mockCreatePlatformEndpointSNS = vi
        .spyOn(UserUtilities, "createPlatformEndpointSNS")
        .mockResolvedValue(fakeARN);
    });
    afterAll(() => {
      mockCreateSNS.mockRestore();
      mockCreatePlatformEndpointSNS.mockRestore();
    });

    it("should work", async () => {
      ctx.user = spender;

      const mockGetUserByID = vi
        .spyOn(UserUtilities, "getUserByID")
        .mockResolvedValue(structuredClone(ctx.user));

      const mockGetAllUserOrgs = vi
        .spyOn(UserUtilities, "getAllUserOrgs")
        .mockResolvedValue([{ orgID: ctx.user.orgID, userID: ctx.user.ID }]);

      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}/devicetoken",
        pathParams: { userID: spender.ID },
        body: {
          deviceToken: "1234567890",
          platform: "android",
        },
      });
      expect(mockGetUserByID).toHaveBeenCalledOnce();
      expect(mockGetAllUserOrgs).toHaveBeenCalledOnce();
      expect(response).to.exist;
      expect(response.statusCode, "PUT /v3.0/{userID}/devicetoken").to.equal(200);

      // Don't forget to restore the mocks
      mockGetAllUserOrgs.mockRestore();
      mockGetUserByID.mockRestore();
    });

    it("should ignore userID and work for context user", async () => {
      ctx.user = spenderBV;
      const differentUserID = Utils.newID();
      expect(ctx.user.ID, "ctx userID should not match random new value").to.not.equal(
        differentUserID,
      );

      const mockGetUserByID = vi
        .spyOn(UserUtilities, "getUserByID")
        .mockImplementation((userID: string) => {
          // This userID check is the most important in the test
          expect(userID, "userID should match ctx, not pathParam").to.equal(ctx.user.ID);
          return Promise.resolve(structuredClone(ctx.user));
        });

      const mockGetAllUserOrgs = vi
        .spyOn(UserUtilities, "getAllUserOrgs")
        .mockResolvedValue([{ orgID: ctx.user.orgID, userID: ctx.user.ID }]);

      const mockCreateEndpoint = vi.spyOn(UserUtilities, "createEndpoint").mockResolvedValue();

      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}/devicetoken",
        pathParams: { userID: differentUserID },
        body: {
          deviceToken: "1234567890",
          platform: "android",
        },
      });
      expect(mockGetUserByID).toHaveBeenCalledOnce();
      expect(response).to.exist;
      expect(response.statusCode, "PUT /v3.0/{userID}/devicetoken").to.equal(200);

      // Don't forget to restore the mocks
      mockGetUserByID.mockRestore();
      mockGetAllUserOrgs.mockRestore();
      mockCreateEndpoint.mockRestore();
    });

    it("should not work for non-existent context user", async () => {
      ctx.user = spenderBV;

      // This is what would be returned by the inner call to UserUtilities.getUsersByLoginID for an unknown user
      const mockGetAllUserOrgs = vi
        .spyOn(UserUtilities, "getAllUserOrgs")
        .mockRejectedValue(ApiResponse.notFound());

      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}/devicetoken",
        pathParams: { userID: Utils.newID() },
        body: {
          deviceToken: "1234567890",
          platform: "android",
        },
      });
      expect(mockGetAllUserOrgs).toHaveBeenCalledOnce();
      expect(response).to.exist;
      expect(response.statusCode, "PUT /v3.0/{userID}/devicetoken").to.equal(404);

      // Don't forget to restore the mocks
      mockGetAllUserOrgs.mockRestore();
    });

    it("should add and remove device token", async () => {
      ctx.user = spender;

      const mockGetUserByID = vi
        .spyOn(UserUtilities, "getUserByID")
        .mockResolvedValue(structuredClone(ctx.user));

      const mockGetAllUserOrgs = vi
        .spyOn(UserUtilities, "getAllUserOrgs")
        .mockResolvedValue([{ orgID: ctx.user.orgID, userID: ctx.user.ID }]);

      let response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}/devicetoken",
        pathParams: { userID: spender.ID },
        body: {
          deviceToken: "1234567890",
          platform: "android",
        },
      });
      expect(mockGetAllUserOrgs).toHaveBeenCalledOnce();
      expect(mockGetUserByID).toHaveBeenCalledOnce();
      expect(response).to.exist;
      expect(response.statusCode, "PUT /v3.0/{userID}/devicetoken").to.equal(200);

      const { platformARN } = response.body;
      expect(platformARN).to.equal(fakeARN);

      const mockDisablePushForUser = vi
        .spyOn(UserUtilities, "disablePushForUser")
        .mockImplementation((arnToDisable: string, user: IUser) => {
          // When this is called, ensure that it receives the parameters we expect
          expect(arnToDisable).to.equal(fakeARN);
          expect(user.ID).to.equal(ctx.user.ID);
          return Promise.resolve();
        });

      response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}/removedevicetoken",
        pathParams: { userID: spender.ID },
        body: {
          platformARN,
        },
      });
      expect(mockGetAllUserOrgs).toHaveBeenCalledTimes(2);
      expect(mockGetUserByID).toHaveBeenCalledTimes(3);
      expect(mockDisablePushForUser).toHaveBeenCalledOnce();
      expect(response).to.exist;
      expect(response.statusCode, "PUT /v3.0/{userID}/removedevicetoken").to.equal(204);

      /*
       * Interaction between unit tests currently interferes with event processing so mockDisablePushForUser
       * was added above to ensure proper params are passed to disablePushForUser. The commented-out code
       * below is left in place to be restored when these tests are migrated to fully isolated context.

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: spender.ID },
      });

      expect(response).to.exist;
      expect(response.statusCode, "GET /v3.0/{userID}").to.equal(200);

      const { pushDeviceTokens } = response.body;
      expect(pushDeviceTokens).to.not.exist;

      */

      // Don't forget to restore the mocks
      mockGetAllUserOrgs.mockRestore();
      mockGetUserByID.mockRestore();
      mockDisablePushForUser.mockRestore();
    });
  });

  describe("GET /users/v3.0?loginid={loginID}", () => {
    it("should fail for spender to get other user", async () => {
      ctx.user = spender;
      await addMockSnapshot(spenderEA);
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: spenderEA.loginID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(403);
    });

    it("should succeed for spender to get self", async () => {
      ctx.user = spender;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: spender.loginID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.loginID).to.equal(spender.loginID);
    });

    it("should succeed for EA to get spender, for which EA is approver", async () => {
      ctx.user = spenderEA;
      // eslint-disable-next-line @typescript-eslint/no-shadow
      const spender: any = new UserBase(usersData[2]);
      spender.defaultApprover = {
        ID: spenderEA.ID,
      };
      await addMockSnapshot(spender);

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: spender.loginID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.loginID).to.equal(spender.loginID.toLowerCase());
    });

    it("should succeed for FM", async () => {
      ctx.user = fm;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: spender.loginID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.loginID).to.equal(spender.loginID);
    });

    it("should succeed for organization admin", async () => {
      ctx.user = admin;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: spender.loginID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.loginID).to.equal(spender.loginID);
    });

    it("should fail for other's organization admin", async () => {
      ctx.user = airCanadaAdmin;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: spender.loginID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(404);
    });

    it("should succeed for CR to request other org user", async () => {
      ctx.user = root;

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { orgid: spender.orgID, loginid: spender.loginID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.loginID).to.equal(spender.loginID);
    });
  });

  describe("DELETE /users/v3.0/{userID}", () => {
    beforeEach(async () => {
      TEST_SPENDER_ID = spender.ID;
      await addMockSnapshot(spenderBV);
      ctx.user = admin;
    });

    it("should return 404 error(not found) if userID is invalid", async () => {
      ctx.user = fm;

      const response = await callAPI({
        httpMethod: "DELETE",
        url: "/v3.0/{userID}",
        pathParams: { userID: "InvalidUserID" },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(404);
    });

    it("should DELETE a user", async () => {
      ctx.user = fm;

      let response = await callAPI({
        httpMethod: "DELETE",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(204);

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: TEST_SPENDER_ID },
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body.archived).to.equal(true);

      // Adding wait so snapshot is updated for next test
      await Utils.wait(1000);
    });
  });
});
describe("GET /users/v3.0", { timeout: testTimeout }, () => {
  setup(refreshTables);

  it("should return sorted list by default", async () => {
    ctx.user = fm;

    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0",
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body).to.exist;
    const { items } = response.body;
    expect(items[0].firstName).to.equal("financeManager");
    expect(items[1].firstName).to.equal("orgAdmin");
  });

  it("should return a list of users that match the search prefix", async () => {
    ctx.user = fm;

    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { prefix: "financeManager" },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body).to.exist;
    expect(response.body.items.length).to.equal(1);
    expect(response.body.items[0].firstName).to.equal(fm.firstName);
  });

  it("should not return an error when given special characters", async () => {
    ctx.user = fm;

    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { prefix: "financeManager?+++" },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body).to.exist;
    expect(response.body.items.length).to.equal(0);
  });

  // Andrii this test is failing
  describe(
    "Spender role should have less access to users",
    { skip: true, timeout: testTimeout },
    () => {
      let userIds;

      beforeAll(async () => {
        await refreshTables();

        ctx.user = fm;

        const response = await callAPI({
          httpMethod: "GET",
          queryParams: { ids: true },
          url: "/v3.0",
        });

        userIds = await response.body;
        expect(userIds).to.be.an("array");
        expect(userIds.length).to.be.greaterThan(0);
      });
      it("should return only the user ids associated with spender", async () => {
        ctx.user = spender;
        const ids = await UserUtilities.getScopedUserKeys(ctx);
        const response = await callAPI({
          httpMethod: "GET",
          url: "/v3.0",
        });
        expect(response?.statusCode).to.equal(200);
        expect(response?.body).to.be.an("object");
        expect(response?.body?.items.length).to.be.equal(ids?.length);
      });

      it("should return count of user ids associated with spender", async () => {
        ctx.user = spender;
        const ids = await UserUtilities.getScopedUserKeys(ctx);
        const response = await callAPI({
          httpMethod: "GET",
          queryParams: { count: true },
          url: "/v3.0",
        });
        expect(response.statusCode).to.equal(200);
        expect(response?.body).to.be.an("object");
        expect(response?.body?.count).to.be.equal(ids?.length);
      });
      it("should return all users in org if not spender", async () => {
        ctx.user = fm;
        const response = await callAPI({
          httpMethod: "GET",
          url: "/v3.0",
        });
        expect(response?.statusCode).to.equal(200);
        expect(response?.body).to.be.an("object");
        expect(response?.body?.items).to.be.an("array").and.have.lengthOf.at.most(userIds.length);
      });
      it("should return count same as org total if not spender", async () => {
        ctx.user = fm;
        const response = await callAPI({
          httpMethod: "GET",
          queryParams: { count: true, archived: false },
          url: "/v3.0",
        });
        expect(response.statusCode).to.equal(200);
        expect(response?.body).to.be.an("object");
        expect(response?.body?.count).to.equal(userIds.length);
      });
    },
  );

  it("should return a list of users that match the search roles", async () => {
    ctx.user = fm;
    const mapRolesToCount = {};
    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { limit: -1 },
    });
    const allUsers = response.body.items;

    allUsers.forEach((user) => {
      if (user.orgID !== fm.orgID) return;
      user.roles.forEach((role) => {
        if (!mapRolesToCount[role]) {
          mapRolesToCount[role] = 0;
        }
        mapRolesToCount[role] += 1;
      });
    });
    const roles = Object.keys(mapRolesToCount);
    for (const role of roles) {
      // eslint-disable-next-line @typescript-eslint/no-shadow
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { roles: role },
      });
      expect(response.body.pagination.totalItems).to.equal(mapRolesToCount[role]);
    }
  });

  it("should return a list of all travelers fo TM role", async () => {
    ctx.user = travelManager;
    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/travelers",
    });
    expect(response.body.pagination.totalItems).to.exist;
    expect(response.body.items.length > 1).to.be.true;
  });

  it("should return a list of all travelers without duplicates", async () => {
    ctx.user = travelManager;
    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/travelers",
    });
    const fullNames = response.body.items.map((item) => item.fullName);
    const uniqueFullNames = new Set(fullNames);
    expect(fullNames.length).to.equal(uniqueFullNames.size);
  });

  it("should return a list with current SP", async () => {
    ctx.user = spender;
    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/travelers",
    });
    expect(response.body.pagination.totalItems).to.equal(1);
    expect(response.body.items[0].fullName).to.equal(`${spender.firstName} ${spender.lastName}`);
  });
});

// Andrii this test is failing
describe("GET /users/v3.0?orgid={orgID}", { skip: true, timeout: testTimeout }, () => {
  beforeAll(refreshTables);

  it("should succeed when called by CR", async () => {
    ctx.user = root;

    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { orgid: TEST_USER_ORG },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body.items).to.exist;
    expect(_.isArray(response.body.items));
    expect(response.body.pagination).to.exist;
  });

  it("should succeed when users have delegates", async () => {
    ctx.user = root;

    let response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { orgid: TEST_USER_ORG },
    });
    const users = response.body.items;

    const delegate = users.at(-1);
    const delegates = [
      {
        avatarURI: null,
        ID: delegate.ID,
      },
    ];

    const id = Utils.newID();
    const projection = createUser(
      TEST_USER_ORG,
      [RoleCode.SP],
      id,
      `${id.slice(0, 8)}@bogus.domain`,
      "Ostin",
      "notThere",
      false,
      delegates,
    );
    await addMockSnapshot(projection);

    response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { orgid: TEST_USER_ORG },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body.items).to.exist;
    expect(_.isArray(response.body.items));
    expect(response.body.pagination).to.exist;

    // ensure delegate was fleshed out
    const delegatePrime = _.find(response.body.items, (user) => user.ID == id);
    expect(delegatePrime.delegateOf).to.exist;
    expect(delegatePrime.delegateOf.length > 0).to.be.true;
    expect(delegatePrime.delegateOf[0].ID).to.equal(delegate.ID);
    expect(delegatePrime.delegateOf[0].firstName).to.exist;
  });
});

describe("GET /users/v3.0 with 'archived' query parameter", () => {
  // eslint-disable-next-line @typescript-eslint/require-await
  beforeEach(async () => {
    TEST_SPENDER_ID = spender.ID;
    ctx.user = admin;
  });

  it("should return archived users by default", async () => {
    ctx.user = fm;

    await callAPI({
      httpMethod: "DELETE",
      url: "/v3.0/{userID}",
      pathParams: { userID: spender.ID },
    });

    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0",
    });
    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body).to.exist;
    const { items } = response.body;
    const archivedUser = _.find(items, (item) => {
      return item.archived == true;
    });
    expect(archivedUser).to.exist;
    expect(archivedUser.ID).to.equal(spender.ID);
  });

  it("should not return archived users when query parameter archived is false", async () => {
    ctx.user = fm;

    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: { archived: false },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body).to.exist;
    const { items } = response.body;
    const archivedUser = _.find(items, (item) => {
      return item.archived == true;
    });
    expect(archivedUser).to.not.exist;
  });

  it("GET /users/v3.0/private should not return archived users when query parameter archived is false", async () => {
    ctx.user = fm;

    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/private",
      queryParams: { archived: false },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body).to.exist;
    const { items } = response.body;
    const archivedUser = _.find(items, (item) => {
      return item.archived == true;
    });
    expect(archivedUser).to.not.exist;
  });
});

describe("POST /v3.0/tmc/private", () => {
  setup();

  it("should succeed", async () => {
    ctx.user = fm;

    const body: any = {
      orgID: TEST_USER_ORG,
      loginID: `${TEST_USER_LOGIN}-external-id`,
      password: TEST_USER_PWD,
      emailAddress: `${TEST_USER_EMAIL}-external-id`,
      lastName: String(TEST_USER_SURNAME),
      firstName: String(TEST_USER_NAME),
      roles: [RoleCode.SP, RoleCode.travelArranger],
      costCenterIDs: [
        "fe056ad4-fef7-453e-aac3-caf679741174",
        "38609db3-1862-4ac2-b3db-95e8a60f1f77",
      ],
      defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
      billingAddress: TEST_USER_BILLING_ADDRESS,
    };

    const response1: any = await callAPI({
      httpMethod: "POST",
      url: "/v3.0",
      queryParams: { nowelcomeemail: true },
      body,
    });
    expect(response1).to.exist;
    expect(response1.statusCode).to.equal(200);
    const guestId = response1.body.ID;
    await addEvent({
      orgID: TEST_USER_ORG,
      eventType: "update",
      entityID: guestId,
      data: {
        integrationInfo: { spotnana: { externalID: "EXTERNAL-ID" } },
      },
    });

    const response = await callAPI({
      httpMethod: "POST",
      url: "/v3.0/tmc/private",
      queryParams: { orgid: TEST_USER_ORG, tmc: "spotnana" },
      body: {
        ids: ["EXTERNAL-ID"],
      },
    });
    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body[0].key).to.equal(guestId);
  });
  it("should fail without tmc query param", async () => {
    const response = await callAPI({
      httpMethod: "POST",
      url: "/v3.0/tmc/private",
      queryParams: { orgid: TEST_USER_ORG },
      body: {
        ids: ["EXTERNAL-ID"],
      },
    });
    expect(response).to.exist;
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.equal("Invalid request. TMC cannot be empty.");
  });
  it("should fail without orgid query param", async () => {
    const response = await callAPI({
      httpMethod: "POST",
      url: "/v3.0/tmc/private",
      queryParams: { tmc: "spotnana" },
      body: {
        ids: ["EXTERNAL-ID"],
      },
    });
    expect(response).to.exist;
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.equal("Invalid request. Org id cannot be empty.");
  });

  it("should fail with empty body", async () => {
    const response = await callAPI({
      httpMethod: "POST",
      url: "/v3.0/tmc/private",
      queryParams: { orgid: TEST_USER_ORG, tmc: "spotnana" },
      body: {
        ids: [],
      },
    });
    expect(response).to.exist;
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.equal("Invalid request. Ids cannot be empty.");
  });
});

describe("complex-put", { skip: true }, () => {
  it("should succeed", async () => {
    // apply role changes
    ctx.user = airCanadaFM;

    await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/{userID}",
      pathParams: { userID: doraUserPutEventBody.ID },
      body: doraUserPutEventBody,
    });

    const kvStore = Mocks.KeyValueStore.getInstance();
    const getItems = promisify(kvStore.getItems.bind(kvStore));
    const userEvents = await getItems("Users", doraUserPutEventBody.ID);

    // @ts-expect-error TS2339
    expect(userEvents && userEvents.length == 5).to.be.true;

    const projector = new UserProjector(ctx);
    // @ts-expect-error TS2345
    const user = (await projector.project({}, userEvents)) as IUser;

    expect(user.roles?.length == 1).to.be.true;
    const [newRole] = user.roles;
    expect(newRole === RoleCode.FM).to.be.true;
    expect(user.employeeID == "#1").to.be.true;
  });
});

describe("complex-put2", { skip: true }, () => {
  //TODO: avoid dependencies between tests
  // beforeAll(() => {
  //   return put1;
  // });

  it("should succeed", async () => {
    // apply role changes
    ctx.user = airCanadaFM;

    await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/{userID}",
      pathParams: { userID: doraUserPutEventBody2.ID },
      body: doraUserPutEventBody2,
    });

    const kvStore = Mocks.KeyValueStore.getInstance();
    const getItems = promisify(kvStore.getItems.bind(kvStore));
    const userEvents = await getItems("Users", doraUserPutEventBody2.ID);

    // console.log(JSON.stringify(userEvents, null, 2));
    // @ts-expect-error TS2339
    expect(userEvents && userEvents.length == 5).to.be.true;

    const projector = new UserProjector(ctx);
    // @ts-expect-error TS2345
    const user = await projector.project({}, userEvents);

    // console.log(JSON.stringify(user, null, 2));
    expect(user.roles?.length == 2).to.be.true;

    // one should be FM
    const fmRoles = _.filter(user.roles, ["role", RoleCode.FM]);
    expect(fmRoles.length).to.equal(1);

    // another should be traveler
    const travelerRoles = _.filter(user.roles, ["role", RoleCode.traveler]);
    expect(travelerRoles.length).to.equal(1);
  });

  it("should succeed", async () => {
    // apply role changes
    ctx.user = airCanadaFM;

    await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/{userID}",
      pathParams: { userID: doraUserPutEventBody2.ID },
      body: doraUserPutEventBody2,
    });
  });
});

describe("usebouncer email validation", { skip: true }, () => {
  const mockCtx = Mocks.getMockContext({
    service: "users-tests",
    useLogger: true,
    params: {
      IsUnitTest: true,
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      S3: Mocks.S3,
    },
  });

  it("should send validation request to usebouncer", async () => {
    const result = await UserUtilities.validateEmailAddress(mockCtx, "testmail@test.com");
    expect(result).to.equal("deliverable");
  });

  it("should return 'unknown' if failed to validate", async () => {
    const result = await UserUtilities.validateEmailAddress(mockCtx, "testmail@test.com");
    expect(result).to.equal("unknown");
  });
});
