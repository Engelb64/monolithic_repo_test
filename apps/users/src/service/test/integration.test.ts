import _ from "lodash";
import moment from "moment";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type ICostCenter } from "@core/center-sdk";
import {
  RoleCode,
  Utils,
  type IPaginatedResponse,
  type IUser,
  type IUserExternal,
} from "@core/common";
import * as Test from "@core/test-utils";
import { Expect } from "@core/test-utils";
import { authTestUser, TestCredentials, type TTestAuth } from "@core/test-utils/src/Credentials";
import { OAuth } from "@core/test-utils/src/OAuth";

import { Cognito, MINIMUM_PASSWORD_LENGTH } from "../cognito";
import type { IUserCostCenters } from "../utils/types";
import { CognitoMock } from "./setup-unit-test";
import { TestUserName } from "./TestUserName";

const environment = "stage";
const ctx = Test.Mocks.getMockContext({
  service: "users-integration-tests",
  useLogger: true,
  params: { IsIntegrationTest: true },
  overrideEnv: environment,
});

const interCallDelay = 3000;
const testTimeout = 60_000;

type User = TTestAuth & {
  cards: any[];
};

const CHARACTER_LIMIT = {
  firstName: 15,
  lastName: 20,
} as const;

let newUserID: string;
let newUserLogin: string;
const newUserPassword = "Passwordpassword_1!";

function uniqueRandomInts(upperLimit) {
  const possibleNumbers = _.range(upperLimit + 1);
  const shuffled = _.shuffle(possibleNumbers);
  return shuffled.join("");
}

async function apiCallWithTestAndRetry(checkResponse: () => Promise<boolean>): Promise<boolean> {
  const maxRetry = 5;
  let isAsExpected = false;

  const startTime = Date.now();
  for (let retryCount = 0; retryCount < maxRetry; retryCount++) {
    isAsExpected = await checkResponse();

    if (isAsExpected) {
      break;
    }

    const delay = retryCount + 1;
    const jitter = _.random(0.1, 2);
    const waitTime = (delay + jitter) * 1000;
    console.log(`retry ${retryCount} wait ${waitTime}`);
    await Utils.wait(waitTime);
  }

  if (!isAsExpected) {
    const diff = moment.duration(Date.now() - startTime);
    const ms = diff.asMilliseconds();
    throw new Error(`Giving up on calling endpoint after ${ms} ms`);
  }

  return isAsExpected;
}

const verifyCards = (cards: any[]) => {
  _.forEach(cards, (card) => {
    //Test.expectProtectedUUID(card.ID);
    expect(card.status).to.not.exist;
    expect(card.deviceID).to.not.exist;
    Expect.validContextSchema(card, ctx, "ProfileCard");
  });
};

const fetchDetailsForUser = async (testUser: User) => {
  const details = await Test.Users.getByLoginID(
    environment,
    "v3.0",
    testUser.loginID,
    testUser.accessToken,
  );
  expect(details.loginID).to.equal(testUser.loginID);
  return details;
};

type TTestUsersConfig = {
  financeManager: User;
  multiEntity: User;
  multiEntity2: User;
  nonMultiEntity: User;
  root: User;
  spender: User;
  spender2: User;
};

