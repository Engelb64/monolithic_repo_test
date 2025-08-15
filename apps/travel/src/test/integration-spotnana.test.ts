import _ from "lodash";
import {
  describe,
  expect,
  vi,
  afterEach as vitestAfterEach,
  beforeEach as vitestBeforeEach,
  it as vitestIt,
  type MockInstance,
} from "vitest";

import { Organizations, TMCName, type IOrganization } from "@core/center-sdk";
import { Utils, type IUser } from "@core/common";
import { fake } from "@core/fake-data";
import { BaseTMC, type SpotnanaTMC } from "@core/tmcs";

import { TMCCostCenters } from "../TMCCostCenters";
import { setup, type TravelIntegrationTestContext } from "./setup-integration-tests";

export type SpotnanaIntegrationTestContext = {
  callApiSpy: MockInstance;
  externalIDs: Set<string>;
  org: IOrganization;
  spotnanaTMC: SpotnanaTMC;
  userObject: IUser;
} & TravelIntegrationTestContext;

/** Override vitest's `it` to make tests less verbose */
export const it = vitestIt<SpotnanaIntegrationTestContext>;

/** Override vitest's `afterEach` to make tests less verbose */
export const afterEach = vitestAfterEach<SpotnanaIntegrationTestContext>;

/** Override vitest's `beforeEach` to make tests less verbose */
export const beforeEach = vitestBeforeEach<SpotnanaIntegrationTestContext>;

type RandomUser = {
  email: string;
  firstName: string;
  id: string;
  lastName: string;
};

// const _spotnanaCostCenter = "9e870ffe-d9d9-4101-8e7c-e75e955bff71";
const _spotnanaOrgID = "ce951449-45b9-4d9a-b1ce-a69868df3a0e";
const fakeCostCenter = fake.cid.ID();

const createTestUser = ({ firstName, lastName, email, id }: RandomUser) => {
  return {
    lastName,
    cards: [],
    loginID: email,
    roles: ["SP"],
    delegateOf: null,
    defaultCostCenter: {
      name: "Accounting",
      ID: fakeCostCenter,
    },
    orgID: _spotnanaOrgID,
    insightsViewerOf: {
      costCenters: [],
    },
    archived: false,
    emailVerified: false,
    firstName,
    emailAddress: email,
    emailStatus: "uncheck",
    ID: id,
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
        ID: fakeCostCenter,
      },
    ],
  } as unknown as IUser;
};

const createUserInTMC = async (
  user,
  spotnanaTMC: SpotnanaTMC,
  externalIDs: Set<string>,
): Promise<string> => {
  let spotnanaID: string;

  // This exists for an easy spot to set a debug breakpoint.
  // eslint-disable-next-line no-useless-catch
  try {
    const createdUser = await spotnanaTMC.createUser(user);
    spotnanaID = createdUser?.ID;
  } catch (e) {
    throw e;
  }

  if (spotnanaID) {
    externalIDs.add(spotnanaID);
  }
  expect(spotnanaID).not.to.be.undefined;
  return spotnanaID;
};

const deleteUserInTMC = async (
  userID: string,
  spotnanaTMC: SpotnanaTMC,
  externalIDs: Set<string>,
): Promise<Set<string>> => {
  // This exists for an easy spot to set a debug breakpoint.
  // eslint-disable-next-line no-useless-catch
  try {
    await spotnanaTMC.deleteUser(userID);
    externalIDs.delete(userID);
    return externalIDs;
  } catch (e) {
    throw e;
  }
};

const reactivateUserInTMC = async (
  userID: string,
  spotnanaTMC: SpotnanaTMC,
  externalIDs: Set<string>,
  userObject?,
  // eslint-disable-next-line max-params
): Promise<any> => {
  // This exists for an easy spot to set a debug breakpoint.
  // eslint-disable-next-line no-useless-catch
  try {
    const result = await spotnanaTMC.activateUser(userID, userObject);
    externalIDs.add(userID);
    return result;
  } catch (e) {
    throw e;
  }
};

