import * as fs from "fs";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { Organizations, type IOrganization } from "@core/center-sdk";
import { FeatureTogglesV2, Utils, type IUser } from "@core/common";
import { Expect } from "@core/test-utils";

import { Cognito } from "../cognito";
import { UserUtilities } from "../utils";
import {
  addEvent,
  addMockSnapshot,
  admin,
  callAPI,
  ctx,
  getBucketName,
  MULTI_ENTITY_EMAIL,
  otherAdmin,
  receiveEventBusEvent,
  refreshTables,
  S3,
  setup,
  spenderBV,
  userData,
} from "./setup-unit-test";

const {
  TEST_USER_NAME,
  TEST_USER_SURNAME,
  TEST_USER_ORG,
  TEST_USER_PWD,
  TEST_USER_ROLES,
  TEST_USER_BILLING_ADDRESS,
} = userData;

const firstAdminWithMultiEntity = structuredClone(admin);
const secondAdminWithMultiEntity = structuredClone(otherAdmin);
// @ts-expect-error TS18048
firstAdminWithMultiEntity.toggles.push("multiEntity");
// @ts-expect-error TS18048
secondAdminWithMultiEntity.toggles.push("multiEntity");

const body = {
  orgID: TEST_USER_ORG,
  loginID: MULTI_ENTITY_EMAIL,
  password: TEST_USER_PWD,
  emailAddress: MULTI_ENTITY_EMAIL,
  lastName: TEST_USER_SURNAME,
  firstName: TEST_USER_NAME,
  roles: TEST_USER_ROLES,
  costCenterIDs: ["fe056ad4-fef7-453e-aac3-caf679741174", "38609db3-1862-4ac2-b3db-95e8a60f1f77"],
  defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
  billingAddress: TEST_USER_BILLING_ADDRESS,
  toggles: ["multiEntity"],
};

