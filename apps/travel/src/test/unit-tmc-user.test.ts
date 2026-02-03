import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";

import { CostCenters, Users, type ICostCenter, type IOrganization } from "@core/center-sdk";
import { EmailStatus, RoleCode, Utils, type IPaginatedResponse, type IUser } from "@core/common";
import { fake } from "@core/fake-data";
import { BaseTMC, PersonaType, type SpotnanaTMC } from "@core/tmcs";

import { UserEventStore } from "../EventStore";
import { TMCOrganizations } from "../TMCOrganizations";
import { TMCUsers } from "../TMCUsers";
import { api, callAPI, ctx, setup, spender, teardown } from "./setup-legacy-tests";
import { EventBus, SimpleSpotnanaMock } from "./utils";

// eslint-disable-next-line max-params
const createTestUser = (first: string, last: string, email: string, id = Utils.newID()): IUser => ({
  lastName: last,
  cards: [],
  loginID: email,
  roles: [RoleCode.SP],
  delegateOf: undefined,
  defaultCostCenter: {
    name: "Accounting",
    ID: "6b82befc-59ce-44e8-bd48-6d0aec98bb8d",
  },
  orgID: "ce951449-45b9-4d9a-b1ce-a69868df3a0e",
  insightsViewerOf: undefined,
  archived: false,
  firstName: first,
  emailAddress: email,
  emailStatus: EmailStatus.uncheck,
  ID: id,
  billingAddress: {
    country: "USA",
    address1: "855 106th Ave NE",
    address2: "Suite 200",
    city: "BELLEVUE",
    postalCode: "98004",
    state: "WA",
  },
  costCenters: [
    {
      name: "Accounting",
      ID: "6b82befc-59ce-44e8-bd48-6d0aec98bb8d",
    },
  ],
  tmcCostCenterID: mockCostCenter.ID,
  hasRole: undefined as unknown as IUser["hasRole"],
  hasToggle: undefined as unknown as IUser["hasToggle"],
  highestRole: undefined as unknown as IUser["highestRole"],
});

const createNUsers = (n: number): IUser[] => {
  return Array.from({ length: n })
    .fill(0)
    .map(() =>
      createTestUser(fake.person.firstName(), fake.person.lastName(), fake.internet.email()),
    );
};

const mockCostCenter = {
  archived: false,
  externalID: null,
  name: "test-name",
  parentID: "parent-id",
  spenders: ["test-spender"],
  integrationInfo: {
    spotnana: {
      externalID: "external-id",
    },
  },
  ID: "test-id",
  orgID: "test-org-id",
};

