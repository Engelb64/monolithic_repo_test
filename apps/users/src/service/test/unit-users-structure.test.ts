import * as _ from "lodash";
import { beforeEach, describe, expect, it } from "vitest";

import { RoleCode, UserAdapter } from "@core/common";
import { SanctionStatus } from "@core/common/src/interfaces/User";

import type { UserEventItem } from "../utils";
import { admin, allOrgCostCenters, callAPI, ctx, dynamoHelper, setup } from "./setup-unit-test";

const userData = {
  TEST_SPENDER_ID: null, // will be added after creation
  TEST_USER_NAME: "STRUCTURE TEST",
  TEST_USER_SURNAME: "USER LASTNAME",
  TEST_USER_LOGIN: "STRUCTURE_TEST_USER_LOGIN_ID@example.domain",
  TEST_USER_ORG: "959cda07-d971-4bbe-818a-916e6112c84c",
  TEST_USER_PWD: "Password123$",
  TEST_USER_EMAIL: "STRUCTURE_TEST_USER_EMAILADDRESS@example.domain",
  TEST_USER_ROLES: ["SP"],
  TEST_USER_BILLING_ADDRESS: {
    address: "main address",
    address2: "secondary address",
    city: "KHARKIV",
    state: "KH",
    postalCode: "61001",
    country: "USA",
  },
};