// Andrii these tests are flaky
describe("Users - Multi Entity", { skip: true, timeout: 50000 }, () => {
  setup();

  beforeEach(async function () {
    await refreshTables();
  });

  describe("POST /users/v3.0", () => {
    beforeEach(async () => {
      //We must be admin to create a user.
      ctx.user = firstAdminWithMultiEntity;
      await FeatureTogglesV2.enableToggles(["multiEntity"], body.orgID, ctx);
    });
    afterAll(async () => {
      await FeatureTogglesV2.disableToggles(["multiEntity"], body.orgID, ctx);
    });

    it("shouldn't create user in another org if org hasn't got a feature toggle", async () => {
      const response1 = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response1.statusCode).to.equal(200);
      expect(response1.body.ID).to.exist;
      ctx.user = otherAdmin;

      const response2 = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body: { ...body, orgID: otherAdmin.orgID },
      });

      expect(response2.statusCode).to.equal(400);
    });

    it("should successfully create a user that already exists in another org", async () => {
      const response1 = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response1.statusCode).to.equal(200);
      expect(response1.body.ID).to.exist;
      ctx.user = secondAdminWithMultiEntity;

      const response2 = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body: { ...body, orgID: secondAdminWithMultiEntity.orgID },
      });
      expect(response2.statusCode).to.equal(200);
      expect(response2.body.ID).to.exist;

      ctx.user = firstAdminWithMultiEntity;

      // TODO: Replace with new endpoint from (https://centerid.atlassian.net/browse/CV3-23713)
      const getResponse = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: response1.body.ID },
      });

      expect(response2.body.ID).to.not.equal(getResponse.body.ID);
      expect(response2.body.loginID).to.equal(getResponse.body.loginID);
    });
  });

  describe("POST /users/v3.0/import", () => {
    const bucket = getBucketName();

    beforeEach(() => {
      //We must be admin to create a user.
      ctx.user = structuredClone(admin);
      Expect.exists(ctx.user.toggles);
      ctx.user.toggles.push("multiEntity");

      return () => {
        // clean up stubs/spies
        vi.restoreAllMocks();
      };
    });

    it("Import: Should import user if it exists in another org", async function () {
      const response1 = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response1.statusCode).to.equal(200);
      expect(response1.body.ID).to.exist;

      ctx.user = secondAdminWithMultiEntity;

      vi.spyOn(FeatureTogglesV2, "orgHasToggle").mockResolvedValue(true);

      // add file to S3
      const fileName = "usersForImportMultiEntity.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const fileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: fileKey, Body: buffer });
      // check

      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { fileName: fileToUploadOnS3 },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body.usersCount).to.equal(1);

      await receiveEventBusEvent(ctx);
      // check new user
      const responseUser = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: MULTI_ENTITY_EMAIL },
      });

      expect(responseUser).to.exist;
      expect(responseUser.statusCode).to.equal(200);
      expect(responseUser.body.loginID).to.equal(MULTI_ENTITY_EMAIL);

      ctx.user = firstAdminWithMultiEntity;

      // TODO: Replace with new endpoint from (https://centerid.atlassian.net/browse/CV3-23713)
      const getResponse = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: response1.body.ID },
      });

      expect(responseUser.body.ID).to.not.equal(getResponse.body.ID);
      expect(responseUser.body.loginID).to.equal(getResponse.body.loginID);
    });
    it("should import user both if it have userID or not", async function () {
      const fileName = "usersForImport.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const fileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: fileKey, Body: buffer });

      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { fileName: fileToUploadOnS3 },
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body.usersCount).to.equal(4);
    });
  });

  describe("GET /users/v3.0/orgs", function () {
    beforeEach(() => {
      ctx.user = firstAdminWithMultiEntity;
    });
    it("should return all user orgs", async () => {
      await FeatureTogglesV2.enableToggles(["multiEntity"], body.orgID, ctx);
      await FeatureTogglesV2.enableToggles(["multiEntity"], secondAdminWithMultiEntity.orgID, ctx);
      ctx.user = secondAdminWithMultiEntity;
      let response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body: { ...body, orgID: secondAdminWithMultiEntity.orgID },
      });
      expect(response.statusCode).to.equal(200);
      const user1 = response.body;

      ctx.user = firstAdminWithMultiEntity;
      response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(200);
      const user2 = response.body;

      ctx.user.loginID = MULTI_ENTITY_EMAIL;
      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/orgs",
      });

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.length).to.equal(2);

      const isFirstUserInResponse = response.body.some(
        ({ userID, orgID }) => userID === user1.ID && orgID === user1.orgID,
      );
      const isSecondUserInResponse = response.body.some(
        ({ userID, orgID }) => userID === user2.ID && orgID === user2.orgID,
      );

      expect(isFirstUserInResponse).to.be.true;
      expect(isSecondUserInResponse).to.be.true;
      await FeatureTogglesV2.disableToggles(["multiEntity"], body.orgID, ctx);
    });
  });

  describe("GET /users/v3.0/multientity/pretokengeneration/private", function () {
    beforeEach(() => {
      vi.spyOn(UserUtilities, "getUserByID").mockResolvedValue({
        ID: "ID-User-1",
        orgID: firstAdminWithMultiEntity.orgID,
      } as IUser);
      vi.spyOn(Organizations, "getOrganization").mockResolvedValue({
        ID: firstAdminWithMultiEntity.orgID,
      } as IOrganization);
      vi.spyOn(UserUtilities, "getAllUserOrgs").mockResolvedValue([
        {
          userID: "ID-User-1",
          orgID: firstAdminWithMultiEntity.orgID,
        },
      ]);

      return () => {
        // clean up stubs/spies
        vi.restoreAllMocks();
      };
    });

    it("should return all required user and orgs info", async () => {
      ctx.user = secondAdminWithMultiEntity;
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/multientity/pretokengeneration/private",
      });

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.be.an("object");
      expect(response.body).to.include.keys(["user", "org", "userOrgs"]);
    });
  });

  describe("GET /users/v3.0/{userID}/orgs/private", function () {
    beforeEach(() => {
      ctx.user = firstAdminWithMultiEntity;
    });
    it("should return 200 even if user hasn't got multiEntity toggle enabled", async () => {
      ctx.user = admin;
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}/orgs/private",
        pathParams: { userID: admin.loginID },
      });

      expect(response.statusCode).to.equal(200);
    });
    it("should return all user orgs by userID", async () => {
      await FeatureTogglesV2.enableToggles(["multiEntity"], body.orgID, ctx);
      await FeatureTogglesV2.enableToggles(["multiEntity"], secondAdminWithMultiEntity.orgID, ctx);
      ctx.user = secondAdminWithMultiEntity;
      let response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body: { ...body, orgID: secondAdminWithMultiEntity.orgID },
      });
      expect(response.statusCode).to.equal(200);
      const user1 = response.body;

      ctx.user = firstAdminWithMultiEntity;
      response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(200);
      const user2 = response.body;

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}/orgs/private",
        pathParams: { userID: user2.ID },
      });

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.length).to.equal(2);

      const isFirstUserInResponse = response.body.some(
        ({ userID, orgID }) => userID === user1.ID && orgID === user1.orgID,
      );
      const isSecondUserInResponse = response.body.some(
        ({ userID, orgID }) => userID === user2.ID && orgID === user2.orgID,
      );

      expect(isFirstUserInResponse).to.be.true;
      expect(isSecondUserInResponse).to.be.true;
      await FeatureTogglesV2.disableToggles(["multiEntity"], body.orgID, ctx);
    });
    it("should return all user orgs by loginID", async () => {
      await FeatureTogglesV2.enableToggles(["multiEntity"], body.orgID, ctx);
      ctx.user = secondAdminWithMultiEntity;
      let response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body: { ...body, orgID: secondAdminWithMultiEntity.orgID },
      });
      expect(response.statusCode).to.equal(200);
      const user1 = response.body;

      ctx.user = firstAdminWithMultiEntity;
      response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).to.equal(200);
      const user2 = response.body;

      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}/orgs/private",
        pathParams: { userID: MULTI_ENTITY_EMAIL },
      });

      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.length).to.equal(2);

      const isFirstUserInResponse = response.body.some(
        ({ userID, orgID }) => userID === user1.ID && orgID === user1.orgID,
      );
      const isSecondUserInResponse = response.body.some(
        ({ userID, orgID }) => userID === user2.ID && orgID === user2.orgID,
      );

      expect(isFirstUserInResponse).to.be.true;
      expect(isSecondUserInResponse).to.be.true;
      await FeatureTogglesV2.disableToggles(["multiEntity"], body.orgID, ctx);
    });
  });

  describe("DELETE /users/v3.0/{userID}", function () {
    beforeEach(async () => {
      ctx.user = firstAdminWithMultiEntity;
      await addMockSnapshot({
        ...spenderBV,
        ID: "ID-User-1",
        orgID: firstAdminWithMultiEntity.orgID,
        loginID: MULTI_ENTITY_EMAIL,
      });
      await addMockSnapshot({
        ...spenderBV,
        ID: "ID-User-2",
        orgID: secondAdminWithMultiEntity.orgID,
        loginID: MULTI_ENTITY_EMAIL,
      });

      return () => {
        // clean up stubs/spies
        vi.restoreAllMocks();
      };
    });

    it("should not block the cognito record if user is exists in another org", async () => {
      const cognitoBlockSpy = vi.spyOn(Cognito, "blockUser");
      const cognitoUpdateSpy = vi.spyOn(Cognito, "updateUserOrgIDAndUserID");

      await callAPI({
        httpMethod: "DELETE",
        url: "/v3.0/{userID}",
        pathParams: { userID: "ID-User-1" },
      });

      expect(cognitoBlockSpy).not.toHaveBeenCalled();
      expect(cognitoUpdateSpy).toHaveBeenCalledOnce();

      const args = cognitoUpdateSpy.mock.calls?.[0];
      expect(args).to.exist;
      Expect.exists(args);
      // const { args } = cognitoUpdateSpy.getCall(0);
      const [, { username, newOrgID, newUserID }] = args;
      expect(username).to.equal("multi-entity@domain.domain");
      expect(newOrgID).to.equal("OTHERORG");
      expect(newUserID).to.equal("ID-User-2");
    });

    it("should block the cognito record if all users in another orgs are deactivated", async () => {
      const cognitoSpy = vi.spyOn(Cognito, "blockUser");
      await addEvent({
        orgID: firstAdminWithMultiEntity.orgID,
        eventType: "update",
        entityID: "ID-User-1",
        data: { archived: true },
      });

      ctx.user = secondAdminWithMultiEntity;
      const response = await callAPI({
        httpMethod: "DELETE",
        url: "/v3.0/{userID}",
        pathParams: { userID: "ID-User-2" },
      });
      expect(response.statusCode).to.equal(204);
      expect(cognitoSpy).toHaveBeenCalledOnce();
    });
  });
});