describe("Users integration tests", { timeout: testTimeout, retry: 2 }, () => {
  let testUsers: TTestUsersConfig;

  beforeAll(async () => {
    const getTestUser = async (credentialName: string): Promise<User> => {
      const testUser = await authTestUser(ctx, credentialName);
      return { ...testUser, cards: [] };
    };

    const results = await Promise.allSettled([
      getTestUser(TestCredentials.CR.CR),
      getTestUser(TestCredentials.v3test.FM),
      getTestUser(TestCredentials.v3test.SP3),
      getTestUser(TestCredentials.v3test.SP2),
      getTestUser(TestCredentials.multientity.FM1),
      getTestUser(TestCredentials.multientity.FM2),
      getTestUser(TestCredentials.travel.TM),
    ]);

    const [root, financeManager, spender, spender2, multiEntity, multiEntity2, nonMultiEntity] =
      results.map((res) => {
        if (res.status === "fulfilled") return res.value;
        console.log(res);
        return null;
      });

    testUsers = {
      root: root || ({} as User),
      financeManager: financeManager || ({} as User),
      spender: spender || ({} as User),
      spender2: spender2 || ({} as User),
      multiEntity: multiEntity || ({} as User),
      multiEntity2: multiEntity2 || ({} as User),
      nonMultiEntity: nonMultiEntity || ({} as User),
    };
  }, testTimeout);

  describe("GET /users/v3.0/{ID}", { timeout: testTimeout }, () => {
    it("should succeed when FM gets profile", async () => {
      const user = testUsers.spender;
      const fmUser = testUsers.financeManager;

      const client = new Test.Users(environment, "v3.0", fmUser.accessToken);
      const response = await client.get(user.userID);
      Expect.axiosSuccess<IUserExternal>(response);
      const body = response.data;

      // should be a spender
      expect(body.roles.includes(RoleCode.SP)).to.be.true;

      // "test-login-cjy0i1bo@v3test.domain"
      //expect(body.loginID).to.equal(user.loginID);
      //expect(body.loginID.indexOf("v3test.domain") > 0).to.be.true;
      expect(body.firstName.includes("first") || body.firstName.includes("Spender")).to.be.true;
      //expect(body.lastName).to.equal("Jane");

      testUsers.spender.orgID = body.orgID;
      verifyCards(user.cards);
    });

    it("should succeed when a user gets their own profile", async () => {
      const user = await Test.Users.getByID(
        environment,
        "v3.0",
        testUsers.spender.userID,
        testUsers.spender.accessToken,
      );

      // should be a spender
      expect(user.roles).to.contain(RoleCode.SP);
      expect(user.loginID).to.equal(testUsers.spender.loginID);
      expect(user.orgID).to.equal(testUsers.spender.orgID);

      verifyCards(user.cards);
    });
  });

  describe("GET /users/v3.0/me", { timeout: testTimeout }, () => {
    it("should succeed when called by a FM", async () => {
      const user = testUsers.financeManager;

      const body = await Test.Users.getMe(environment, "v3.0", user.accessToken);
      expect(body.roles).to.contain(RoleCode.FM);
      //expect(body.loginID).to.equal(testUsers.financeManager.loginID);
      expect(body.orgID).to.equal(testUsers.spender.orgID);
      expect(body.orgID).to.equal(testUsers.financeManager.orgID);

      //Remember the user ID for use in later tests.
      verifyCards(user.cards);
    });

    it("should succeed when called by a spender", async () => {
      const user = testUsers.spender;

      const body = await Test.Users.getMe(environment, "v3.0", user.accessToken);
      //expect(body.loginID).to.equal(testUsers.spender.loginID);
      expect(body.roles).to.contain(RoleCode.SP);
      expect(body.ID).to.equal(user.userID);

      //Remember the user ID for use in later tests.
      verifyCards(user.cards);
    });
  });

  describe("GET /users/v3.0?loginid={loginID}", { timeout: testTimeout }, () => {
    it("should return info about the specified user", async () => {
      const user = testUsers.spender;

      //Now get the user by the login ID we got above.
      const client = new Test.Users(environment, "v3.0", testUsers.root.accessToken);
      const response = await client.getByLoginID(user.loginID, user.orgID);
      Expect.axiosSuccess<IUserExternal>(response);
      const body = response.data;

      //expect(body.loginID).to.equal(user.loginID);
      //expect(body.firstName).to.equal("Spender");
      //expect(body.lastName).to.equal("Jane");
      expect(body.roles.includes(RoleCode.SP)).to.be.true;

      verifyCards(body.cards);

      //retrievedSpender = body;		// for PUT test
    });

    it("should return 404 when user with an invalid login ID doesn't exist", async () => {
      const client = new Test.Users(environment, "v3.0", testUsers.root.accessToken);
      const response = await client.getByLoginID("john.doe@xyz.domain", testUsers.spender.orgID);
      Expect.axiosResponse(response, 404);
    });

    it("should return 404 when user requests user by login ID not from their own Org", async () => {
      const otherOrgUserLoginID = "fm@michael.xyz";
      const client = new Test.Users(environment, "v3.0", testUsers.financeManager.accessToken);
      const response = await client.getByLoginID(otherOrgUserLoginID);
      Expect.axiosResponse(response, 404);
    });

    it("should succeed when FM gets spender", async () => {
      const user = testUsers.spender;
      const caller = testUsers.financeManager;

      const client = new Test.Users(environment, "v3.0", caller.accessToken);
      const response = await client.getByLoginID(user.loginID);
      Expect.axiosSuccess<IUserExternal>(response);

      expect(response.data.roles).to.include(RoleCode.SP);
      //expect(response.data.loginID).to.equal(user.loginID);
      //expect(response.data.firstName).to.equal("Spender");
      //expect(response.data.lastName).to.equal("Jane");

      verifyCards(response.data.cards);
    });
  });

  describe("POST /users/v3.0", () => {
    let retrievedSpender: IUserExternal;
    it("should return info about the specified user", async () => {
      const user = testUsers.spender;

      //Now get the user by the login ID we got above.
      const client = new Test.Users(environment, "v3.0", testUsers.root.accessToken);
      const response = await client.getByLoginID(user.loginID, user.orgID);
      Expect.axiosSuccess<IUserExternal>(response);
      retrievedSpender = response.data; // for PUT test

      expect(retrievedSpender.loginID).to.equal(user.loginID);
      expect(retrievedSpender.firstName).to.equal("Spender");
      //expect(retrievedSpender.lastName).to.equal("Jane");

      verifyCards(retrievedSpender.cards);
    });

    it("should fail with weak password", async () => {
      const caller = testUsers.financeManager;
      const user = retrievedSpender;
      const domain = user.loginID.slice(Math.max(0, user.loginID.indexOf("@") + 1));
      const defaultCostCenter = user.costCenters?.[0]?.ID ?? "";

      const newUserUnique = TestUserName.getName(domain);
      newUserLogin = newUserUnique.loginID;
      const client = new Test.Users(environment, "v3.0", caller.accessToken);
      const response = await client.createUser(
        user.orgID,
        newUserUnique.firstName,
        newUserUnique.lastName,
        newUserLogin,
        defaultCostCenter,
        [defaultCostCenter],
        {
          address1: "address1",
          address2: "address2",
          city: "city",
          state: "HI",
          postalCode: "HOHOHO",
          country: "USA",
        },
        "12345",
      ); // weak password
      Expect.axiosResponse(response, 400);
      expect(
        response.data.errorMessage.includes(
          `The password must be at least ${MINIMUM_PASSWORD_LENGTH} characters long`,
        ),
      );
    });

    it("should create a new user", async () => {
      const caller = testUsers.financeManager;
      const user = retrievedSpender;
      const domain = user.loginID.slice(Math.max(0, user.loginID.indexOf("@") + 1));
      // @ts-expect-error TS18048
      const defaultCostCenter = user.costCenters[0].ID;

      const newUserUnique = TestUserName.getName(domain);
      newUserLogin = newUserUnique.loginID;
      const client = new Test.Users(environment, "v3.0", caller.accessToken);
      const response = await client.createUser(
        user.orgID,
        newUserUnique.firstName,
        newUserUnique.lastName,
        newUserLogin,
        defaultCostCenter,
        [defaultCostCenter],
        {
          address1: "address1",
          address2: "address2",
          city: "city",
          state: "HI",
          postalCode: "HOHOHO",
          country: "USA",
        },
        newUserPassword,
      );
      Expect.axiosSuccess<{ ID: string }>(response);

      newUserID = response.data.ID;
      expect(newUserID).to.exist;

      const res = await client.getByLoginID(newUserLogin);
      Expect.axiosSuccess<IUser>(res);
      const byLoginIDBody = res.data;

      expect(byLoginIDBody.loginID).to.equal(newUserLogin);
      Expect.exists(byLoginIDBody.defaultCostCenter);
      expect(byLoginIDBody.defaultCostCenter.ID).to.equal(defaultCostCenter);
      Expect.exists(byLoginIDBody.costCenters);
      expect(byLoginIDBody.costCenters.length).to.equal(1);
      expect(byLoginIDBody.costCenters[0]!.ID).to.equal(defaultCostCenter);

      const response2 = await client.delete(newUserID);
      Expect.axiosNoContent(response2);
    });

    it("should fail if user already exists", async () => {
      const caller = testUsers.financeManager;
      const user = retrievedSpender;
      // @ts-expect-error TS18048
      const defaultCostCenter = user.costCenters[0].ID;

      const client = new Test.Users(environment, "v3.0", caller.accessToken);
      const response = await client.createUser(
        user.orgID,
        "first",
        "last-name",
        newUserLogin,
        defaultCostCenter,
        [defaultCostCenter],
        {
          address1: "address1",
          address2: "address2",
          city: "city",
          state: "HI",
          postalCode: "HOHOHO",
          country: "USA",
        },
      );
      Expect.axiosResponse(response, 400);
      expect(response?.data.errorMessage).to.equal(
        `Invalid request. User with loginID "${newUserLogin}" already exists.`,
      );
    });

    it(`should fail if first name exceeds ${CHARACTER_LIMIT.firstName} characters`, async () => {
      const caller = testUsers.financeManager;
      const user = retrievedSpender;
      const domain = user.loginID.slice(Math.max(0, user.loginID.indexOf("@") + 1));
      // @ts-expect-error TS18048
      const defaultCostCenter = user.costCenters[0].ID;

      const newUserUnique = TestUserName.getName(domain);
      const { loginID, firstName, lastName } = newUserUnique;
      const client = new Test.Users(environment, "v3.0", caller.accessToken);
      const response = await client.createUser(
        user.orgID,
        `${firstName} ThisShouldFail`,
        lastName,
        loginID,
        defaultCostCenter,
        [defaultCostCenter],
        {
          address1: "address1",
          address2: "address2",
          city: "city",
          state: "HI",
          postalCode: "HOHOHO",
          country: "USA",
        },
      );
      expect(response?.status).to.equal(400);
      expect(response?.data.errorMessage).to.equal(
        `Invalid request. First name character limit exceeded ${CHARACTER_LIMIT.firstName}`,
      );
    });

    it(`should fail if last name exceeds ${CHARACTER_LIMIT.lastName} characters`, async () => {
      const caller = testUsers.financeManager;
      const user = retrievedSpender;
      const domain = user.loginID.slice(user.loginID.indexOf("@") + 1);
      // @ts-expect-error TS18048
      const defaultCostCenter = user.costCenters[0].ID;

      const newUserUnique = TestUserName.getName(domain);
      const { loginID, firstName, lastName } = newUserUnique;
      const client = new Test.Users(environment, "v3.0", caller.accessToken);
      const response = await client.createUser(
        user.orgID,
        firstName,
        `${lastName} ThisShouldFail`,
        loginID,
        defaultCostCenter,
        [defaultCostCenter],
        {
          address1: "address1",
          address2: "address2",
          city: "city",
          state: "HI",
          postalCode: "HOHOHO",
          country: "USA",
        },
      );
      Expect.axiosResponse(response, 400);
      expect(response?.data.errorMessage).to.equal(
        `Invalid request. Last name character limit exceeded ${CHARACTER_LIMIT.lastName}`,
      );
    });

    it("should create a new user with 'insightsViewer' role", async () => {
      const caller = testUsers.financeManager;
      const user = retrievedSpender;
      const domain = user.loginID.slice(Math.max(0, user.loginID.indexOf("@") + 1));
      // @ts-expect-error TS18048
      const defaultCostCenter = user.costCenters[0].ID;

      const newUserUnique = TestUserName.getName(domain);
      const { loginID, firstName, lastName } = newUserUnique;
      const client = new Test.Users(environment, "v3.0", caller.accessToken);
      const response = await client.createUserWithRoles(
        user.orgID,
        firstName,
        lastName,
        loginID,
        defaultCostCenter,
        [defaultCostCenter],
        [RoleCode.SP, RoleCode.insightsViewer],
        { costCenterIDs: [defaultCostCenter] },
        {
          address1: "address1",
          address2: "address2",
          city: "city",
          state: "HI",
          postalCode: "HOHOHO",
          country: "USA",
        },
      );
      Expect.axiosSuccess<{ ID: string }>(response);

      const { ID } = response.data;
      expect(ID).to.exist;

      const res = await client.getByLoginID(loginID);

      Expect.axiosSuccess<IUserExternal>(res);
      const byLoginIDBody = res.data;

      expect(byLoginIDBody.loginID).to.equal(loginID);
      expect(byLoginIDBody.roles).to.include(RoleCode.insightsViewer);
      Expect.exists(byLoginIDBody.insightsViewerOf);
      Expect.exists((byLoginIDBody.insightsViewerOf as unknown as any).costCenters);
      expect((byLoginIDBody.insightsViewerOf as unknown as any).costCenters[0].ID).to.equal(
        defaultCostCenter,
      );
      const response2 = await client.delete(ID);
      Expect.axiosNoContent(response2);
    });
  });

  describe("PUT /users/v3.0/{ID}", { sequential: true }, () => {
    let retrievedSpender: IUserExternal;
    let fmRetrievedSpender: IUserExternal;

    beforeAll(async () => {
      Expect.exists(testUsers.spender, "spender credentials should exist");
      const user = testUsers.spender;

      const meBody = await Test.Users.getMe(environment, "v3.0", user.accessToken);
      expect(user.userID).to.equal(meBody.ID);
      retrievedSpender = meBody;
    }, testTimeout);

    it("should return info about the specified user", async () => {
      const user = testUsers.spender;
      const caller = testUsers.financeManager;

      const body = await Test.Users.getByLoginID(
        environment,
        "v3.0",
        user.loginID,
        caller.accessToken,
      );

      expect(body.loginID).to.equal(user.loginID);
      expect(body.ID).to.equal(user.userID);
      // expect(body.firstName).to.equal("Spender");
      // expect(body.lastName).to.equal("Jane");

      verifyCards(body.cards);
      fmRetrievedSpender = body;
      fmRetrievedSpender.roles = [RoleCode.SP]; // start with known good state
    });

    it("should set user phone number (put test 0)", { skip: true }, async () => {
      const modified: IUserExternal = structuredClone(fmRetrievedSpender);
      const phoneNumber = uniqueRandomInts(10).slice(0, 10);
      modified.phone = phoneNumber;

      const user = testUsers.spender;
      const caller = testUsers.financeManager;

      // RESTORE TO KNOWN STATE AS LATER TESTS RELY ON THIS
      delete modified.insightsViewerOf;

      const updateRequest = {
        method: "PUT",
        url: `/users/v3.0/${modified.ID}?pt=0`,
        data: modified,
      };

      const response = await Test.callAPI<void>(environment, caller.accessToken, updateRequest);
      Expect.axiosNoContent(response);

      let updatedUser: IUserExternal;
      await apiCallWithTestAndRetry(async (): Promise<boolean> => {
        updatedUser = await Test.Users.getByID(
          environment,
          "v3.0",
          modified.ID,
          caller.accessToken,
        );
        return updatedUser.phone == phoneNumber;
      });

      Expect.exists(updatedUser!);
      expect(updatedUser.loginID).to.equal(user.loginID);
      expect(updatedUser.firstName).to.equal("Spender");
      expect(updatedUser.phone).to.equal(phoneNumber);
    });

    it("should set cost center and default cost center (put test 1)", async () => {
      const spender = fmRetrievedSpender;

      // get CCs and root
      const ccAPI = new Test.CostCenters(environment, "v3.0", testUsers.financeManager.accessToken);
      let costCentersResponse = await ccAPI.getCostCenters();
      let costCenters = costCentersResponse?.data as ICostCenter[];
      const rootID: string = costCenters.find((costCenter) => !costCenter.parentID)!.ID;
      // create new CC
      const newCostCenterName = `IntegrationTestUserCC-${Utils.newID()}`;
      await ccAPI.create(newCostCenterName, null, rootID);
      costCentersResponse = await ccAPI.getCostCenters();
      costCenters = costCentersResponse?.data as ICostCenter[];
      const costCenterIDs = costCenters.map((costCenterObject) => costCenterObject.ID);

      const modified: any = {};
      const userCostCenters = spender.costCenters ?? [];
      const userCostCenterIDs: string[] = userCostCenters.map(
        (costCenterObject) => costCenterObject.ID,
      );

      // find a CC that this user is not a member of
      const notMemberYet: string[] = _.difference(costCenterIDs, userCostCenterIDs);
      const [firstNotMemberYet] = notMemberYet;
      modified.costCenterIDs = [firstNotMemberYet];
      modified.defaultCostCenterID = firstNotMemberYet;

      const caller = testUsers.financeManager;
      const updateRequest = {
        method: "PUT",
        url: `/users/v3.0/${spender.ID}?pt=1`,
        data: modified,
      };

      await Test.callAPI<void>(environment, caller.accessToken, updateRequest);

      // verify cost center updated as expected
      let updatedUser: IUserExternal;

      await apiCallWithTestAndRetry(async (): Promise<boolean> => {
        updatedUser = await Test.Users.getByID(
          environment,
          "v3.0",
          spender.ID,
          caller.accessToken,
          spender.orgID,
        );
        return updatedUser.defaultCostCenter?.ID == modified.defaultCostCenterID;
      });
      Expect.exists(updatedUser!);
      expect(updatedUser.loginID).to.equal(spender.loginID);
      expect(updatedUser.firstName).to.equal("Spender");

      expect(updatedUser.defaultCostCenter?.ID).to.equal(modified.defaultCostCenterID);
      expect(updatedUser.costCenters).to.have.lengthOf(1);
      expect(updatedUser.costCenters![0]!.ID).to.equal(modified.defaultCostCenterID);
    });

    it("should add cost center", async () => {
      const spender = fmRetrievedSpender;

      const ccAPI = new Test.CostCenters(environment, "v3.0", testUsers.financeManager.accessToken);
      const costCentersResponse = await ccAPI.getCostCenters();
      const costCenters = costCentersResponse?.data as ICostCenter[];
      const costCenterIDs = costCenters.map((costCenterObject) => costCenterObject.ID);

      const modified: any = {};
      const userCostCenters = spender.costCenters ?? [];
      const userCostCenterIDs: string[] = userCostCenters.map(
        (costCenterObject) => costCenterObject.ID,
      );

      // find a CC that this user is not a member of
      const notMemberYet: string[] = _.difference(costCenterIDs, userCostCenterIDs);

      modified.costCenterIDs = [...userCostCenterIDs, notMemberYet[0]];

      const caller = testUsers.financeManager;
      const updateRequest = {
        method: "PUT",
        url: `/users/v3.0/${spender.ID}`,
        data: modified,
      };

      await Test.callAPI<void>(environment, caller.accessToken, updateRequest);

      // verify cost center updated as expected
      let updatedUser: IUserExternal;

      await apiCallWithTestAndRetry(async (): Promise<boolean> => {
        updatedUser = await Test.Users.getByID(environment, "v3.0", spender.ID, caller.accessToken);
        return updatedUser.costCenters?.length == modified.costCenterIDs.length;
      });

      Expect.exists(updatedUser!);
      expect(updatedUser.loginID).to.equal(spender.loginID);
      expect(updatedUser.firstName).to.equal("Spender");
      expect(updatedUser.costCenters).to.have.lengthOf(modified.costCenterIDs.length);
    });

    it("should set user last name (put test 2)", async () => {
      const modified: IUserExternal = structuredClone(fmRetrievedSpender);
      const newName = TestUserName.getName().lastName;
      modified.lastName = newName;

      const user = testUsers.spender;
      const caller = testUsers.financeManager;

      const updateRequest = {
        method: "PUT",
        url: `/users/v3.0/${modified.ID}?pt=2`,
        data: modified,
      };

      const response = await Test.callAPI<void>(environment, caller.accessToken, updateRequest);
      Expect.axiosNoContent(response);

      // verify user updated as expected
      let updatedUser: IUserExternal;

      await apiCallWithTestAndRetry(async (): Promise<boolean> => {
        updatedUser = await Test.Users.getByID(
          environment,
          "v3.0",
          modified.ID,
          caller.accessToken,
        );
        return updatedUser.lastName == newName;
      });

      Expect.exists(updatedUser!);
      expect(updatedUser.loginID).to.equal(user.loginID);
      expect(updatedUser.firstName).to.equal("Spender");
      expect(updatedUser.lastName).to.equal(newName);
    });

    it("should set only SP role (put test 3)", async () => {
      const modified: IUserExternal = structuredClone(fmRetrievedSpender);

      modified.roles = [RoleCode.SP]; // add SP role

      const user = testUsers.spender;
      const caller = testUsers.financeManager;

      const updateRequest = {
        method: "PUT",
        url: `/users/v3.0/${modified.ID}?pt=3`,
        data: modified,
      };

      await Test.callAPI<void>(environment, caller.accessToken, updateRequest);

      // verify user updated as expected
      let updatedUser: IUserExternal;

      await apiCallWithTestAndRetry(async (): Promise<boolean> => {
        updatedUser = await Test.Users.getByID(
          environment,
          "v3.0",
          modified.ID,
          caller.accessToken,
        );
        return updatedUser.roles.includes(RoleCode.SP);
      });

      Expect.exists(updatedUser!);
      expect(updatedUser.loginID).to.equal(user.loginID);
      expect(updatedUser.firstName).to.equal("Spender");
      expect(updatedUser.roles).to.include(RoleCode.SP);
    });

    it("should add other roles (put test 4)", async () => {
      const modified: IUserExternal = structuredClone(fmRetrievedSpender);

      console.log("should add other roles - modified roles: " + JSON.stringify(modified.roles));
      expect(_.difference(modified.roles, [RoleCode.SP]).length == 0).to.be.true;

      modified.roles = [RoleCode.EA, RoleCode.SP]; // add several roles

      const user = testUsers.spender;
      const caller = testUsers.financeManager;

      const updateRequest = {
        method: "PUT",
        url: `/users/v3.0/${modified.ID}?pt=4`,
        data: modified,
      };

      await Test.callAPI<void>(environment, caller.accessToken, updateRequest);

      // verify user updated as expected
      let updatedUser: IUserExternal;

      await apiCallWithTestAndRetry(async (): Promise<boolean> => {
        updatedUser = await Test.Users.getByID(
          environment,
          "v3.0",
          modified.ID,
          caller.accessToken,
        );
        return updatedUser.roles.includes(RoleCode.SP);
      });

      Expect.exists(updatedUser!);
      expect(updatedUser.loginID).to.equal(user.loginID);
      expect(updatedUser.firstName).to.equal("Spender");
      expect(updatedUser.roles).to.have.lengthOf(2);
      expect(updatedUser.roles).to.include(RoleCode.SP);
      expect(updatedUser.roles).to.include(RoleCode.EA);
    });

    it("should add 'insightsViewer' role (put test 5)", async () => {
      const ccAPI = new Test.CostCenters(environment, "v3.0", testUsers.financeManager.accessToken);
      const costCentersResponse = await ccAPI.getCostCenters();
      const costCenters = costCentersResponse?.data as ICostCenter[];
      const costCenterIDs = costCenters.map((costCenterObject) => costCenterObject.ID);

      let data: any = {
        roles: [RoleCode.EA, RoleCode.SP, RoleCode.insightsViewer], // add several roles
        insightsViewerOf: {
          costCenterIDs: [costCenterIDs[0], costCenterIDs[1]],
        },
      };

      const user = testUsers.spender;
      const caller = testUsers.financeManager;

      let updateRequest = {
        method: "PUT",
        url: `/users/v3.0/${user.userID}?pt=5`,
        data,
      };

      await Test.callAPI<void>(environment, caller.accessToken, updateRequest);

      // verify user updated as expected
      let updatedUser: IUserExternal;

      await apiCallWithTestAndRetry(async (): Promise<boolean> => {
        updatedUser = await Test.Users.getByID(
          environment,
          "v3.0",
          user.userID,
          caller.accessToken,
        );

        // @ts-expect-error TS18047
        const viewerCostCenters: IUserCostCenters[] = updatedUser.insightsViewerOf.costCenters;
        return (
          viewerCostCenters.length == data.insightsViewerOf.costCenterIDs.length &&
          updatedUser.roles.length == 3
        );
      });

      Expect.exists(updatedUser!);
      expect(updatedUser.roles.length).to.equal(3);
      expect(_.includes(updatedUser.roles, "insightsViewer")).to.be.true;
      // @ts-expect-error TS18047
      const viewerCostCenters: IUserCostCenters[] = updatedUser.insightsViewerOf.costCenters;
      expect(viewerCostCenters).to.exist;

      expect(viewerCostCenters).to.have.lengthOf(data.insightsViewerOf.costCenterIDs.length);
      for (const costCenter of viewerCostCenters) {
        expect(data.insightsViewerOf.costCenterIDs).to.include(costCenter.ID);
        expect(costCenter.name).to.exist;
      }

      // Remove the insightsViewer role
      data = {
        roles: [RoleCode.EA, RoleCode.SP],
      };

      updateRequest = {
        method: "PUT",
        url: `/users/v3.0/${user.userID}`,
        data,
      };

      await Test.callAPI<void>(environment, caller.accessToken, updateRequest);

      await apiCallWithTestAndRetry(async (): Promise<boolean> => {
        updatedUser = await Test.Users.getByID(
          environment,
          "v3.0",
          user.userID,
          caller.accessToken,
        );

        return (
          // @ts-expect-error TS18047
          updatedUser.insightsViewerOf.costCenters.length == 0 &&
          !updatedUser.roles.includes(RoleCode.insightsViewer) &&
          updatedUser.roles.length == 2
        );
      });

      expect(updatedUser.roles.length).to.equal(2);
      expect(updatedUser.roles).to.not.include(RoleCode.insightsViewer);
      // @ts-expect-error TS18047
      expect(updatedUser.insightsViewerOf.costCenters).to.have.lengthOf(0);
    });

    it("should add push notification ARN for ios", { skip: true }, async () => {
      const modified: IUserExternal = structuredClone(retrievedSpender);
      const randomToken = uniqueRandomInts(16);
      const deviceToken = {
        platform: "ios",
        deviceToken: randomToken, //add a random number
      };

      const user = testUsers.spender;
      const updateRequest = {
        method: "PUT",
        url: `/users/v3.0/${modified.ID}/devicetoken`,
        data: deviceToken,
      };

      const response = await Test.callAPI(environment, user.accessToken, updateRequest);

      await Utils.wait(interCallDelay);

      const getRequest = {
        method: "GET",
        url: `/users/v3.0/${modified.ID}`,
      };

      const getResponse = await Test.callAPI(environment, user.accessToken, getRequest);

      retrievedSpender = getResponse?.data;
      expect(getResponse?.data.loginID).to.equal(user.loginID);
      expect(getResponse?.data.firstName).to.equal("Spender");
      const platformARN = _.find(getResponse?.data.pushDeviceTokens.ios, (item: any) => {
        return item === response?.data.platformARN;
      });

      expect(platformARN).to.be.not.undefined;
    });

    it("should remove push notification ARN for ios", { skip: true }, async () => {
      const modified: IUserExternal = structuredClone(retrievedSpender);
      if (retrievedSpender.pushDeviceTokens) {
        // @ts-expect-error TS18048
        const [firstARN] = retrievedSpender.pushDeviceTokens.ios;
        // @ts-expect-error TS18048
        const count = retrievedSpender.pushDeviceTokens.ios.length;
        const body = {
          platformARN: firstARN,
        };

        const user = testUsers.spender;

        const updateRequest = {
          method: "PUT",
          url: `/users/v3.0/${modified.ID}/removedevicetoken`,
          data: body,
        };

        await Test.callAPI<void>(environment, user.accessToken, updateRequest);

        await Utils.wait(interCallDelay);

        const getRequest = {
          method: "GET",
          url: `/users/v3.0/${modified.ID}`,
        };

        const getResponse = await Test.callAPI(environment, user.accessToken, getRequest);

        retrievedSpender = getResponse?.data;
        expect(getResponse?.data.loginID).to.equal(user.loginID);
        expect(getResponse?.data.firstName).to.equal("Spender");

        if (count == 1) {
          if (getResponse?.data.pushDeviceTokens?.android)
            expect(getResponse?.data.pushDeviceTokens.ios).to.be.undefined;
          else expect(getResponse?.data.pushDeviceTokens).to.be.undefined;
        } else {
          const platformARN = _.find(getResponse?.data.pushDeviceTokens.ios, (item: any) => {
            return item === firstARN;
          });
          expect(platformARN).to.be.undefined;
        }
      }
    });

    it("should add push notification ARN for android", { skip: true }, async () => {
      const modified: IUserExternal = structuredClone(retrievedSpender);
      const randomToken = uniqueRandomInts(16);
      const deviceToken = {
        platform: "android",
        deviceToken: randomToken, //add a random number
      };

      const user = testUsers.spender;

      const updateRequest = {
        method: "PUT",
        url: `/users/v3.0/${modified.ID}/devicetoken`,
        data: deviceToken,
      };

      const response = await Test.callAPI(environment, user.accessToken, updateRequest);

      await Utils.wait(interCallDelay);

      const getRequest = {
        method: "GET",
        url: `/users/v3.0/${modified.ID}`,
      };

      const getResponse = await Test.callAPI(environment, user.accessToken, getRequest);

      retrievedSpender = getResponse?.data;
      expect(getResponse?.data.loginID).to.equal(user.loginID);
      expect(getResponse?.data.firstName).to.equal("Spender");
      const platformARN = _.find(getResponse?.data.pushDeviceTokens.android, (item: any) => {
        return item === response?.data.platformARN;
      });

      expect(platformARN).to.be.not.undefined;
    });

    it("should remove push notification ARN for android", { skip: true }, async () => {
      const modified: IUserExternal = structuredClone(retrievedSpender);
      if (modified.pushDeviceTokens) {
        // @ts-expect-error TS18048
        const count = retrievedSpender.pushDeviceTokens.android.length;
        // @ts-expect-error TS18048
        const [firstARN] = retrievedSpender.pushDeviceTokens.android;
        const body = {
          platformARN: firstARN,
        };

        const user = testUsers.spender;

        const updateRequest = {
          method: "PUT",
          url: `/users/v3.0/${modified.ID}/removedevicetoken`,
          data: body,
        };

        await Test.callAPI<void>(environment, user.accessToken, updateRequest);

        await Utils.wait(interCallDelay);

        const getRequest = {
          method: "GET",
          url: `/users/v3.0/${modified.ID}`,
        };

        const getResponse = await Test.callAPI(environment, user.accessToken, getRequest);

        retrievedSpender = getResponse?.data;
        expect(getResponse?.data.loginID).to.equal(user.loginID);
        expect(getResponse?.data.firstName).to.equal("Spender");

        if (count == 1) {
          if (getResponse?.data.pushDeviceTokens?.ios)
            expect(getResponse?.data.pushDeviceTokens.android).to.be.undefined;
          else expect(getResponse?.data.pushDeviceTokens).to.be.undefined;
        } else {
          const platformARN = _.find(getResponse?.data.pushDeviceTokens.android, (item: any) => {
            return item === firstARN;
          });

          expect(platformARN).to.be.undefined;
        }
      }
    });
  });

  // TODO: Re-enable these tests
  describe("PATCH /users/v3.0/{ID} test 0", { skip: true }, () => {
    it("should allow user to patch their own phone number (patch test 0)", async () => {
      const phoneNumber = uniqueRandomInts(10).slice(0, 10);

      const user = testUsers.spender;
      const caller = testUsers.spender;

      // RESTORE TO KNOWN STATE AS LATER TESTS RELY ON THIS
      //delete modified.insightsViewerOf;

      const updateRequest = {
        method: "PATCH",
        url: "/users/v3.0/me?patchtest=0",
        data: {
          op: "replace",
          path: "/phone",
          value: phoneNumber,
        },
      };

      const response = await Test.callAPI<void>(environment, caller.accessToken, updateRequest);
      Expect.axiosNoContent(response);

      let updatedUser: IUserExternal;
      await apiCallWithTestAndRetry(async (): Promise<boolean> => {
        updatedUser = await Test.Users.getByID(
          environment,
          "v3.0",
          user.userID,
          caller.accessToken,
        );
        return updatedUser.phone == phoneNumber;
      });

      Expect.exists(updatedUser!);
      expect(updatedUser.loginID).to.equal(user.loginID);
      expect(updatedUser.firstName).to.equal("Spender");
      expect(updatedUser.phone).to.equal(phoneNumber);
    });
  });

  // TODO: Re-enable these tests
  describe("PATCH /users/v3.0/{ID} test 1", { skip: true }, () => {
    it("should NOT allow user to patch other phone number (patch test 1)", async () => {
      const phoneNumber = uniqueRandomInts(10).slice(0, 10);

      const user = testUsers.financeManager;
      const caller = testUsers.spender;

      // RESTORE TO KNOWN STATE AS LATER TESTS RELY ON THIS
      //delete modified.insightsViewerOf;

      const updateRequest = {
        method: "PATCH",
        url: `/users/v3.0/${user.userID}?patchtest=1`,
        data: [
          {
            op: "replace",
            path: "/phone",
            value: phoneNumber,
          },
        ],
      };

      const response = await Test.callAPI(environment, caller.accessToken, updateRequest);
      expect(response?.status == 403).to.be.true;
    });
  });

  // TODO: Re-enable these tests
  describe("PATCH /users/v3.0/{ID} test 2", { skip: true }, () => {
    it("should allow user to patch their own phone number using me endpoint (patch test 2)", async () => {
      const phoneNumber = uniqueRandomInts(10).slice(0, 10);

      const user = testUsers.spender;
      const caller = testUsers.spender;

      // RESTORE TO KNOWN STATE AS LATER TESTS RELY ON THIS
      //delete modified.insightsViewerOf;

      const updateRequest = {
        method: "PATCH",
        url: "/users/v3.0/me?patchtest=2",
        data: {
          op: "replace",
          path: "/phone",
          value: phoneNumber,
        },
      };

      const response = await Test.callAPI<void>(environment, caller.accessToken, updateRequest);
      Expect.axiosNoContent(response);

      //await Utils.wait(interCallDelay);

      const getRequest = {
        method: "GET",
        url: `/users/v3.0/${user.userID}?patchtest=2`,
      };

      const getResponse = await Test.callAPI(environment, caller.accessToken, getRequest);

      expect(getResponse?.data.loginID).to.equal(user.loginID);
      expect(getResponse?.data.firstName).to.equal("Spender");
      expect(getResponse?.data.phone).to.equal(phoneNumber);
    });
  });

  // TODO: Re-enable these tests.
  // Looks like this was skipped, because unwanted emails to real email addresses were generated
  describe("Password and emails", { skip: true }, () => {
    it("POST /users/v3.0/passwordresetemail", async () => {
      // real email on this person
      const user = testUsers.financeManager;
      const target = testUsers.spender;

      const client = new Test.Users(environment, "v3.0", user.accessToken);
      client.dryRun = true; // prevent spam

      // reset password
      await client.resetPasswordEmail(target.loginID);
    });

    it("PUT /users/v3.0/passwordreset", async () => {
      // real email on this person
      const user = testUsers.financeManager;
      const target = testUsers.spender2; // fredzilla@hushmail.com

      const oauth = new OAuth(environment, "v3.0");
      const response = await oauth.getToken(user.loginID, (user as unknown as any).password);
      Expect.axiosSuccess<{ access_token: string }>(response);

      user.accessToken = response.data.access_token;

      const client = new Test.Users(environment, "v3.0", user.accessToken);
      client.dryRun = true; // prevent spam
      // reset password
      await client.resetPassword(target.loginID);
    });

    // generates a lot of email
    it("PUT /users/v3.0/{userID}/password", async () => {
      // real email on this person
      const user = testUsers.spender2;

      const oauth = new OAuth(environment, "v3.0");
      const response = await oauth.getToken(user.loginID, (user as unknown as any).password);
      Expect.axiosSuccess<{ access_token: string }>(response);

      user.accessToken = response.data.access_token;
      const client = new Test.Users(environment, "v3.0", user.accessToken);
      const res = client.getMe();
      Expect.axiosSuccess<IUserExternal>(res);
      const me = res.data;
      // reset password
      client.dryRun = true; // prevent spam
      await client.setPassword(me.ID, (user as unknown as any).password);
    });
  });

  // TODO: Failing. Re-enable these tests. Depends on skipped POST /users/v3.0 tests
  describe("DELETE /users/v3.0/{ID}", { skip: true }, () => {
    it("should mark user archived", async () => {
      const caller = testUsers.financeManager;

      const client = new Test.Users(environment, "v3.0", caller.accessToken);
      const response = await client.delete(newUserID);
      Expect.axiosNoContent(response);

      const res = await client.get(newUserID);
      Expect.axiosSuccess<IUserExternal>(res);
      expect(res.data.archived).to.be.true;
    });

    it("Archived user should not be able to login", async () => {
      const service = new OAuth(environment, "v3.0");
      const response = await service.getToken(newUserLogin, newUserPassword);
      Expect.axiosResponse(response, 403);
    });

    it("should restore archived user and unblock in Auth0", async () => {
      const caller = testUsers.financeManager;

      const client = new Test.Users(environment, "v3.0", caller.accessToken);
      const response = await client.put(newUserID, { archived: false });
      Expect.axiosNoContent(response);

      const res = await client.get(newUserID);
      Expect.axiosSuccess<IUserExternal>(res);
      expect(res.data.archived).to.equal(false);
    });

    it("Restored user should be able to login", async () => {
      const token = await OAuth.getToken(environment, "v3.0", newUserLogin, newUserPassword);
      Expect.exists(token?.access_token);
    });
  });

  describe("GET /users/v3.0 with archived query param", () => {
    it("should not return archived users", async () => {
      const caller = testUsers.financeManager;

      const client = new Test.Users(environment, "v3.0", caller.accessToken);
      const response = await client.getAll(caller.orgID, false);
      Expect.axiosSuccess<IPaginatedResponse<IUser>>(response);
      expect(response.data.items).to.exist;
      const { items } = response.data ?? {};
      const archivedUser = items.find((item) => item.archived && item.archived === true);
      expect(archivedUser).to.not.exist;
    });
  });

  // TODO: Failing. Re-enable these tests
  describe(
    "PUT /users/v3.0/{ID} - Multi Entity Operations",
    { skip: true, sequential: true },
    () => {
      let multiEntityUser1: IUserExternal;
      let multiEntityUser2: IUserExternal;
      let newUserMultiEntity1: IUserExternal;
      let newUserMultiEntity2: IUserExternal;

      const createUserForOrganization = async (callerConfig, userEntity, setUserCallback) => {
        const domain = callerConfig.loginID.slice(
          Math.max(0, callerConfig.loginID.indexOf("@") + 1),
        );
        const defaultCostCenter = userEntity.costCenters[0].ID;
        const newUserUnique = TestUserName.getName(domain);
        newUserLogin = newUserUnique.loginID;
        const client = new Test.Users(environment, "v3.0", callerConfig.accessToken);

        const response = await client.createUser(
          callerConfig.orgID,
          newUserUnique.firstName,
          newUserUnique.lastName,
          newUserLogin,
          defaultCostCenter,
          [defaultCostCenter],
          {
            address1: "address1",
            address2: "address2",
            city: "city",
            state: "HI",
            postalCode: "HOHOHO",
            country: "USA",
          },
          newUserPassword,
        );
        Expect.axiosSuccess<{ ID: string }>(response);
        setUserCallback(response.data);
        expect(response.data.ID).to.exist;
        const res = await client.getByLoginID(newUserLogin);
        Expect.axiosSuccess<IUserExternal>(res);
        const byLoginIDBody = res.data;
        expect(byLoginIDBody.loginID).to.equal(newUserLogin);
        Expect.exists(byLoginIDBody.defaultCostCenter);
        expect(byLoginIDBody.defaultCostCenter.ID).to.equal(defaultCostCenter);
        Expect.exists(byLoginIDBody.costCenters);
        expect(byLoginIDBody.costCenters.length).to.equal(1);
        expect(byLoginIDBody.costCenters[0]!.ID).to.equal(defaultCostCenter);
      };

      it("should fetch details of organization of multi entity 1 user", async () => {
        multiEntityUser1 = await fetchDetailsForUser(testUsers.multiEntity);
      });

      it("should fetch details of organization of multi entity 2 user", async () => {
        multiEntityUser2 = await fetchDetailsForUser(testUsers.multiEntity2);
      });

      it("should create a new user for the organization of multi entity 1", async () => {
        await createUserForOrganization(testUsers.multiEntity, multiEntityUser1, (user) => {
          newUserMultiEntity1 = user;
        });
      });

      it("should create a new user for the organization of multi entity 2", async () => {
        await createUserForOrganization(testUsers.multiEntity2, multiEntityUser2, (user) => {
          newUserMultiEntity2 = user;
        });
      });

      it("should update the email of multi entity 2 user to match that of multi entity 1 user", async () => {
        const modified: IUserExternal = structuredClone(newUserMultiEntity2);
        modified.emailAddress = newUserMultiEntity1.emailAddress;
        const caller = testUsers.multiEntity2;

        const updateRequest = {
          method: "PUT",
          url: `/users/v3.0/${modified.ID}?pt=0`,
          data: modified,
        };

        const response = await Test.callAPI<void>(environment, caller.accessToken, updateRequest);
        Expect.axiosNoContent(response);

        let updatedUser: IUserExternal;
        await apiCallWithTestAndRetry(async (): Promise<boolean> => {
          updatedUser = await Test.Users.getByID(
            environment,
            "v3.0",
            modified.ID,
            caller.accessToken,
          );
          return updatedUser.emailAddress == newUserMultiEntity1.emailAddress;
        });

        Expect.exists(updatedUser!);
        expect(updatedUser.firstName).to.equal(newUserMultiEntity2.firstName);
        expect(updatedUser.loginID).to.equal(newUserMultiEntity1.loginID);
        expect(updatedUser.emailAddress).to.equal(newUserMultiEntity1.emailAddress);
      });

      it("should delete the newly created users from both multi entity organizations", async () => {
        const clientMultiEntity1 = new Test.Users(
          environment,
          "v3.0",
          testUsers.multiEntity.accessToken,
        );
        const clientMultiEntity2 = new Test.Users(
          environment,
          "v3.0",
          testUsers.multiEntity2.accessToken,
        );
        const response = await clientMultiEntity1.delete(newUserMultiEntity1.ID);
        Expect.axiosNoContent(response);

        const response2 = await clientMultiEntity2.delete(newUserMultiEntity2.ID);
        Expect.axiosNoContent(response2);
      });
    },
  );

  // TODO: Re-enable these tests
  describe("POST /users/v3.0/{ID} - Multi Entity Operations", { skip: true }, () => {
    let userDetails: Record<
      "multiEntityUser1" | "multiEntityUser2" | "nonMultiEntityUser",
      IUserExternal
    >;

    const createdUsers = new Set<{
      creatorAccessToken: string;
      id: string;
    }>();

    beforeAll(async () => {
      userDetails = {
        multiEntityUser1: await fetchDetailsForUser(testUsers.multiEntity),
        multiEntityUser2: await fetchDetailsForUser(testUsers.multiEntity2),
        nonMultiEntityUser: await fetchDetailsForUser(testUsers.nonMultiEntity),
      };
    });

    // eslint-disable-next-line unicorn/consistent-function-scoping
    const getUserName = (callerConfig: { loginID: string }) => {
      const domain = callerConfig.loginID.slice(Math.max(0, callerConfig.loginID.indexOf("@") + 1));
      return TestUserName.getName(domain);
    };
    type UserName = ReturnType<typeof getUserName>;

    const createUserForOrganization = async (
      callerConfig: User,
      callerUserDetails: IUserExternal,
      options?: {
        overrideCostCenter?: string;
        predefinedUserName?: UserName;
        shouldFail?: boolean;
      },
    ) => {
      const newUser = options?.predefinedUserName || getUserName(callerConfig);
      const defaultCostCenter =
        options?.overrideCostCenter || callerUserDetails.costCenters?.[0]?.ID;
      Test.Expect.exists(defaultCostCenter);
      const client = new Test.Users(environment, "v3.0", callerConfig.accessToken);

      const response = await client.createUser(
        callerConfig.orgID,
        newUser.firstName,
        newUser.lastName,
        newUser.loginID,
        defaultCostCenter,
        [defaultCostCenter],
        {
          address1: "address1",
          address2: "address2",
          city: "city",
          state: "HI",
          postalCode: "HOHOHO",
          country: "USA",
        },
        newUserPassword,
      );
      if (options?.shouldFail) {
        expect(response?.status).to.not.equal(200);
        return;
      }
      Expect.axiosSuccess<{ ID: string }>(response);

      expect(response.data.ID).to.exist;
      createdUsers.add({
        creatorAccessToken: callerConfig.accessToken,
        id: response.data.ID,
      });
      const res = await client.getByLoginID(newUser.loginID);
      Expect.axiosSuccess<IUser>(res);
      const byLoginIDBody = res.data;
      expect(byLoginIDBody.loginID).to.equal(newUser.loginID);
      Expect.exists(byLoginIDBody.defaultCostCenter);
      expect(byLoginIDBody.defaultCostCenter.ID).to.equal(defaultCostCenter);
      Expect.exists(byLoginIDBody.costCenters);
      expect(byLoginIDBody.costCenters.length).to.equal(1);
      expect(byLoginIDBody.costCenters[0]!.ID).to.equal(defaultCostCenter);
    };

    it("should create users with the same email in the two organizations", async () => {
      const predefinedUserName = getUserName(testUsers.multiEntity);

      await createUserForOrganization(testUsers.multiEntity, userDetails.multiEntityUser1, {
        predefinedUserName,
      });
      await createUserForOrganization(testUsers.multiEntity2, userDetails.multiEntityUser2, {
        predefinedUserName,
      });
    });

    it("should block creating multiEntity user if same non-multi-entity user exists", async () => {
      const predefinedUserName = getUserName(testUsers.multiEntity);

      await createUserForOrganization(testUsers.nonMultiEntity, userDetails.nonMultiEntityUser, {
        predefinedUserName,
      });

      await createUserForOrganization(testUsers.multiEntity, userDetails.multiEntityUser1, {
        predefinedUserName,
        shouldFail: true,
      });
    });

    it("should block creating common user that is same as existing multi-entity user", async () => {
      const predefinedUserName = getUserName(testUsers.multiEntity);

      await createUserForOrganization(testUsers.multiEntity, userDetails.multiEntityUser1, {
        predefinedUserName,
      });

      await createUserForOrganization(testUsers.nonMultiEntity, userDetails.nonMultiEntityUser, {
        predefinedUserName,
        // technically, this cost center override isn't needed as we check that user exists before we check the
        // cost center but let leave it here in case these checks would be swapped
        shouldFail: true,
      });
    });

    afterAll(async () => {
      // cleanup users to avoid side-effects
      const creatorClients = new Map<string, Test.Users>();
      for (const deletingUser of createdUsers) {
        let client = creatorClients.get(deletingUser.creatorAccessToken);
        if (!client) {
          client = new Test.Users(environment, "v3.0", deletingUser.creatorAccessToken);
          creatorClients.set(deletingUser.creatorAccessToken, client);
        }

        Test.Expect.exists(client);
        const response = await client.delete(deletingUser.id);
        Expect.axiosNoContent(response);
      }
    });
  });

  // TODO: Re-enable these tests
  describe("DELETE /users/v3.0/{userID}", { skip: true, sequential: true }, () => {
    let multiEntityUser1: IUserExternal;
    let multiEntityUser2: IUserExternal;
    let newUserMultiEntity1: IUserExternal;
    let newUserMultiEntity2: IUserExternal;
    ctx.params!.CognitoClient = new CognitoMock();

    const createUserInCognito = async (data) => {
      data.password = newUserPassword;
      return await Cognito.createUser({ requestBody: data }, data.orgID, data.ID, ctx);
    };

    const createUserForOrganization = async (callerConfig, userEntity, setUserCallback) => {
      const domain = callerConfig.loginID.slice(Math.max(0, callerConfig.loginID.indexOf("@") + 1));
      const defaultCostCenter = userEntity.costCenters[0].ID;
      const newUserUnique = TestUserName.getName(domain);
      newUserLogin = newUserUnique.loginID;
      const client = new Test.Users(environment, "v3.0", callerConfig.accessToken);

      const response = await client.createUser(
        callerConfig.orgID,
        newUserUnique.firstName,
        newUserUnique.lastName,
        newUserLogin,
        defaultCostCenter,
        [defaultCostCenter],
        {
          address1: "address1",
          address2: "address2",
          city: "city",
          state: "HI",
          postalCode: "HOHOHO",
          country: "USA",
        },
        newUserPassword,
      );
      Expect.axiosSuccess<{ ID: string }>(response);
      setUserCallback(response.data);
      expect(response.data.ID).to.exist;
      const res = await client.getByLoginID(newUserLogin);
      Expect.axiosSuccess<IUserExternal>(res);
      const byLoginIDBody = res.data;
      expect(byLoginIDBody.loginID).to.equal(newUserLogin);
      Expect.exists(byLoginIDBody.defaultCostCenter);
      expect(byLoginIDBody.defaultCostCenter.ID).to.equal(defaultCostCenter);
      Expect.exists(byLoginIDBody.costCenters);
      expect(byLoginIDBody.costCenters.length).to.equal(1);
      expect(byLoginIDBody.costCenters[0]!.ID).to.equal(defaultCostCenter);
    };

    it("should fetch details of organization of multi entity 1 user", async () => {
      multiEntityUser1 = await fetchDetailsForUser(testUsers.multiEntity);
    });

    it("should fetch details of organization of multi entity 2 user", async () => {
      multiEntityUser2 = await fetchDetailsForUser(testUsers.multiEntity2);
    });

    it("should create a new user for the organization of multi entity 1", async () => {
      await createUserForOrganization(testUsers.multiEntity, multiEntityUser1, (user) => {
        newUserMultiEntity1 = user;
      });
    });

    it("should create a new user for the organization of multi entity 2", async () => {
      await createUserForOrganization(testUsers.multiEntity2, multiEntityUser2, (user) => {
        newUserMultiEntity2 = user;
      });
    });

    it("should create a new user in Cognito", async () => {
      const response = await createUserInCognito(newUserMultiEntity1);
      expect(response?.ID).to.exist;
    });

    it("should deactivate appropriate Cognito user if there is no other active user with the same email", async () => {
      expect(newUserMultiEntity1.emailAddress).to.exist;
      expect(newUserMultiEntity2.emailAddress).to.exist;
      expect(newUserMultiEntity1.emailAddress).to.not.equal(newUserMultiEntity2.emailAddress);
      const responseBlock = await Cognito.blockUser(newUserMultiEntity1.emailAddress, ctx);
      expect(responseBlock).to.not.equal(null);
    });

    it("should update email of multi entity 2 user to be the same as multi entity 1 user", async () => {
      const modified: IUserExternal = structuredClone(newUserMultiEntity2);
      modified.emailAddress = newUserMultiEntity1.emailAddress;
      const caller = testUsers.multiEntity2;

      const updateRequest = {
        method: "PUT",
        url: `/users/v3.0/${modified.ID}?pt=0`,
        data: modified,
      };

      const response = await Test.callAPI<void>(environment, caller.accessToken, updateRequest);
      Expect.axiosNoContent(response);

      let updatedUser: IUserExternal;
      await apiCallWithTestAndRetry(async (): Promise<boolean> => {
        updatedUser = await Test.Users.getByID(
          environment,
          "v3.0",
          modified.ID,
          caller.accessToken,
        );
        return updatedUser.emailAddress == newUserMultiEntity1.emailAddress;
      });

      Expect.exists(updatedUser!);
      expect(updatedUser.firstName).to.equal(newUserMultiEntity2.firstName);
      expect(updatedUser.loginID).to.equal(newUserMultiEntity1.loginID);
      expect(updatedUser.emailAddress).to.equal(newUserMultiEntity1.emailAddress);
      newUserMultiEntity2 = updatedUser;
    });

    it("should not deactivate the Cognito user if there is at least one active user with the same email except this one", () => {
      expect(newUserMultiEntity1.emailAddress).to.exist;
      expect(newUserMultiEntity2.emailAddress).to.exist;
      expect(newUserMultiEntity1.emailAddress).to.equal(newUserMultiEntity2.emailAddress);
    });

    it("should delete the newly created users from both multi entity organizations", async () => {
      const clientMultiEntity1 = new Test.Users(
        environment,
        "v3.0",
        testUsers.multiEntity.accessToken,
      );

      const clientMultiEntity2 = new Test.Users(
        environment,
        "v3.0",
        testUsers.multiEntity2.accessToken,
      );
      const response = await clientMultiEntity1.delete(newUserMultiEntity1.ID);
      Expect.axiosNoContent(response);

      const response2 = await clientMultiEntity2.delete(newUserMultiEntity2.ID);
      Expect.axiosNoContent(response2);
    });
  });
});