describe("Check user object structure", { timeout: 50000 }, () => {
  setup();

  describe("Check structure after user creation and update", () => {
    beforeEach(() => {
      //We must be admin to create a user.
      ctx.user = admin;
    });
    it("User create response should contains all required fields after creation", async () => {
      const body = {
        orgID: userData.TEST_USER_ORG,
        loginID: userData.TEST_USER_LOGIN,
        password: userData.TEST_USER_PWD,
        emailAddress: userData.TEST_USER_EMAIL,
        lastName: userData.TEST_USER_SURNAME,
        firstName: userData.TEST_USER_NAME,
        roles: userData.TEST_USER_ROLES,
        costCenterIDs: [allOrgCostCenters[0]!.ID, allOrgCostCenters[1]!.ID],
        defaultCostCenterID: allOrgCostCenters[0]!.ID,
        billingAddress: userData.TEST_USER_BILLING_ADDRESS,
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });
      expect(response.statusCode).toEqual(200);

      const {
        ID,
        cards,
        orgID,
        archived,
        emailAddress,
        emailVerified,
        emailStatus,
        firstName,
        lastName,
        loginID,
        billingAddress,
        roles,
        costCenters,
        defaultCostCenter,
        insightsViewerOf,
        loginRestricted,
        toggles,
        integrationInfo,
        createdAt,
        sanctionStatus,
        ...rest
      } = response.body;

      expect(ID).to.exist;
      // set user ID for further tests
      userData.TEST_SPENDER_ID = ID;
      expect(cards).to.exist;
      expect(orgID).to.exist;
      expect(orgID).toEqual(userData.TEST_USER_ORG);
      expect(archived).to.exist;
      expect(emailAddress).to.exist;
      expect(emailAddress).toEqual(userData.TEST_USER_EMAIL);
      expect(emailVerified).to.exist;
      expect(emailStatus).to.exist;
      expect(firstName).to.exist;
      expect(firstName).toEqual(userData.TEST_USER_NAME);
      expect(lastName).to.exist;
      expect(lastName).toEqual(userData.TEST_USER_SURNAME);
      expect(loginID).to.exist;
      expect(loginID).toEqual(userData.TEST_USER_LOGIN.toLowerCase());
      expect(billingAddress).to.exist;
      expect(_.isEqual(billingAddress, userData.TEST_USER_BILLING_ADDRESS)).to.be.true;
      expect(roles).to.exist;
      expect(_.isEqual(roles, userData.TEST_USER_ROLES)).to.be.true;
      expect(costCenters).to.exist;
      expect(
        _.some(costCenters, {
          ID: allOrgCostCenters[0]!.ID,
          name: allOrgCostCenters[0]!.name,
        }),
      ).to.be.true;
      expect(
        _.some(costCenters, {
          name: allOrgCostCenters[1]!.name,
          ID: allOrgCostCenters[1]!.ID,
        }),
      ).to.be.true;
      expect(costCenters.length).toEqual(2);
      expect(defaultCostCenter).to.exist;
      expect(
        _.isEqual(defaultCostCenter, {
          // @ts-expect-error TS2532
          ID: allOrgCostCenters[0].ID,
          // @ts-expect-error TS2532
          name: allOrgCostCenters[0].name,
        }),
      ).to.be.true;
      expect(insightsViewerOf).to.exist;
      expect(loginRestricted).to.exist;
      expect(toggles).to.exist;
      expect(integrationInfo).to.exist;
      expect(createdAt).to.exist;
      expect(sanctionStatus).toEqual(SanctionStatus.Screened);
      expect(rest).toEqual({ loginDecommissioned: false, permissions: [] });
    });

    it("GET /users/{userID} should contain all necessary fields", async () => {
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: userData.TEST_SPENDER_ID },
      });
      expect(response.statusCode).toEqual(200);

      const {
        ID,
        cards,
        orgID,
        archived,
        emailAddress,
        emailVerified,
        emailStatus,
        firstName,
        lastName,
        loginID,
        billingAddress,
        roles,
        costCenters,
        defaultCostCenter,
        insightsViewerOf,
        loginRestricted,
        toggles,
        delegateOf,
        travelArrangerOf,
        fullName,
        avatarBackgroundColor,
        defaultCostCenterID,
        defaultCostCenterName,
        defaultApproverID,
        defaultApproverName,
        key,
        timeStamp,
        featureFlags,
        integrationInfo,
        createdAt,
        sanctionStatus,
        ...rest
      } = response.body;
      expect(ID).to.exist;
      expect(orgID).toEqual(userData.TEST_USER_ORG);
      expect(emailAddress).toEqual(userData.TEST_USER_EMAIL);
      expect(loginID).toEqual(userData.TEST_USER_LOGIN.toLowerCase());
      expect(lastName).toEqual(userData.TEST_USER_SURNAME);
      expect(firstName).toEqual(userData.TEST_USER_NAME);
      expect(emailVerified).to.be.true;
      expect(emailStatus).toEqual("uncheck");
      expect(cards).to.exist;
      expect(billingAddress).to.exist;
      expect(_.isEqual(billingAddress, userData.TEST_USER_BILLING_ADDRESS)).to.be.true;
      expect(roles).to.exist;
      expect(_.isEqual(roles, userData.TEST_USER_ROLES)).to.be.true;
      expect(costCenters).to.exist;
      expect(
        _.some(costCenters, {
          ID: allOrgCostCenters[0]!.ID,
          name: allOrgCostCenters[0]!.name,
        }),
      ).to.be.true;
      expect(
        _.some(costCenters, {
          name: allOrgCostCenters[1]!.name,
          ID: allOrgCostCenters[1]!.ID,
        }),
      ).to.be.true;
      expect(costCenters.length).toEqual(2);
      expect(defaultCostCenter).to.exist;
      expect(
        _.isEqual(defaultCostCenter, {
          ID: allOrgCostCenters[0]!.ID,
          name: allOrgCostCenters[0]!.name,
        }),
      ).to.be.true;
      expect(insightsViewerOf).to.exist;
      expect(defaultCostCenterID).to.exist;
      expect(defaultCostCenterName).to.exist;
      expect(defaultApproverID).to.be.undefined;
      expect(defaultApproverName).toEqual("!");
      expect(fullName).to.exist;
      expect(loginRestricted).to.be.false;
      expect(toggles).to.exist;
      expect(delegateOf).to.be.null;
      expect(travelArrangerOf).to.be.null;
      expect(avatarBackgroundColor).to.exist;
      expect(featureFlags).to.exist;
      expect(integrationInfo).to.exist;
      expect(createdAt).to.exist;
      expect(sanctionStatus).toEqual(SanctionStatus.Screened);
      expect(rest).toEqual({ loginDecommissioned: false, permissions: [] });
    });

    it("User DB record should contains all required fields after creation", async () => {
      const dbClient = dynamoHelper.DBClientFactory();
      dbClient.setCtx(ctx);
      // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents
      const allUsers = await dbClient.read<UserEventItem | any>("UsersMapping");
      expect(userData.TEST_SPENDER_ID).not.to.be.null;
      const userObject = allUsers.find(({ key }) => key === userData.TEST_SPENDER_ID);
      const {
        orgID: orgIDRoot,
        loginID: loginIDRoot,
        timeStamp: timeStampRoot,
        key: keyRoot,
        ID: IDRoot,
        cards: cardsRoot,
        archived: archivedRoot,
        emailAddress: emailAddressRoot,
        emailVerified: emailVerifiedRoot,
        emailStatus: emailStatusRoot,
        firstName: firstNameRoot,
        lastName: lastNameRoot,
        billingAddress: billingAddressRoot,
        roles: rolesRoot,
        costCenters: costCentersRoot,
        defaultCostCenter: defaultCostCenterRoot,
        defaultCostCenterID: defaultCostCenterIDRoot,
        defaultCostCenterName: defaultCostCenterNameRoot,
        defaultApproverID: defaultApproverIDRoot,
        defaultApproverName: defaultApproverNameRoot,
        fullName: fullNameRoot,
        insightsViewerOf: insightsViewerOfRoot,
        loginRestricted: loginRestrictedRoot,
        toggles: togglesRoot,
        integrationInfo: integrationInfoRoot,
        createdAt: createdAtRoot,
        sanctionStatus: sanctionStatusRoot,
        ...rootRest
      } = userObject;
      expect(keyRoot).toEqual(userData.TEST_SPENDER_ID);
      expect(timeStampRoot).to.exist;
      expect(orgIDRoot).to.exist;
      expect(orgIDRoot).toEqual(userData.TEST_USER_ORG);
      expect(loginIDRoot).to.exist;
      expect(loginIDRoot).toEqual(userData.TEST_USER_LOGIN.toLowerCase());
      expect(IDRoot).toEqual(userData.TEST_SPENDER_ID);
      expect(cardsRoot).to.exist;
      expect(archivedRoot).to.exist;
      expect(emailAddressRoot).to.exist;
      expect(emailAddressRoot).toEqual(userData.TEST_USER_EMAIL);
      expect(emailVerifiedRoot).to.exist;
      expect(emailStatusRoot).to.exist;
      expect(firstNameRoot).to.exist;
      expect(firstNameRoot).toEqual(userData.TEST_USER_NAME);
      expect(lastNameRoot).to.exist;
      expect(lastNameRoot).toEqual(userData.TEST_USER_SURNAME);
      expect(billingAddressRoot).to.exist;
      expect(_.isEqual(billingAddressRoot, userData.TEST_USER_BILLING_ADDRESS)).to.be.true;
      expect(rolesRoot).to.exist;
      expect(_.isEqual(rolesRoot, userData.TEST_USER_ROLES)).to.be.true;
      expect(costCentersRoot).to.exist;
      expect(
        _.some(costCentersRoot, {
          ID: allOrgCostCenters[0]!.ID,
          name: allOrgCostCenters[0]!.name,
        }),
      ).to.be.true;
      expect(
        _.some(costCentersRoot, {
          name: allOrgCostCenters[1]!.name,
          ID: allOrgCostCenters[1]!.ID,
        }),
      ).to.be.true;
      expect(defaultCostCenterRoot).to.exist;
      expect(
        _.isEqual(defaultCostCenterRoot, {
          ID: allOrgCostCenters[0]!.ID,
          name: allOrgCostCenters[0]!.name,
        }),
      ).to.be.true;
      expect(insightsViewerOfRoot).to.exist;
      expect(loginRestrictedRoot).to.exist;
      expect(togglesRoot).to.exist;
      expect(defaultCostCenterIDRoot).to.exist;
      expect(defaultCostCenterNameRoot).to.exist;
      expect(defaultApproverIDRoot).to.be.undefined;
      expect(defaultApproverNameRoot).toEqual("!");
      expect(fullNameRoot).to.exist;
      expect(integrationInfoRoot).to.exist;
      expect(createdAtRoot).to.exist;
      expect(sanctionStatusRoot).toEqual(SanctionStatus.Screened);
      expect(rootRest).toEqual({ loginDecommissioned: false, permissions: [] });
    });

    it("User DB record should contains all required fields after updating", async () => {
      const body = {
        firstName: "I am",
        lastName: "Groot",
        roles: [RoleCode.SP, RoleCode.traveler],
        // @ts-expect-error TS2532
        defaultCostCenterID: allOrgCostCenters[1].ID,
        customExtraField: "custom string",
      };
      expect(userData.TEST_SPENDER_ID).not.to.be.null;

      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{userID}",
        pathParams: { userID: userData.TEST_SPENDER_ID },
        body,
      });
      expect(response.statusCode).toEqual(204);

      const dbClient = dynamoHelper.DBClientFactory();
      dbClient.setCtx(ctx);
      // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents
      const allUsers = await dbClient.read<UserEventItem | any>("UsersMapping");
      expect(userData.TEST_SPENDER_ID).not.to.be.null;
      const userObject = allUsers.find(({ key }) => key === userData.TEST_SPENDER_ID);
      const {
        orgID: orgIDRoot,
        loginID: loginIDRoot,
        timeStamp: timeStampRoot,
        key: keyRoot,
        ID: IDRoot,
        cards: cardsRoot,
        archived: archivedRoot,
        emailAddress: emailAddressRoot,
        emailVerified: emailVerifiedRoot,
        emailStatus: emailStatusRoot,
        firstName: firstNameRoot,
        lastName: lastNameRoot,
        billingAddress: billingAddressRoot,
        roles: rolesRoot,
        costCenters: costCentersRoot,
        defaultCostCenter: defaultCostCenterRoot,
        insightsViewerOf: insightsViewerOfRoot,
        loginRestricted: loginRestrictedRoot,
        toggles: togglesRoot,
        fullName: fullNameRoot,
        defaultCostCenterID: defaultCostCenterIDRoot,
        defaultCostCenterName: defaultCostCenterNameRoot,
        defaultApproverID: defaultApproverIDRoot,
        defaultApproverName: defaultApproverNameRoot,
        integrationInfo: integrationInfoRoot,
        createdAt: createdAtRoot,
        sanctionStatus: sanctionStatusRoot,
        ...rootRest
      } = userObject;
      expect(keyRoot).toEqual(userData.TEST_SPENDER_ID);
      expect(timeStampRoot).to.exist;
      expect(orgIDRoot).to.exist;
      expect(orgIDRoot).toEqual(userData.TEST_USER_ORG);
      expect(loginIDRoot).to.exist;
      expect(loginIDRoot).toEqual(userData.TEST_USER_LOGIN.toLowerCase());
      expect(IDRoot).toEqual(userData.TEST_SPENDER_ID);
      expect(cardsRoot).to.exist;
      expect(archivedRoot).to.exist;
      expect(emailAddressRoot).to.exist;
      expect(emailAddressRoot).toEqual(userData.TEST_USER_EMAIL);
      expect(emailVerifiedRoot).to.exist;
      expect(emailStatusRoot).to.exist;
      expect(firstNameRoot).to.exist;
      expect(firstNameRoot).toEqual(userData.TEST_USER_NAME);
      expect(lastNameRoot).to.exist;
      expect(lastNameRoot).toEqual(userData.TEST_USER_SURNAME);
      expect(billingAddressRoot).to.exist;
      expect(_.isEqual(billingAddressRoot, userData.TEST_USER_BILLING_ADDRESS)).to.be.true;
      expect(rolesRoot).to.exist;
      expect(_.isEqual(rolesRoot, userData.TEST_USER_ROLES)).to.be.true;
      expect(costCentersRoot).to.exist;
      expect(integrationInfoRoot).to.exist;
      expect(
        _.some(costCentersRoot, {
          ID: allOrgCostCenters[0]!.ID,
          name: allOrgCostCenters[0]!.name,
        }),
      ).to.be.true;
      expect(
        _.some(costCentersRoot, {
          name: allOrgCostCenters[1]!.name,
          ID: allOrgCostCenters[1]!.ID,
        }),
      ).to.be.true;
      expect(defaultCostCenterRoot).to.exist;
      expect(
        _.isEqual(defaultCostCenterRoot, {
          ID: allOrgCostCenters[0]!.ID,
          name: allOrgCostCenters[0]!.name,
        }),
      ).to.be.true;
      expect(insightsViewerOfRoot).to.exist;
      expect(loginRestrictedRoot).to.exist;
      expect(togglesRoot).to.exist;
      expect(defaultCostCenterIDRoot).to.exist;
      expect(defaultCostCenterNameRoot).to.exist;
      expect(defaultApproverIDRoot).to.be.undefined;
      expect(defaultApproverNameRoot).toEqual("!");
      expect(fullNameRoot).to.exist;
      expect(createdAtRoot).to.exist;
      expect(sanctionStatusRoot).toEqual(SanctionStatus.Screened);
      expect(rootRest).toEqual({ loginDecommissioned: false, permissions: [] });
    });

    it("User DB record should contains all required fields after transformUser", async () => {
      const dbClient = dynamoHelper.DBClientFactory();
      dbClient.setCtx(ctx);
      // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents
      const allUsers = await dbClient.read<UserEventItem | any>("UsersMapping");
      expect(userData.TEST_SPENDER_ID).not.to.be.null;
      let userObject = allUsers.find(({ key }) => key === userData.TEST_SPENDER_ID);
      userObject = UserAdapter.transformUser(userObject);
      expect(userObject.data).not.to.exist;
      userObject = UserAdapter.transformRecord(userObject);

      const {
        orgID: orgIDRoot,
        loginID: loginIDRoot,
        timeStamp: timeStampRoot,
        key: keyRoot,
        ID: IDRoot,
        cards: cardsRoot,
        archived: archivedRoot,
        emailAddress: emailAddressRoot,
        emailVerified: emailVerifiedRoot,
        emailStatus: emailStatusRoot,
        firstName: firstNameRoot,
        lastName: lastNameRoot,
        billingAddress: billingAddressRoot,
        roles: rolesRoot,
        costCenters: costCentersRoot,
        defaultCostCenter: defaultCostCenterRoot,
        insightsViewerOf: insightsViewerOfRoot,
        loginRestricted: loginRestrictedRoot,
        toggles: togglesRoot,
        fullName: fullNameRoot,
        defaultCostCenterID: defaultCostCenterIDRoot,
        defaultCostCenterName: defaultCostCenterNameRoot,
        defaultApproverID: defaultApproverIDRoot,
        defaultApproverName: defaultApproverNameRoot,
        integrationInfo: integrationInfoRoot,
        createdAt: createdAtRoot,
        sanctionStatus: sanctionStatusRoot,
        ...rootRest
      } = userObject;
      expect(keyRoot).toEqual(userData.TEST_SPENDER_ID);
      expect(timeStampRoot).to.exist;
      expect(orgIDRoot).to.exist;
      expect(orgIDRoot).toEqual(userData.TEST_USER_ORG);
      expect(loginIDRoot).to.exist;
      expect(loginIDRoot).toEqual(userData.TEST_USER_LOGIN.toLowerCase());
      expect(IDRoot).toEqual(userData.TEST_SPENDER_ID);
      expect(cardsRoot).to.exist;
      expect(archivedRoot).to.exist;
      expect(emailAddressRoot).to.exist;
      expect(emailAddressRoot).toEqual(userData.TEST_USER_EMAIL);
      expect(emailVerifiedRoot).to.exist;
      expect(emailStatusRoot).to.exist;
      expect(firstNameRoot).to.exist;
      expect(firstNameRoot).toEqual(userData.TEST_USER_NAME);
      expect(lastNameRoot).to.exist;
      expect(lastNameRoot).toEqual(userData.TEST_USER_SURNAME);
      expect(billingAddressRoot).to.exist;
      expect(_.isEqual(billingAddressRoot, userData.TEST_USER_BILLING_ADDRESS)).to.be.true;
      expect(rolesRoot).to.exist;
      expect(_.isEqual(rolesRoot, userData.TEST_USER_ROLES)).to.be.true;
      expect(costCentersRoot).to.exist;
      expect(
        _.some(costCentersRoot, {
          ID: allOrgCostCenters[0]!.ID,
          name: allOrgCostCenters[0]!.name,
        }),
      ).to.be.true;
      expect(
        _.some(costCentersRoot, {
          name: allOrgCostCenters[1]!.name,
          ID: allOrgCostCenters[1]!.ID,
        }),
      ).to.be.true;
      expect(defaultCostCenterRoot).to.exist;
      expect(
        _.isEqual(defaultCostCenterRoot, {
          ID: allOrgCostCenters[0]!.ID,
          name: allOrgCostCenters[0]!.name,
        }),
      ).to.be.true;
      expect(insightsViewerOfRoot).to.exist;
      expect(loginRestrictedRoot).to.exist;
      expect(togglesRoot).to.exist;
      expect(defaultCostCenterIDRoot).to.exist;
      expect(defaultCostCenterNameRoot).to.exist;
      expect(defaultApproverIDRoot).to.be.undefined;
      expect(defaultApproverNameRoot).toEqual("!");
      expect(fullNameRoot).to.exist;
      expect(integrationInfoRoot).to.exist;
      expect(createdAtRoot).to.exist;
      expect(sanctionStatusRoot).toEqual(SanctionStatus.Screened);
      expect(rootRest).toEqual({ loginDecommissioned: false, permissions: [] });
    });
  });
});