describe("TMC Users", function () {
  beforeAll(setup);
  afterAll(teardown);

  let BaseTMCStub: MockInstance;

  beforeEach((context) => {
    BaseTMCStub = vi
      .spyOn(BaseTMC, "createTMCClient")
      .mockRejectedValue(
        new Error(`unit test failed to implement BaseTMCStub: ${context.task.name}`),
      );
    vi.spyOn(CostCenters, "getByID").mockResolvedValue(mockCostCenter as unknown as ICostCenter);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("TMCUsers.getTmcNameFromOrg", function () {
    it("should not fail if org does not have partnerFields", () => {
      const tmc = TMCOrganizations.getTMCNameFromOrg({} as unknown as IOrganization);
      expect(tmc).to.be.null;
    });

    it("should not mis-identify non-tmc parnters as tmc partners", () => {
      const tmcPartnerFields = {
        spotnana: {
          name: "spotnana",
        },
      };
      const nonTmcPartnerFields = {
        somethingElse: {
          name: "somethingElse",
        },
      };
      const tmc = TMCOrganizations.getTMCNameFromOrg({
        partnerFields: tmcPartnerFields,
      } as unknown as IOrganization);
      expect(tmc).to.be.equal("spotnana");
      const notTMC = TMCOrganizations.getTMCNameFromOrg({
        partnerFields: nonTmcPartnerFields,
      } as unknown as IOrganization);
      expect(notTMC).to.be.null;
    });
  });

  describe("TMC user create tests", function () {
    it("should create a user", async function () {
      BaseTMCStub.mockReturnValue(SimpleSpotnanaMock as unknown as SpotnanaTMC);

      const usersCount = SimpleSpotnanaMock.allUsers.length;
      const userObject = {
        lastName: "Four",
        cards: [],
        loginID: "four@tmc.domain",
        roles: ["SP"],
        delegateOf: null,
        defaultCostCenter: {
          name: "Accounting",
          ID: "6b82befc-59ce-44e8-bd48-6d0aec98bb8d",
        },
        orgID: "be5d9d18-c782-4f59-be2d-43b7f3c6d940",
        insightsViewerOf: {
          costCenters: [],
        },
        archived: false,
        emailVerified: false,
        firstName: "FourTMC",
        emailAddress: "four@tmc.domain",
        emailStatus: "uncheck",
        ID: "624e3b18189536006ab9f8c8",
        billingAddress: {
          country: "USA",
          address: "855 106th Ave NE",
          address2: "Suite 200",
          city: "BELLEVUE",
          postalCode: "98004",
          state: "WA",
        },
        costCenters: [
          {
            name: "Accounting",
            ID: "6b82befc-59ce-44e8-bd48-6d0aec98bb8d",
          },
        ],
      };

      await EventBus.mockEvent(api, "user", "create", userObject.orgID, userObject).catch((err) => {
        expect(err, "mockEvent should not throw an error").to.not.exist;
      });

      expect(SimpleSpotnanaMock.allUsers).to.have.lengthOf(usersCount + 1);
    });

    it("should fail on user create", async function () {
      BaseTMCStub.mockReturnValue({
        createUser() {
          return Promise.reject("bad error");
        },
      } as unknown as SpotnanaTMC);

      const userObject = {
        lastName: "Four",
        cards: [],
        loginID: "crash@tmc.domain",
        roles: ["SP"],
        delegateOf: null,
        defaultCostCenter: {
          name: "Accounting",
          ID: "6b82befc-59ce-44e8-bd48-6d0aec98bb8d",
        },
        orgID: "be5d9d18-c782-4f59-be2d-43b7f3c6d940",
        insightsViewerOf: {
          costCenters: [],
        },
        archived: false,
        emailVerified: false,
        firstName: "FourTMC",
        emailAddress: "crash@tmc.domain",
        emailStatus: "uncheck",
        ID: "624e3b18189536006ab9f8c8",
        billingAddress: {
          country: "USA",
          address: "855 106th Ave NE",
          address2: "Suite 200",
          city: "BELLEVUE",
          postalCode: "98004",
          state: "WA",
        },
        costCenters: [
          {
            name: "Accounting",
            ID: "6b82befc-59ce-44e8-bd48-6d0aec98bb8d",
          },
        ],
      };

      await EventBus.mockEvent(api, "user", "create", userObject.orgID, userObject).catch((err) => {
        expect(err).to.not.exist;
      });
    });
  });

  describe("TMC user update tests", function () {
    it("should update a user success", async function () {
      BaseTMCStub.mockReturnValue(SimpleSpotnanaMock as unknown as SpotnanaTMC);

      const usersCount = SimpleSpotnanaMock.allUsers.length;

      const userObject = {
        lastName: "Four",
        cards: [],
        loginID: "update@tmc.domain",
        roles: ["SP"],
        delegateOf: null,
        defaultCostCenter: {
          name: "Accounting",
          ID: "6b82befc-59ce-44e8-bd48-6d0aec98bb8d",
        },
        orgID: "be5d9d18-c782-4f59-be2d-43b7f3c6d940",
        insightsViewerOf: {
          costCenters: [],
        },
        archived: false,
        emailVerified: false,
        firstName: "FourTMC",
        emailAddress: "update@tmc.domain",
        emailStatus: "uncheck",
        ID: "624e3b18189536006ab9f8c8",
        billingAddress: {
          country: "USA",
          address: "855 106th Ave NE",
          address2: "Suite 200",
          city: "BELLEVUE",
          postalCode: "98004",
          state: "WA",
        },
        costCenters: [
          {
            name: "Accounting",
            ID: "6b82befc-59ce-44e8-bd48-6d0aec98bb8d",
          },
        ],
      };

      await EventBus.mockEvent(api, "user", "create", userObject.orgID, userObject).catch((err) => {
        expect(err).to.not.exist;
      });

      expect(SimpleSpotnanaMock.allUsers).to.have.lengthOf(usersCount + 1);

      await EventBus.mockEvent(api, "user", "update", userObject.orgID, userObject).catch((err) => {
        expect(err).to.not.exist;
      });
    });
  });

  describe("TMC user delete tests", function () {
    it("should delete a user success", async function () {
      BaseTMCStub.mockReturnValue(SimpleSpotnanaMock as unknown as SpotnanaTMC);

      const usersCount = SimpleSpotnanaMock.allUsers.length;

      const userObject = {
        lastName: "Four",
        cards: [],
        loginID: "four@tmc.domain",
        roles: ["SP"],
        delegateOf: null,
        defaultCostCenter: {
          name: "Accounting",
          ID: "6b82befc-59ce-44e8-bd48-6d0aec98bb8d",
        },
        orgID: "be5d9d18-c782-4f59-be2d-43b7f3c6d940",
        insightsViewerOf: {
          costCenters: [],
        },
        archived: false,
        emailVerified: false,
        firstName: "FourTMC",
        emailAddress: "four@tmc.domain",
        emailStatus: "uncheck",
        ID: "624e3b18189536006ab9f8c8",
        billingAddress: {
          country: "USA",
          address: "855 106th Ave NE",
          address2: "Suite 200",
          city: "BELLEVUE",
          postalCode: "98004",
          state: "WA",
        },
        costCenters: [
          {
            name: "Accounting",
            ID: "6b82befc-59ce-44e8-bd48-6d0aec98bb8d",
          },
        ],
      };

      await EventBus.mockEvent(api, "user", "create", userObject.orgID, userObject).catch((err) => {
        expect(err).to.not.exist;
      });

      expect(SimpleSpotnanaMock.allUsers).to.have.lengthOf(usersCount + 1);

      await EventBus.mockEvent(api, "user", "delete", userObject.orgID, userObject).catch((err) => {
        expect(err).to.not.exist;
      });

      expect(SimpleSpotnanaMock.allUsers).to.have.lengthOf(usersCount);
    });
  });
});

describe("TMC Users Scenarios", function () {
  beforeAll(setup);
  afterAll(teardown);

  let tmcUserID: string,
    mockedTmcClient: {
      activateUser: MockInstance;
      createUser: MockInstance;
      deleteUser: MockInstance;
      syncCreatedUser: MockInstance;
      syncUpdatedUser: MockInstance;
      updateUser: MockInstance;
    },
    stubbedEventstore: MockInstance,
    stubbedBaseTMC: MockInstance,
    stubbedSQSClient: MockInstance;

  beforeEach(() => {
    tmcUserID = "tmcUserID";
    // Stub out spotnana client
    mockedTmcClient = {
      createUser: vi.fn().mockResolvedValue({ ID: tmcUserID, persona: "EMPLOYEE" }),
      deleteUser: vi.fn().mockResolvedValue(undefined),
      updateUser: vi.fn().mockResolvedValue(undefined),
      activateUser: vi.fn().mockResolvedValue({ ID: tmcUserID }),
      syncCreatedUser: vi.fn().mockResolvedValue(undefined),
      syncUpdatedUser: vi.fn().mockResolvedValue(undefined),
    };

    stubbedEventstore = vi.spyOn(UserEventStore, "writeEvent");
    stubbedBaseTMC = vi
      .spyOn(BaseTMC, "createTMCClient")
      .mockReturnValue(mockedTmcClient as unknown as SpotnanaTMC);
    // @ts-expect-error TS18048
    stubbedSQSClient = vi.spyOn(ctx.params.TMCUserDLQSQS, "send");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("Adding a single New User", function () {
    /*
			SCENARIO: Successful add of new user in both Center and TMC
			GIVEN: An organization is configured with TMC integration
			WHEN: A new User is created within Center
			THEN: A call to TMC should be made to create the user in the TMC
			AND: An update event should be triggered from within Travel service to add an externalID to the center user
		*/
    it("should share user info on user create and trigger update with externalID", async function () {
      await EventBus.mockEvent(api, "user", "create", ctx.user.orgID, {
        ID: spender.ID,
        orgID: ctx.user.orgID,
      });
      // it should have called the spotnana client

      expect(mockedTmcClient.createUser).toHaveBeenCalledOnce();

      // expected User update event from within Travel service
      const userUpdate = {
        ID: spender.ID,
        integrationInfo: {
          spotnana: {
            externalID: tmcUserID,
            persona: "EMPLOYEE",
          },
        },
      };

      // it should attempt to update center user with spotnana userID
      expect(stubbedEventstore.mock.calls?.[0]?.[2]).to.deep.equal(userUpdate);
    });

    /*
			SCENARIO: Successful add of new user in both Center with no TMC integration
			GIVEN: An organization is NOT configured with TMC integration
			WHEN: A new User is created within Center
			THEN: A call to a TMC should NOT be made
		*/
    it("should, not call partner TMC if organization is not configured for it", async function () {
      await EventBus.mockEvent(api, "user", "create", "no-partner-fields", {
        ID: spender.ID,
        orgID: "no-partner-fields",
      });

      expect(stubbedBaseTMC).not.toHaveBeenCalled();

      expect(mockedTmcClient.createUser).not.toHaveBeenCalled();
      expect(stubbedEventstore).not.toHaveBeenCalled();
    });

    /*
			SCENARIO: Successful add of new user in Center but not to TMC
			GIVEN: An organization is configured with TMC integration
			WHEN: A new User is created within Center
			AND: The call to TMC fails
			THEN: The operation should be queued for future attempts
		*/
    it("should attempt to queue failed calls for later date", async function () {
      mockedTmcClient.createUser.mockRejectedValue("failure");
      await EventBus.mockEvent(api, "user", "create", ctx.user.orgID, {
        ID: spender.ID,
      });

      expect(mockedTmcClient.createUser).toHaveBeenCalledOnce();
      expect(stubbedSQSClient).toHaveBeenCalledOnce();
    });
  });

  describe("Editing a single User", function () {
    /*
			SCENARIO: Update to center user, no integrated TMC
			GIVEN: An organization is NOT configured with TMC integration
			WHEN: A user is updated within Center
			THEN: A call to TMC should NOT be made
		*/
    it("should not call partner TMC if organization is not configured for it", async function () {
      await EventBus.mockEvent(api, "user", "update", "no-partner-fields", {
        ID: spender.ID,
        orgID: "no-partner-fields",
      });

      expect(stubbedBaseTMC).not.toHaveBeenCalled();
      expect(mockedTmcClient.updateUser).not.toHaveBeenCalled();
    });

    /*
			SCENARIO: update to center user, integrated TMC
			GIVEN: An organization is configured with TMC integration
			WHEN: A user is updated within Center
			THen: A call to TMC should be made to update the user in the TMC
		 */
    it("should share user info on user update if TMC integration", async function () {
      await EventBus.mockEvent(api, "user", "update", ctx.user.orgID, {
        ID: spender.ID,
        orgID: ctx.user.orgID,
        firstName: "Henry",
        lastName: "Ford",
      });
      expect(stubbedBaseTMC).toHaveBeenCalledOnce();
      expect(mockedTmcClient.updateUser).toHaveBeenCalledOnce();
    });

    /*
			SCENARIO: Update to Center user TMC cares about, failed update in TMC
			GIVEN: An organization is configured with TMC integration
			WHEN: A user is updated within Center
			AND: The call to TMC fails
			THEN: The operation should be queued for future attempts
		*/
    it("should attempt to queue failed calls for later date", async function () {
      mockedTmcClient.updateUser.mockRejectedValue("failure");
      await EventBus.mockEvent(api, "user", "update", ctx.user.orgID, {
        ID: spender.ID,
        orgID: ctx.user.orgID,
      });
      expect(stubbedSQSClient).toHaveBeenCalledOnce();
    });

    /*
			SCENARIO: Update to Center user TMC doesn't care about update
			GIVEN: An organization is configured with TMC integration
			WHEN: A user is updated within Center
			AND: The update is not relevant to TMC
			THEN: We should NOT call out to the TMC

      it("should not call out to the TMC with irrelevant information", async function () {
        // Probably more relevant to integration tests
        // this stuff gets filtered out in specific TMC Client (Spotnana at this point)
      });
    */
  });

  describe("Adding all of the users in an existing org", function () {
    /*
			SCENARIO: An update to an organization not involving adding partnerFields should be ignored
			GIVEN: An existing company with TMC integration
			WHEN: The organization is updated
			AND: That update does not involve TMC partnerFields
			THEN: we should not call out to the TMC
		*/
    it("should not call out to TMC if update does not involve added TMC", async function () {
      // @ts-expect-error TS2345
      const apiSpy = vi.spyOn(api, "onEventBusEvent");
      const TMCUsersSpy = vi.spyOn(TMCUsers, "processBulkUserCreate");
      // write and org update event that does not involve partner fields
      await EventBus.mockEvent(
        api,
        "organization",
        "upsert",
        ctx.user.orgID,
        {
          ID: ctx.user.orgID,
          name: "A changed name company",
          // pre-existing partner fields, not part of update
          spotnana: {
            name: "spotnana",
            icon: "spotnana",
            ssoLink:
              "https://stage-app.spotnana.com/flights?idp=center-idp&tmcId=ce951449-45b9-4d9a-b1ce-a69868df3a0e",
            label: "Spotnana",
            orgID: "ce951449-45b9-4d9a-b1ce-a69868df3a0e",
            legalEntityID: "457bf940-5345-4d10-a59c-4b437f5e8ebd",
          },
        },
        ["name"],
      );
      expect(apiSpy).toHaveBeenCalledOnce();
      expect(TMCUsersSpy).not.toHaveBeenCalled();
    });

    it("should not call out to TMC if update is to a non-TMC partner (future or degenerate case)", async function () {
      // @ts-expect-error TS2345
      const apiSpy = vi.spyOn(api, "onEventBusEvent");
      const TMCUsersSpy = vi.spyOn(TMCUsers, "processBulkUserCreate");
      // write an org update event that does NOT involve partner fields
      await EventBus.mockEvent(
        api,
        "organization",
        "upsert",
        ctx.user.orgID,
        {
          ID: ctx.user.orgID,
          name: "A changed name company",
          // pre-existing partner fields, not part of update
          partnerFields: {
            auditors: {
              name: "auditors",
              orgID: "ce951449-45b9-4d9a-b1ce-a69868df3a0e",
              legalEntityID: "457bf940-5345-4d10-a59c-4b437f5e8ebd",
            },
          },
        },
        ["parnterFields"],
      );
      expect(apiSpy).toHaveBeenCalledOnce();
      expect(TMCUsersSpy).not.toHaveBeenCalled();
    });
    /*
			SCENARIO: An existing Org with active user is onboarded with a TMC
			GIVEN: We have an existing company
			WHEN: The company is connected to a TMC partner
			THEN: we see call to sync users with TMC
		*/
    it("should call out to TMC if update does involve adding partner fields", async function () {
      // @ts-expect-error TS2345
      const apiSpy = vi.spyOn(api, "onEventBusEvent");
      const getLambdaServiceRequestSpy = vi.spyOn(Utils, "getLambdaServiceRequest");
      const TMCUsersSpy = vi.spyOn(TMCUsers, "processBulkUserCreate");
      const getAllUsersSpy = vi
        .spyOn(Users, "getAllUsers")
        .mockResolvedValue({} as unknown as IPaginatedResponse<IUser>);

      // write an org update event that does involve TMC partner fields
      await EventBus.mockEvent(
        api,
        "organization",
        "upsert",
        ctx.user.orgID,
        {
          ID: ctx.user.orgID,
          name: "A changed name company",
          partnerFields: {
            spotnana: {
              name: "spotnana",
              icon: "spotnana",
              ssoLink:
                "https://stage-app.spotnana.com/flights?idp=center-idp&tmcId=ce951449-45b9-4d9a-b1ce-a69868df3a0e",
              label: "Spotnana",
              orgID: "ce951449-45b9-4d9a-b1ce-a69868df3a0e",
              legalEntityID: "457bf940-5345-4d10-a59c-4b437f5e8ebd",
            },
          },
        },
        ["partnerFields"],
      );
      expect(apiSpy).toHaveBeenCalledOnce();
      expect(TMCUsersSpy).toHaveBeenCalledOnce();
      expect(getAllUsersSpy).toHaveBeenCalledOnce();
      // forwarded to endpoint to handle
      expect(getLambdaServiceRequestSpy).toHaveBeenCalledTimes(8);
    });
  });

  describe("syncUsersToTMC", function () {
    /*
			SCENARIO: An existing Org with active user is onboarded with a TMC
			GIVEN: We have an existing company
			WHEN: The company is connected to a TMC partner
			THEN: We see X call outs to TMC to create user
			AND: We see X update events triggered by Travel service to attach externalIDs
		*/
    it("should sync all active users", async function () {
      const tenUsers = createNUsers(10);
      const getAllUsersStub = vi
        .spyOn(Users, "getAllUsers")
        .mockResolvedValue({ items: tenUsers } as unknown as IPaginatedResponse<IUser>);
      const response = await callAPI<{ success: unknown[] }>({
        httpMethod: "POST",
        url: "/v3.0/tmc/users",
        queryParams: {},
        body: {
          orgID: ctx.user.orgID,
        },
      });

      expect(getAllUsersStub).toHaveBeenCalledOnce();
      expect(mockedTmcClient.createUser).toHaveBeenCalledTimes(10);
      expect(response.statusCode).to.equal(200);
      expect(response.body?.success).to.have.lengthOf(10);
      expect(stubbedEventstore).toHaveBeenCalledTimes(10);
    });

    it("should only attempt to create TMC user(s) for users that are not already linked", async () => {
      const tenUsers = createNUsers(10);
      // link two of the users
      tenUsers[0]!["integrationInfo"] = {
        spotnana: {
          externalID: Utils.newID(),
          persona: PersonaType.EMPLOYEE,
        },
      };
      tenUsers[7]!["integrationInfo"] = {
        spotnana: {
          externalID: Utils.newID(),
          persona: PersonaType.EMPLOYEE,
        },
      };
      const getAllUsersStub = vi
        .spyOn(Users, "getAllUsers")
        .mockResolvedValue({ items: tenUsers } as unknown as IPaginatedResponse<IUser>);
      const response = await callAPI<{ skip: unknown[]; success: unknown[] }>({
        httpMethod: "POST",
        url: "/v3.0/tmc/users",
        queryParams: {},
        body: {
          orgID: ctx.user.orgID,
        },
      });

      expect(getAllUsersStub).toHaveBeenCalledOnce();
      expect(mockedTmcClient.createUser).toHaveBeenCalledTimes(8);
      expect(response.statusCode).to.equal(200);
      expect(response.body?.success).to.have.lengthOf(8);
      expect(response.body?.skip).to.have.lengthOf(2);
    });

    it("should continue processing if a user create fails, and queue failure for retry", async function () {
      const tenUsers = createNUsers(10);
      const getAllUsersStub = vi
        .spyOn(Users, "getAllUsers")
        .mockResolvedValue({ items: tenUsers } as unknown as IPaginatedResponse<IUser>);
      mockedTmcClient.createUser.mockImplementation(() => {
        // fail on 7th createUser
        if (mockedTmcClient.createUser.mock.calls?.length == 7) {
          throw new Error("failed to create user");
        }
        return Promise.resolve({ ID: tmcUserID, persona: "EMPLOYEE" });
      });
      const response = await callAPI<{ failWithQueued: unknown[]; success: unknown[] }>({
        httpMethod: "POST",
        url: "/v3.0/tmc/users",
        queryParams: {},
        body: {
          orgID: ctx.user.orgID,
        },
      });

      expect(getAllUsersStub).toHaveBeenCalledOnce();
      expect(mockedTmcClient.createUser).toHaveBeenCalledTimes(10);
      expect(stubbedSQSClient).toHaveBeenCalledOnce();
      expect(response.statusCode).to.equal(200);
      expect(response.body?.success).to.have.lengthOf(9);
      expect(response.body?.failWithQueued).to.have.lengthOf(1);
    });

    // I'd like to be able to test firing off another request as we near our limit, but seems like ctx.lambdaContext is mocked in a wway I can't get at currently
  });

  describe.skip("Editing all of the users in an existing org", function () {
    // NOTE: we observe as a series of user-update events
    // are there interesting mass user updates we TMC would care about?
    // right now we only care about identifying info, name/email which wouldn't make sense to mass update
    /*
			SCENARIO: Mass update on TMC connected users, with TMC meaningful updates
			GIVEN: An organization with an existing TMC partner connected
			WHEN: A mass update of user effects X users
			AND: the update effects the TMC (name, email)
			THEN: We see X call outs to the TMC to update user
		*/
    // it('should update all users in TMC upon mass update of TMC important fields', async function () {});
    // TODO: Filter out unmeaningful updates
    /*
			SCENARIO: Mass update on TMC connected users, update not meaningufl to TMC
			GIVEN: An org with an existing TMC partner connected
			WHEN: A mass update of user effects X users
			AND: The update doesn't impact the TMC
			THEN: We don't see any calls to TMC
		*/
    // it('should not update users in TMC upon mass update', async function () {});
  });

  describe("Adding new users that are added to an org via bulk import", function () {
    // NOTE: we observe as a series of user-create events
    // NOTE: Bulk import can both create and update existing users
    /*
			SCENARIO: Bulk import creates new users to TMC connected org
			GIVEN: An organization with an existing TMC partner connected
			WHEN: a bulk import adds X users to the org
			THEN: We see X call outs to TMC to create user
		*/
    it("should accommodate bulk import", async function () {
      const userCount = 100;
      const userIDs = [...[...Array.from({ length: userCount }).keys()]].map((i) => `user-${i}`);

      // Process this bulk import in parallel for a slight speed bump and to better simulate production.
      const events = [];
      for (const userID of userIDs) {
        const testUser = createTestUser("John", "Doe", `${userID}@example.com`);
        // @ts-expect-error TS2345
        events.push(EventBus.mockEvent(api, "user", "create", testUser.orgID, testUser));
      }
      await Promise.all(events);

      expect(stubbedBaseTMC).toHaveBeenCalledTimes(userCount);
      expect(mockedTmcClient.createUser).toHaveBeenCalledTimes(userCount);
    });
  });

  describe("Archiving users", function () {
    /*
			SCENARIO: A user is archived in a TMC connected org
			GIVEN: An org with an existing TMC connected
			WHEN: A user is 'deleted' (archived)
			THEN: A message is sent to the TMC
		*/
    it("should call out to TMC partner if user is deleted in our system", async function () {
      await EventBus.mockEvent(api, "user", "delete", ctx.user.orgID, {
        ID: spender.ID,
        orgID: ctx.user.orgID,
      });

      expect(stubbedBaseTMC).toHaveBeenCalledOnce();
      expect(mockedTmcClient.deleteUser).toHaveBeenCalledOnce();
    });

    /*
			SCENARIO: A user is archived in a non-TMC connected org
			GIVEN: An org with NO existing TMC connected **
			WHEN: A user is 'deleted' (archived)
			THEN: No messages is sent to the TMC
		*/
    it("should not call partner TMC on user delete if organization is not configured for it", async function () {
      await EventBus.mockEvent(api, "user", "delete", "no-partner-fields", {
        ID: spender.ID,
        orgID: "no-partner-fields",
      });

      expect(stubbedBaseTMC).not.toHaveBeenCalled();
      expect(mockedTmcClient.deleteUser).not.toHaveBeenCalled();
    });

    /*
			SCENARIO: Update to Center user, reactivating an archived user
			GIVEN: An organization is configured with TMC integration
			AND: A previously archived user with an externalID in TMC
			WHEN: The User is reactivated
			THEN: The user should be reactivated in TMC
		*/
    it("should restore a deleted user", async function () {
      await EventBus.mockEvent(api, "user", "update", ctx.user.orgID, {
        ID: spender.ID,
        orgID: ctx.user.orgID,
        archived: false,
      });

      expect(stubbedBaseTMC).toHaveBeenCalledOnce();
      expect(mockedTmcClient.activateUser).toHaveBeenCalledOnce();
      expect(mockedTmcClient.createUser).not.toHaveBeenCalled();
    });

    // TODO: verify assumption, bulk archive triggers multiple user deletes, doesn't do something "special"
    // DO bulk deletes happen via bulk import, or how does this happen?
    /*
			SCENARIO: Multiple users are archived via bulk action in a TMC connected org
			GIVEN: An org with an existing TMC connected
			WHEN: When X users are archived using a bulk action
			THEN: X calls are made to the TMC, one for each archived user
		 */
    it("should call out to TMC partner multiple times if multiple users are deleted in our system", async function () {
      // NOTE: we don't seem to actually have a bulk delete action as far as I can tell
      const userCount = 100;
      const userIDs = [...[...Array.from({ length: userCount }).keys()]].map((i) => `user-${i}`);

      // Process this bulk delete in parallel for a slight speed bump and to better simulate production.
      const events = [];
      for (const userID of userIDs) {
        events.push(
          // @ts-expect-error TS2345
          EventBus.mockEvent(api, "user", "delete", ctx.user.orgID, {
            ID: userID,
            orgID: ctx.user.orgID,
          }),
        );
      }
      await Promise.all(events);

      expect(stubbedBaseTMC).toHaveBeenCalledTimes(userCount);
      expect(mockedTmcClient.deleteUser).toHaveBeenCalledTimes(userCount);
    });
  });
});