// reuseable randomized user object
const newUser = () => {
  // Temp fix to test happy path; until https://centerid.atlassian.net/browse/TRAV-1441 is fixed
  fake.seed();
  const firstName = fake.person.firstName();
  const lastName = fake.person.lastName();
  const email = `test+${firstName}.${lastName}@example.com`.toLocaleLowerCase();
  const id = fake.cid.ID();
  return { firstName, lastName, email, id };
};

describe(
  "Spotnana integration",
  {
    retry: 2,
  },
  () => {
    const orgID = "ce951449-45b9-4d9a-b1ce-a69868df3a0e";
    let _org: IOrganization;

    const johnDoe = newUser();
    const janeDoe = newUser();

    beforeEach(async (context) => {
      const runAfter = setup(context);

      if (!_org) {
        _org = await Organizations.getOrganization(orgID, context.ctx);
      }
      context.org = _org;

      context.spotnanaTMC = BaseTMC.createTMCClient(context.ctx, TMCName.spotnana, context.org);

      context.externalIDs = new Set();

      return async () => {
        for (const id of context.externalIDs) {
          // clean up after ourselves, deleting created users
          try {
            await context.spotnanaTMC.deleteUser(id);
          } catch (e) {
            console.log(`Failed to delete user ${id}`, { error: e });
          }
        }
        context.externalIDs.clear();
        // Don't forget to run the base cleanup, too.
        runAfter();
      };
    });

    describe("userCreate", () => {
      it("should get a Spotnana Client if org is configured with spotnana", ({ spotnanaTMC }) => {
        const createUserSpy = vi.spyOn(spotnanaTMC, "createUser");
        expect(spotnanaTMC).to.not.be.undefined;

        // eslint-disable-next-line @typescript-eslint/unbound-method
        expect(spotnanaTMC.createUser).to.exist;
        expect(createUserSpy).not.toHaveBeenCalled();
      });

      it("should be able to create a user in TMC", async ({ spotnanaTMC, externalIDs }) => {
        const userObject = createTestUser(johnDoe);
        await createUserInTMC(userObject, spotnanaTMC, externalIDs);
      });

      it("should be able to create a spotnana user with spotnana costCenterID", async ({
        spotnanaTMC,
        externalIDs,
      }) => {
        const userObject = createTestUser(johnDoe);
        const costCenters = await spotnanaTMC.getAllCostCenters(_spotnanaOrgID);
        expect(costCenters).to.not.empty;
        expect(costCenters).have.to.have.property("elements");
        expect(costCenters?.elements).to.have.lengthOf.greaterThan(0);
        // @ts-expect-error TS18048
        const tmcCostCenterID = costCenters.elements[0].id;
        _.set(userObject, "tmcCostCenterID", tmcCostCenterID);
        const id = await createUserInTMC(userObject, spotnanaTMC, externalIDs);
        expect(id).to.exist;
        const user = await spotnanaTMC.getUserByID(id);
        expect(user).to.not.empty;
        expect(user).to.have.property("businessInfo");
        expect(user.businessInfo).to.have.property("costCenterRef");
        // @ts-expect-error TS18048
        expect(user.businessInfo.costCenterRef).to.have.property("id");
        // @ts-expect-error TS18048
        expect(user.businessInfo.costCenterRef.id).to.eql(tmcCostCenterID);
      });

      it("should be be able to reactivate a spotnana user", async ({
        spotnanaTMC,
        externalIDs,
      }) => {
        const userObject = createTestUser(johnDoe);
        const id = await createUserInTMC(userObject, spotnanaTMC, externalIDs);
        await Utils.wait(200);
        await deleteUserInTMC(id, spotnanaTMC, externalIDs);
        await Utils.wait(200);
        // reactivate user
        const { ID: id2 } = await reactivateUserInTMC(id, spotnanaTMC, externalIDs, userObject);
        expect(id).to.exist;
        expect(id2).to.exist;
        expect(id).to.equal(id2);
      });

      it.skip(
        "should report meaningful error if try and reactivate a non-existing user",
        {
          // Skipping as it is timing out and not working consistently
          skip: true,
        },
        async ({
          spotnanaTMC,
          externalIDs,
        }: {
          externalIDs: Set<string>;
          spotnanaTMC: SpotnanaTMC;
        }) => {
          const fakeId = "0000000-0000-0000-0000-000000000000";
          vi.restoreAllMocks();
          const createUserSpy = vi.spyOn(spotnanaTMC, "createUser");
          let err;
          try {
            await reactivateUserInTMC(fakeId, spotnanaTMC, externalIDs, {});
          } catch (e) {
            err = e;
          }
          expect(err).to.exist;
          // TODO: add error to UserErrorCode enum, but I don't want to bump cid-tmc while in deployment cycle
          expect(err.message).to.contain("USER_NOT_FOUND");
          expect(createUserSpy).not.toHaveBeenCalled();
        },
      );

      it("should not fail if reactivate an already active user", async ({
        spotnanaTMC,
        externalIDs,
      }) => {
        const userObject = createTestUser(johnDoe);
        const id = await createUserInTMC(userObject, spotnanaTMC, externalIDs);
        await Utils.wait(200);
        const { ID: id2 } = await reactivateUserInTMC(id, spotnanaTMC, externalIDs);
        expect(id).to.exist;
        expect(id2).to.exist;
        expect(id).to.equal(id2);
      });

      it("should fall through to create on reactivate", async ({ spotnanaTMC, externalIDs }) => {
        const userObject = createTestUser(johnDoe);
        const id = await createUserInTMC(userObject, spotnanaTMC, externalIDs);
        await Utils.wait(200);
        await deleteUserInTMC(id, spotnanaTMC, externalIDs);
        await Utils.wait(200);

        vi.restoreAllMocks();
        // throw known error from underlaying
        const callAPIStub = vi.spyOn(spotnanaTMC, "callAPI").mockRejectedValue({
          details: { response: { status: 404 } },
        });
        // throw, we only really want to test that it was called.
        const createUserStub = vi
          .spyOn(spotnanaTMC, "createUser")
          .mockRejectedValue(new Error("My Error"));

        let newId, err;
        try {
          const { ID } = await reactivateUserInTMC(id, spotnanaTMC, externalIDs, userObject);
          newId = ID;
        } catch (e) {
          err = e;
        }
        expect(newId).not.to.exist;
        expect(err).to.exist;
        expect(createUserStub).toHaveBeenCalledOnce();
        expect(callAPIStub).toHaveBeenCalledOnce();
      });

      it("should be able to create different users", async ({ spotnanaTMC, externalIDs }) => {
        const user1 = createTestUser(johnDoe);
        const user2 = createTestUser(janeDoe);
        const user1ID = await createUserInTMC(user1, spotnanaTMC, externalIDs);
        const user2ID = await createUserInTMC(user2, spotnanaTMC, externalIDs);

        expect(user1ID).to.exist;
        expect(user2ID).to.exist;
        expect(user1ID).not.to.equal(user2ID);
      });

      it(
        "should throw a known error if try to create already existing user",
        {
          // Skipping as it is timing out and not working consistently
          skip: true,
        },
        async ({ spotnanaTMC, externalIDs }) => {
          const user1 = createTestUser(johnDoe);
          let err;
          await createUserInTMC(user1, spotnanaTMC, externalIDs);
          try {
            await createUserInTMC(user1, spotnanaTMC, externalIDs);
          } catch (e) {
            // @ts-expect-error TS18046
            err = e.message;
          }
          expect(err).to.exist;
          expect(err).to.be.oneOf([
            "TMC.Spotnana request error. EMPLOYEE_ID_ALREADY_PRESENT",
            "TMC.Spotnana request error. EMAIL_ALREADY_REGISTERED",
          ]);
        },
      );
    });

    describe("userUpdate", { timeout: 20000 }, () => {
      beforeEach(async (context) => {
        context.userObject = createTestUser(johnDoe);
        const userID = await createUserInTMC(
          context.userObject,
          context.spotnanaTMC,
          context.externalIDs,
        );
        context.userObject.integrationInfo = { spotnana: { externalID: userID } };

        context.callApiSpy = vi.spyOn(context.spotnanaTMC, "callAPI");
      });

      it("should edit existing TMC user if Spotnana interested in update", async ({
        spotnanaTMC,
        userObject,
      }) => {
        const update = {
          lastName: "Doe",
          changes: ["lastName"],
        };
        let err;
        try {
          await spotnanaTMC.updateUser(update, userObject);
        } catch (e) {
          console.error(e);
          err = e;
        }
        expect(err).to.not.exist;
      });

      it("should not make network call if edit does not include fields TMC interested in", async ({
        spotnanaTMC,
        callApiSpy,
        userObject,
      }) => {
        const update = {
          // spotnana doesn't care about this user property, as stated in test
          changes: ["insightsViewerOf"],
        };
        let err: unknown, result;
        try {
          result = await spotnanaTMC.updateUser(update, userObject);
        } catch (e) {
          err = e;
        }
        expect(err).to.not.exist;
        expect(result.ID, "API call returns even if no call out to spotnana").to.equal(
          userObject.integrationInfo!.spotnana!.externalID,
        );
        expect(callApiSpy).not.toHaveBeenCalled();
      });

      it("should NOT make network call if edit includes role changes while updating", async ({
        spotnanaTMC,
        callApiSpy,
        userObject,
      }) => {
        const update = {
          roles: ["SP", "EA"],
          changes: ["roles"],
        };
        let err;
        try {
          await spotnanaTMC.updateUser(update as any, userObject);
        } catch (e) {
          err = e;
        }
        expect(err).to.not.exist;
        expect(callApiSpy).not.toHaveBeenCalled();
      });

      it("should make network call if edit includes role changes while syncing", async ({
        spotnanaTMC,
        callApiSpy,
        userObject,
      }) => {
        // updating roles moved to sync as part of CV3-24569
        const update = {
          roles: ["SP", "EA"],
          changes: ["roles"],
        };
        let err;
        try {
          await spotnanaTMC.syncUpdatedUser(update as any, userObject);
        } catch (e) {
          err = e;
        }
        expect(err).to.not.exist;
        expect(callApiSpy).toHaveBeenCalled();
      });

      it("should throw a known error if try and update non-existent user", async ({
        spotnanaTMC,
      }) => {
        const user: any = createTestUser({
          firstName: "Does",
          lastName: "NotExist",
          email: "does.not.exist@example.com",
          id: "does.not.exist.id",
        });
        _.set(user, "integrationInfo.spotnana.externalID", "someID");
        const update = {
          lastName: "Doe",
          changes: ["lastName"],
        };
        let err;
        try {
          await spotnanaTMC.updateUser(update, user);
        } catch (e) {
          err = e;
        }
        expect(err).to.exist;
      });

      // Skipping integration tests, see FIR-521
      it(
        "should be able to update a user and his costCenter",
        { skip: true },
        async ({ spotnanaTMC, userObject }) => {
          let tmcUser = await spotnanaTMC.getUserByID(
            userObject.integrationInfo!.spotnana!.externalID,
          );
          expect(tmcUser).to.not.empty;
          expect(tmcUser).to.have.property("businessInfo");
          expect(tmcUser.businessInfo).to.not.have.property("costCenterRef");
          //Get tmcCostCenterID
          const costCenters = await spotnanaTMC.getAllCostCenters(_spotnanaOrgID);
          expect(costCenters).to.not.empty;
          expect(costCenters).have.to.have.property("elements");
          expect(costCenters?.elements).to.have.lengthOf.greaterThan(0);
          // @ts-expect-error TS18048
          const tmcCostCenterID = costCenters.elements[0].id;
          // Update tmc user
          const update = {
            // spotnana cares about this property
            changes: ["defaultCostCenter"],
            tmcCostCenterID,
          };
          let err;
          try {
            await spotnanaTMC.updateUser(update, userObject);
          } catch (e) {
            console.error(e);
            err = e;
          }
          expect(err).to.not.exist;
          tmcUser = await spotnanaTMC.getUserByID(userObject.integrationInfo!.spotnana!.externalID);
          expect(tmcUser).to.not.empty;
          expect(tmcUser).to.have.property("businessInfo");
          expect(tmcUser.businessInfo).to.have.property("costCenterRef");
          // @ts-expect-error TS18048
          expect(tmcUser.businessInfo.costCenterRef).to.have.property("id");
        },
      );
    });

    describe("userDelete", { timeout: 20000 }, () => {
      it("should soft delete a user", async ({ spotnanaTMC, externalIDs }) => {
        const user = createTestUser(johnDoe);
        const userID = await createUserInTMC(user, spotnanaTMC, externalIDs);

        // assert user exists
        let resp = await spotnanaTMC.searchTraveler(johnDoe.email);
        expect(resp).to.exist;
        expect(resp.results).not.to.be.empty;
        // delete
        await spotnanaTMC.deleteUser(userID);
        // assert user is deleted
        resp = await spotnanaTMC.searchTraveler(johnDoe.email);
        expect(resp).to.exist;
        expect(resp.results).to.be.empty;
        // NOTE: this is no longer supported as of TRAV-1388; but we could request to have it back
        // assert user is soft deleted
        // resp = await spotnanaTMC.searchTraveler(johnDoe.email, null, true);
        // expect(resp).to.exist;
        // expect(resp.results).not.to.be.empty;
      });

      it("should throw a known error if try to delete non-existent user", async ({
        spotnanaTMC,
      }) => {
        let err;
        try {
          await spotnanaTMC.deleteUser(Utils.newID());
        } catch (e) {
          // @ts-expect-error TS18046
          err = e.message;
        }
        expect(err).to.exist;
        expect(err).to.contain("USER_NOT_FOUND");
      });
    });

    describe("searchTraveler", () => {
      it("should not find inactive users by default", async ({ spotnanaTMC }) => {
        const response = await spotnanaTMC.searchTraveler(johnDoe.email);
        expect(response).to.exist;
        expect(response.results).to.be.empty;
      });

      // see note about spotnanaTMC.searchTraveler
      // it('should be able to find inactive users', async () => {
      // 	console.log(johnDoe.email);
      // 	const resp = await spotnanaTMC.searchTraveler(johnDoe.email, null, true);
      // 	expect(resp).to.exist;
      // 	expect(resp.results).not.to.be.empty;
      // });
    });

    describe(
      "createCostCenters",
      () => {
        it("should check a spotnanaTMC for work with CC", ({ spotnanaTMC }) => {
          expect(spotnanaTMC).to.not.be.undefined;

          // eslint-disable-next-line @typescript-eslint/unbound-method
          expect(spotnanaTMC.getAllCostCenters).to.exist;

          // eslint-disable-next-line @typescript-eslint/unbound-method
          expect(spotnanaTMC.createCostCenter).to.exist;
        });
        it("should be able to create a CC in TMC", async ({ spotnanaTMC, org }) => {
          // @ts-expect-error TS18048
          const { legalEntityID } = org.partnerFields.spotnana;
          const createCCObj = {
            name: `Spotnana|${fake.string.uuid()}|${legalEntityID}`,
          };
          const result = await spotnanaTMC.createCostCenter(_spotnanaOrgID, createCCObj);
          expect(result.id).to.exist;
          await spotnanaTMC.deleteCostCenter(_spotnanaOrgID, result.id);
        });
        it("should return duplicate error for CC", async ({ spotnanaTMC, org }) => {
          // @ts-expect-error TS18048
          const { legalEntityID } = org.partnerFields.spotnana;
          const createCCObj = {
            name: `Spotnana|${fake.string.uuid()}|${legalEntityID}`,
          };
          const result = await spotnanaTMC.createCostCenter(_spotnanaOrgID, createCCObj);
          expect(result.id).to.exist;
          try {
            await spotnanaTMC.createCostCenter(_spotnanaOrgID, createCCObj);
          } catch (err) {
            // @ts-expect-error TS18046
            expect(err.message.includes("DUPLICATE_ENTITY")).to.be.true;
          } finally {
            await spotnanaTMC.deleteCostCenter(_spotnanaOrgID, result.id);
          }
        });
        it("should return all CCs from TMC", async ({ spotnanaTMC }) => {
          const result = await spotnanaTMC.getAllCostCenters(_spotnanaOrgID);
          expect(result.length).to.exist;
          // @ts-expect-error TS18048
          expect(result.length > 0).to.be.true;
          expect(result.elements).to.exist;
          // @ts-expect-error TS18048
          expect(result.elements[0].id).to.exist;
          // @ts-expect-error TS18048
          expect(result.elements[0].name).to.exist;
        });
      },
      { timeout: 50000 },
    );

    describe(
      "updateCostCenters",
      () => {
        it("should check a spotnanaTMC for work with CC", ({ spotnanaTMC }) => {
          expect(spotnanaTMC).to.not.be.undefined;

          // eslint-disable-next-line @typescript-eslint/unbound-method
          expect(spotnanaTMC.getAllCostCenters).to.exist;

          // eslint-disable-next-line @typescript-eslint/unbound-method
          expect(spotnanaTMC.createCostCenter).to.exist;

          // eslint-disable-next-line @typescript-eslint/unbound-method
          expect(spotnanaTMC.renameCostCenter).to.exist;

          // eslint-disable-next-line @typescript-eslint/unbound-method
          expect(spotnanaTMC.deleteCostCenter).to.exist;
        });
        it("should be able to update and delete created a CC in TMC", async ({
          spotnanaTMC,
          org,
        }) => {
          // @ts-expect-error TS18048
          const { legalEntityID } = org.partnerFields.spotnana;
          const newCCName = fake.string.uuid();
          const createCCObj = {
            name: `Spotnana|${newCCName}|${legalEntityID}`,
          };
          const result = await spotnanaTMC.createCostCenter(_spotnanaOrgID, createCCObj);
          expect(result.id).to.exist;
          let allCCs = await spotnanaTMC.getAllCostCenters(_spotnanaOrgID);
          expect(allCCs.length).to.exist;
          // @ts-expect-error TS18048
          expect(allCCs.length > 0).to.be.true;
          expect(allCCs.elements).to.exist;
          // @ts-expect-error TS18048
          const createdCC = allCCs.elements.find(({ id }) => id === result.id);
          expect(createdCC).to.exist;
          // @ts-expect-error TS18048
          expect(createdCC.name).to.equal(createCCObj.name);
          const tmcCCName = TMCCostCenters.getTMCCCName(
            { name: `rename_${newCCName}` },
            { name: "Spotnana" },
            legalEntityID,
          );

          await spotnanaTMC.renameCostCenter(_spotnanaOrgID, {
            id: { id: result.id },
            name: tmcCCName,
          });
          allCCs = await spotnanaTMC.getAllCostCenters(_spotnanaOrgID);
          expect(allCCs.length).to.exist;
          // @ts-expect-error TS18048
          expect(allCCs.length > 0).to.be.true;
          expect(allCCs.elements).to.exist;
          // @ts-expect-error TS18048
          const renamedCC = allCCs.elements.find(({ id }) => id === result.id);
          expect(renamedCC).to.exist;
          // @ts-expect-error TS18048
          expect(renamedCC.name).to.equal(tmcCCName);

          await spotnanaTMC.deleteCostCenter(_spotnanaOrgID, result.id);
          allCCs = await spotnanaTMC.getAllCostCenters(_spotnanaOrgID);
          // @ts-expect-error TS18048
          const deletedCC = allCCs.elements.find(({ id }) => id === result.id);
          expect(deletedCC).to.not.exist;
        });
      },
      { timeout: 50000 },
    );
  },
);
