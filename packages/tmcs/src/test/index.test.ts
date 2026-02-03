import MockAdapter from "axios-mock-adapter";
import { cloneDeep } from "lodash";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TMCName, Users, type IOrganization } from "@core/center-sdk";
import {
  Config,
  createAxios,
  getCtx,
  RoleCode,
  Time,
  type CIDError,
  type IContext,
  type IUser,
} from "@core/common";

import { BaseTMC, PersonaType } from "../internal";
import { RoleConfigRoleTypeEnum, SyncTravelArrangersRolesEventENUM } from "../tmcs";
import type { RoleConfig } from "../tmcs/spotnana/swaggerTypes";
import {
  companyPolicies,
  companyResponse,
  companyRoles,
  firstPolicyDetails,
  secondPolicyDetails,
  setupAPIMocks,
  spotnanaExistingOrgID,
  spotnanaFullOrgResponse,
  testToken,
  tmcUserID,
  usersForTravelArrangerTests,
} from "./axiosAPIMocker";
import LambdaServiceRequest from "./lambdaServiceRequest";

const mockUser = {
  ID: "synthetic-user-id",
  orgID: "org-id",
  loginID: "testuser@auto.domain",
  firstName: "testuser",
  lastName: "synthesized",
  emailAddress: "testuser@auto.domain",
  roles: [RoleCode.SP],
  toggles: [],
  cards: [],
  hasToggle: function (toggle: any) {
    return this.toggles.includes(toggle);
  },
  hasRole: () => true,
  highestRole: () => null,
};

const ctx: IContext = getCtx(mockUser, undefined, undefined, {
  LambdaServiceRequest,
  IsUnitTest: true,
});

// Mock the client token cache
Config.mockKey(ctx, "travel/tmc-client-token", {});

// TODO: Mock AWS SecretsManager

let secretsManagerStub: any;
const addFeatureToggle = (toggle: string): void => {
  if (!ctx.user.toggles!.includes(toggle)) {
    ctx.user.toggles!.push(toggle);
  }
};

const removeFeatureToggle = (toggle: string): void => {
  const toggleIndex = ctx.user.toggles!.indexOf(toggle);
  if (toggleIndex > -1) {
    ctx.user.toggles!.splice(toggleIndex, 1);
  }
};

// Skipping integration tests, see FIR-521
describe("TMC Client tests", { skip: true }, () => {
  let mock: MockAdapter;
  describe("Spotnana Tests", () => {
    beforeEach(() => {
      mock = new MockAdapter(createAxios());

      setupAPIMocks(mock);

      const data = {
        SecretString: JSON.stringify({
          publicKey: "secretUsername",
          privateKey: "secretPassword",
        }),
      };
      secretsManagerStub = {
        getSecretValue: vi.fn().mockReturnThis(),
        promise: vi.fn().mockResolvedValue(data),
      };
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    describe("Spotnana Org", () => {
      it("should not create a Spotnana legal entity if legal entity exists", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
              spotnanaData: {
                linkedToExistingOrg: true,
                orgID: spotnanaExistingOrgID,
                legalEntityID: "legalTest",
              },
            },
          },
        };

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );
        const processLegalEntitySpy = vi.spyOn(spotnanaTMC, "processLegalEntity");
        const result = await spotnanaTMC.processOrg(false);
        expect(result.employeeCount).to.equal(
          spotnanaFullOrgResponse.organizationNode.organization.employeeCount,
        );
        expect(processLegalEntitySpy).toHaveBeenCalledTimes(0);
      });

      it("should use companyRoles already present in spotnana on update", async function () {
        const orgObject: Partial<IOrganization> = {
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
              spotnanaData: {
                linkedToExistingOrg: true,
                orgID: spotnanaExistingOrgID,
              },
            },
          },
        };

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );
        const getSpotnanaOrganizationByIDSpy = vi.spyOn(spotnanaTMC, "getSpotnanaOrganizationByID");
        const findChangesInOrgSpy = vi.spyOn(spotnanaTMC, "findChangesInOrg");
        const result = await spotnanaTMC.updateOrganization(orgObject as IOrganization);
        expect(result).to.exist;
        // fetch org from spotnana when using this call
        expect(getSpotnanaOrganizationByIDSpy).toHaveBeenCalledTimes(1);
        // delegated to findChanges for update requests
        expect(findChangesInOrgSpy).toHaveBeenCalledTimes(1);
        // passed companyRoles to findChangesInOrg
        expect(findChangesInOrgSpy).toHaveBeenCalledWith(companyResponse);

        // call made to update org in spotnana
        expect(mock.history.put?.[0]?.url).to.be.equal(
          `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}`,
        );
        const putBody = JSON.parse(mock.history.put![0]!.data);
        // companyRoles passed through to said update call
        expect(putBody.companyRoles).to.deep.equal(companyRoles);
      });

      it("should use contractedBy if present in response from spotnana", async function () {
        const orgObject: Partial<IOrganization> = {
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
              spotnanaData: {
                linkedToExistingOrg: true,
                orgID: spotnanaExistingOrgID,
              },
            },
          },
        };

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );
        const orgWithContractedBy: any = cloneDeep(companyResponse);
        orgWithContractedBy.contractedBy = { id: "contractedByID" };
        const getSpotnanaOrganizationByIDSpy = vi
          .spyOn(spotnanaTMC, "getSpotnanaOrganizationByID")
          .mockResolvedValue(orgWithContractedBy);
        const findChangesInOrgSpy = vi.spyOn(spotnanaTMC, "findChangesInOrg");
        const result = await spotnanaTMC.updateOrganization(orgObject as IOrganization);
        expect(result).to.exist;
        // fetch org from spotnana when using this call
        expect(getSpotnanaOrganizationByIDSpy).toHaveBeenCalledTimes(1);
        // delegated to findChanges for update requests
        expect(findChangesInOrgSpy).toHaveBeenCalledTimes(1);
        // passed companyRoles to findChangesInOrg
        expect(findChangesInOrgSpy).toHaveBeenCalledWith(orgWithContractedBy);
        // call made to update org in spotnana
        expect(mock.history.put?.[0]?.url).to.be.equal(
          `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}`,
        );
        const putBody = JSON.parse(mock.history.put![0]!.data);
        // companyRoles passed through to said update call
        expect(putBody.contractedBy).to.deep.equal(orgWithContractedBy.contractedBy);
      });

      it("should only overwrite specific values (name, emailDomains, billingCurrency, emergencyContactInfos, phoneNumbers)", async function () {
        const spotnanaData = {
          orgName: "A name change",
          emailDomains: ["changed.com"],
          linkedToExistingOrg: true,
          orgID: spotnanaExistingOrgID,
          phoneNumbers: ["2065555555"],
        };
        const orgObject: Partial<IOrganization> = {
          currencyCode: "CAD",
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
              spotnanaData,
            },
          },
        };

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );
        const orgWithValues: any = cloneDeep(companyResponse);
        orgWithValues.contractedBy = { id: "contractedByID" };
        orgWithValues.emailDomains = ["previous.com"];

        orgWithValues.moreRandom = {
          convoluted: {
            structure: ["spotnana", "may", { add: "in the future" }],
          },
        };
        const getSpotnanaOrganizationByIDSpy = vi
          .spyOn(spotnanaTMC, "getSpotnanaOrganizationByID")
          .mockResolvedValue(orgWithValues);
        const findChangesInOrgSpy = vi.spyOn(spotnanaTMC, "findChangesInOrg");
        const result = await spotnanaTMC.updateOrganization(orgObject as IOrganization);
        expect(result).to.exist;
        // fetch org from spotnana when using this call
        expect(getSpotnanaOrganizationByIDSpy).toHaveBeenCalledTimes(1);
        // delegated to findChanges for update requests
        expect(findChangesInOrgSpy).toHaveBeenCalledTimes(1);
        // passed companyRoles to findChangesInOrg
        expect(findChangesInOrgSpy).toHaveBeenCalledWith(orgWithValues);

        // call made to update org in spotnana
        expect(mock.history.put?.[0]?.url).to.be.equal(
          `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}`,
        );
        const putBody = JSON.parse(mock.history.put?.[0]?.data);

        expect(
          Object.keys(putBody).length,
          "all properties from spotnana",
        ).to.be.greaterThanOrEqual(Object.keys(orgWithValues).length);
        Object.entries(putBody).forEach(([prop, value]) => {
          switch (prop) {
            case "name":
              expect(value, String(prop)).to.equal(spotnanaData.orgName);
              break;
            case "emailDomains":
              expect(value, String(prop)).to.not.deep.equal(orgWithValues.emailDomains);
              expect(value, String(prop)).to.deep.equal(spotnanaData?.emailDomains);
              break;
            case "billingCurrency":
              expect(value, String(prop)).to.equal(orgObject.currencyCode);
              break;
            case "emergencyContactInfos":
              expect(value, String(prop)).to.deep.equal([]);
              break;
            case "phoneNumbers":
              expect(value, String(prop)).to.deep.equal([]);
              break;
            default:
              expect(value, String(prop)).to.deep.equal(orgWithValues[prop]);
          }
        });
      });
    });

    describe("Spotnana Users", () => {
      const mockExternalID = "fbd0b04e-00a9-471a-8850-6b8fbfa553f9";
      it("should create Spotnana user", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: "test",
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );
        const response = await spotnanaTMC.createUser({
          ID: "test",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [],
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        });

        expect(response).to.exist;
      });

      it("should update Spotnana user", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: "test",
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.EMPLOYEE,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        try {
          await spotnanaTMC.updateUser(
            {
              emailAddress: "newEmail@centerid.com",
              changes: ["emailAddress"],
            },
            userObject,
          );
        } catch (e) {
          expect(e, "updateUser should not return an error").to.not.exist;
        }
      });

      it("should update Spotnana user roles when applicable", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: "test",
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.EMPLOYEE,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        const updateRolesForUserSpy = vi.spyOn(spotnanaTMC, "updateUserRole");
        const updateTravelArrangerOrTravelManagerRolesSpy = vi.spyOn(
          spotnanaTMC,
          "updateTravelArrangerOrTravelManagerRoles",
        );

        try {
          await spotnanaTMC.syncUpdatedUser(
            {
              roles: [RoleCode.SP, RoleCode.FM, RoleCode.TM],
              changes: ["roles"],
            },
            userObject,
          );
        } catch (e) {
          expect(e, "updateUser should not return an error").to.not.exist;
        }

        // pass through to a call that updates roles
        expect(updateRolesForUserSpy).toHaveBeenCalledTimes(1);
        expect(updateTravelArrangerOrTravelManagerRolesSpy).toHaveBeenCalledTimes(1);
        // leads to spotnana API call that updates role on spotnana
        expect(mock.history.put?.[0]?.url).to.equal(
          `https://apis.spotnana.com/v2/users/${mockExternalID}/roles`,
        );
        const putBody = JSON.parse(mock.history.put![0]!.data);
        // TODO: assert no null is passed in assignRoles
        expect(putBody).to.exist;
        expect(putBody.roles).to.exist;
        expect(putBody.roles).to.not.contain(null);
      });

      it("should not send travelArranger role if no travelArrangerOf", async function () {
        // TRAV-1167: this is most likely cause of bug
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: "test",
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.EMPLOYEE,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        const updateRolesForUserSpy = vi.spyOn(spotnanaTMC, "updateUserRole");
        const updateTravelArrangerOrTravelManagerRolesSpy = vi.spyOn(
          spotnanaTMC,
          "updateTravelArrangerOrTravelManagerRoles",
        );

        try {
          await spotnanaTMC.syncUpdatedUser(
            {
              roles: [RoleCode.SP, RoleCode.FM, RoleCode.TM, RoleCode.travelArranger],
              changes: ["roles", "travelArrangerOf"],
            },
            userObject,
          );
        } catch (e) {
          expect(e, "updateUser should not return an error").to.not.exist;
        }

        // pass through to a call that updates roles
        expect(updateRolesForUserSpy).toHaveBeenCalledTimes(1);
        expect(updateTravelArrangerOrTravelManagerRolesSpy).toHaveBeenCalledTimes(1);
        // leads to spotnana API call that updates role on spotnana
        expect(mock.history.put?.[0]?.url).to.equal(
          `https://apis.spotnana.com/v2/users/${mockExternalID}/roles`,
        );
        const putBody = JSON.parse(mock.history.put![0]!.data);
        expect(putBody).to.exist;
        expect(putBody.roles).to.exist;
        expect(putBody.roles).lengthOf(1);
        expect(putBody.roles).to.not.contain(null);
      });

      it("should send travelerArrangers if provided", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: "test",
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        // stub for Users
        vi.spyOn(Users, "getAllInOrg").mockResolvedValue({
          items: [
            {
              ID: "some-other-user",
              integrationInfo: {
                spotnana: {
                  externalID: "blah",
                  persona: PersonaType.EMPLOYEE,
                },
              },
            } as unknown as IUser,
            {
              ID: "some-other-user-two",
              integrationInfo: {
                spotnana: {
                  externalID: "blahblah",
                  persona: PersonaType.EMPLOYEE,
                },
              },
            } as unknown as IUser,
          ],
          pagination: {
            first: null,
            next: null,
            offset: null,
            pages: 1,
            previous: null,
            previousOffset: null,
            limit: -1,
            totalItems: 0,
          },
        });
        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.EMPLOYEE,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        const updateUserRolesSpy = vi.spyOn(spotnanaTMC, "updateUserRole");
        const updateTravelArrangerOrTravelManagerRolesSpy = vi.spyOn(
          spotnanaTMC,
          "updateTravelArrangerOrTravelManagerRoles",
        );

        try {
          await spotnanaTMC.syncUpdatedUser(
            {
              roles: [RoleCode.SP, RoleCode.FM, RoleCode.travelArranger],
              travelArrangerOf: [
                {
                  ID: "some-other-user",
                  firstName: "Some",
                  lastName: "Otheruser",
                },
                {
                  ID: "some-other-user-two",
                  firstName: "Some",
                  lastName: "Otherusertwo",
                },
              ],
              changes: ["roles", "travelArrangerOf"],
            },
            userObject,
          );
        } catch (e) {
          expect(e, "updateUser should not return an error").to.not.exist;
        }

        // pass through to a call that updates roles
        expect(updateUserRolesSpy).toHaveBeenCalledTimes(1);
        expect(updateTravelArrangerOrTravelManagerRolesSpy).toHaveBeenCalledTimes(1);
        // leads to spotnana API call that updates role on spotnana
        expect(mock.history.put?.[0]?.url).to.equal(
          `https://apis.spotnana.com/v2/users/${mockExternalID}/roles`,
        );
        const putBody = JSON.parse(mock.history.put![0]!.data);
        expect(putBody).to.exist;
        expect(putBody.roles).to.exist;
        expect(putBody.roles).to.not.contain(null);
        const travelArranger = putBody.roles.find(
          (role: RoleConfig) => role.roleType === RoleConfigRoleTypeEnum.TRAVEL_ARRANGER,
        );
        expect(travelArranger.roleMetadata.travelArrangerMetadata.arrangerFor).lengthOf(2);
      });

      it("should default to travel manager role if both TM and TA exist in update", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: "test",
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        // stub for Users
        vi.spyOn(Users, "getAllInOrg").mockResolvedValue({
          items: [
            {
              ID: "some-other-user",
              integrationInfo: {
                spotnana: {
                  externalID: "blah",
                  persona: PersonaType.EMPLOYEE,
                },
              },
            } as unknown as IUser,
          ],
          pagination: {
            first: null,
            next: null,
            offset: null,
            pages: 1,
            previous: null,
            previousOffset: null,
            limit: -1,
            totalItems: 0,
          },
        });
        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.EMPLOYEE,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        const updateUserRolesSpy = vi.spyOn(spotnanaTMC, "updateUserRole");
        const updateTravelArrangerOrTravelManagerRolesSpy = vi.spyOn(
          spotnanaTMC,
          "updateTravelArrangerOrTravelManagerRoles",
        );

        try {
          await spotnanaTMC.syncUpdatedUser(
            {
              roles: [RoleCode.SP, RoleCode.FM, RoleCode.TM, RoleCode.travelArranger],
              travelArrangerOf: [
                {
                  ID: "some-other-user",
                  firstName: "Some",
                  lastName: "Otheruser",
                },
                {
                  ID: "some-other-user-two",
                  firstName: "Some",
                  lastName: "Otherusertwo",
                },
              ],
              changes: ["roles", "travelArrangerOf"],
            },
            userObject,
          );
        } catch (e) {
          expect(e, "updateUser should not return an error").to.not.exist;
        }

        // pass through to a call that updates roles
        expect(updateUserRolesSpy).toHaveBeenCalledTimes(1);
        expect(updateTravelArrangerOrTravelManagerRolesSpy).toHaveBeenCalledTimes(1);
        // leads to spotnana API call that updates role on spotnana
        expect(mock.history.put?.[0]?.url).to.equal(
          `https://apis.spotnana.com/v2/users/${mockExternalID}/roles`,
        );
        const putBody = JSON.parse(mock.history.put![0]!.data);
        expect(putBody).to.exist;
        expect(putBody.roles).to.exist;
        expect(putBody.roles).lengthOf(1);
        expect(putBody.roles).to.not.contain(null);
        const travelManager = putBody.roles.find(
          (role: RoleConfig) => role.roleType === RoleConfigRoleTypeEnum.COMPANY_ADMIN,
        );
        expect(travelManager).to.exist;
      });

      it("removing TM role should update TA role if it exists", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: "test",
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        // stub for Users
        vi.spyOn(Users, "getAllInOrg").mockResolvedValue({
          items: [
            {
              ID: "some-other-user",
              integrationInfo: {
                spotnana: {
                  externalID: "blah",
                  persona: PersonaType.EMPLOYEE,
                },
              },
            } as unknown as IUser,
            {
              ID: "some-other-user-two",
              integrationInfo: {
                spotnana: {
                  externalID: "blahblah",
                  persona: PersonaType.EMPLOYEE,
                },
              },
            } as unknown as IUser,
          ],
          pagination: {
            first: null,
            next: null,
            offset: null,
            pages: 1,
            previous: null,
            previousOffset: null,
            limit: -1,
            totalItems: 0,
          },
        });
        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [RoleCode.SP, RoleCode.FM, RoleCode.TM, RoleCode.travelArranger],
          travelArrangerOf: [
            { ID: "some-other-user", firstName: "Some", lastName: "Otheruser" },
            {
              ID: "some-other-user-two",
              firstName: "Some",
              lastName: "Otherusertwo",
            },
          ],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.EMPLOYEE,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        const updateUserRolesSpy = vi.spyOn(spotnanaTMC, "updateUserRole");
        const updateTravelArrangerOrTravelManagerRolesSpy = vi.spyOn(
          spotnanaTMC,
          "updateTravelArrangerOrTravelManagerRoles",
        );

        try {
          await spotnanaTMC.syncUpdatedUser(
            {
              roles: [RoleCode.SP, RoleCode.FM, RoleCode.travelArranger],
              changes: ["roles"],
            },
            userObject,
          );
        } catch (e) {
          expect(e, "updateUser should not return an error").to.not.exist;
        }

        // pass through to a call that updates roles
        expect(updateUserRolesSpy).toHaveBeenCalledTimes(1);
        expect(updateTravelArrangerOrTravelManagerRolesSpy).toHaveBeenCalledTimes(1);
        // leads to spotnana API call that updates role on spotnana
        expect(mock.history.put?.[0]?.url).to.equal(
          `https://apis.spotnana.com/v2/users/${mockExternalID}/roles`,
        );
        const putBody = JSON.parse(mock.history.put![0]!.data);
        expect(putBody).to.exist;
        expect(putBody.roles).to.exist;
        expect(putBody.roles).lengthOf(1);
        expect(putBody.roles).to.not.contain(null);
        const travelArranger = putBody.roles.find(
          (role: RoleConfig) => role.roleType === RoleConfigRoleTypeEnum.TRAVEL_ARRANGER,
        );
        expect(travelArranger).to.exist;
        expect(travelArranger.roleMetadata.travelArrangerMetadata.arrangerFor).lengthOf(2);
      });

      it("should not update TravelArrangerOf if user is a TM", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: "test",
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        // stub for Users
        vi.spyOn(Users, "getAllInOrg").mockResolvedValue({
          items: [
            {
              ID: "some-other-user",
              integrationInfo: {
                spotnana: {
                  externalID: "blah",
                  persona: PersonaType.EMPLOYEE,
                },
              },
            } as unknown as IUser,
          ],
          pagination: {
            first: null,
            next: null,
            offset: null,
            pages: 1,
            previous: null,
            previousOffset: null,
            limit: -1,
            totalItems: 0,
          },
        });
        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [RoleCode.TM, RoleCode.travelArranger],
          travelArrangerOf: [
            { ID: "some-other-user", firstName: "Some", lastName: "Otheruser" },
            {
              ID: "some-other-user-two",
              firstName: "Some",
              lastName: "Otherusertwo",
            },
          ],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.EMPLOYEE,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        try {
          await spotnanaTMC.updateUser(
            {
              travelArrangerOf: [
                {
                  ID: "some-other-user",
                  firstName: "Some",
                  lastName: "Otheruser",
                },
              ],
              changes: ["travelArrangerOf"],
            },
            userObject,
          );
        } catch (e) {
          expect(e, "updateUser should not return an error").to.not.exist;
        }
      });

      it("should not throw error if try to set up travelerArrangerOf for someone not in spotnana", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: "test",
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        // stub for Users
        vi.spyOn(Users, "getAllInOrg").mockResolvedValue({
          items: [
            {
              ID: "some-other-user",
            } as unknown as IUser,
          ],
          pagination: {
            first: null,
            next: null,
            offset: null,
            pages: 1,
            previous: null,
            previousOffset: null,
            limit: -1,
            totalItems: 0,
          },
        });
        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.EMPLOYEE,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        const updateTravelArrangerOrTravelManagerRolesSpy = vi.spyOn(
          spotnanaTMC,
          "updateTravelArrangerOrTravelManagerRoles",
        );
        let error;
        try {
          await spotnanaTMC.syncUpdatedUser(
            {
              roles: [RoleCode.SP, RoleCode.FM, RoleCode.travelArranger],
              travelArrangerOf: [
                {
                  ID: "some-other-user",
                  firstName: "Some",
                  lastName: "Otheruser",
                },
              ],
              changes: ["roles", "travelArrangerOf"],
            },
            userObject,
          );
        } catch (e) {
          error = e;
        }

        expect(error).to.not.exist;

        // pass through to a call that updates roles
        expect(updateTravelArrangerOrTravelManagerRolesSpy).toHaveBeenCalledTimes(1);
        // no call made to spotnana
        expect(mock.history.post?.[1]).to.not.exist;
      });

      it("should send travelPolicies if provided", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        // stub for Users
        vi.spyOn(Users, "getAllInOrg").mockResolvedValue({
          items: [
            {
              ID: "some-other-user",
              integrationInfo: {
                spotnana: {
                  externalID: "blah",
                  persona: PersonaType.EMPLOYEE,
                },
              },
            } as unknown as IUser,
          ],
          pagination: {
            first: null,
            next: null,
            offset: null,
            pages: 1,
            previous: null,
            previousOffset: null,
            limit: -1,
            totalItems: 0,
          },
        });
        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.EMPLOYEE,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        const applicablePolicies = {
          policies: [companyPolicies[0]],
        };

        mock
          .onGet(`https://apis.spotnana.com/v2/users/${mockExternalID}/applicable-policies`)
          .reply(200, applicablePolicies);

        const updatePoliciesForUserSpy = vi.spyOn(spotnanaTMC, "updatePoliciesForUser");

        try {
          await spotnanaTMC.updateUser(
            {
              travelPolicies: [firstPolicyDetails.id],
              changes: ["travelPolicies"],
            },
            userObject,
          );
        } catch (e) {
          expect(e, "updateUser should not return an error").to.not.exist;
        }

        // pass through to a call that updates policies
        expect(updatePoliciesForUserSpy).toHaveBeenCalledTimes(1);
        // leads to spotnana API call that updates policies on spotnana
        expect(mock.history.put?.[0]?.url).to.equal(
          `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}/policies/${firstPolicyDetails.id}`,
        );
        const putBody = JSON.parse(mock.history.put![0]!.data);
        expect(putBody).to.exist;
        expect(putBody?.userGroups?.[0]?.userIds).lengthOf(1);
        expect(putBody?.userGroups?.[0]?.userIds?.[0]?.id).to.equal(mockExternalID);
      });

      it("should throw when trying to remove last user from travelPolicy", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        // stub for Users
        vi.spyOn(Users, "getAllInOrg").mockResolvedValue({
          items: [
            {
              ID: "some-other-user",
              integrationInfo: {
                spotnana: {
                  externalID: "blah",
                  persona: PersonaType.EMPLOYEE,
                },
              },
            } as unknown as IUser,
          ],
          pagination: {
            first: null,
            next: null,
            offset: null,
            pages: 1,
            previous: null,
            previousOffset: null,
            limit: -1,
            totalItems: 0,
          },
        });
        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.EMPLOYEE,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        mock
          .onGet(
            `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}/policies/${firstPolicyDetails.id}`,
          )
          .reply(200, {
            ...firstPolicyDetails,
            userGroups: [
              {
                userIds: [
                  {
                    id: mockExternalID,
                  },
                ],
              },
            ],
          });

        mock
          .onGet(`https://apis.spotnana.com/v2/users/${mockExternalID}/applicable-policies`)
          .reply(200, {
            policies: [companyPolicies[1]],
          });

        const updatePoliciesForUserSpy = vi.spyOn(spotnanaTMC, "updatePoliciesForUser");

        let error;
        try {
          await spotnanaTMC.updateUser(
            {
              travelPolicies: [secondPolicyDetails.id],
              changes: ["travelPolicies"],
            },
            userObject,
          );
        } catch (e) {
          error = e;
        }

        expect(error).to.exist;
        expect((error as CIDError).message).to.equal("Cannot remove last user from policy");

        // pass through to a call that updates policies
        expect(updatePoliciesForUserSpy).toHaveBeenCalledTimes(1);
      });

      it("should replace existing travelPolicies with provided", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        // stub for Users
        vi.spyOn(Users, "getAllInOrg").mockResolvedValue({
          items: [
            {
              ID: "some-other-user",
              integrationInfo: {
                spotnana: {
                  externalID: "blah",
                  persona: PersonaType.EMPLOYEE,
                },
              },
            } as unknown as IUser,
          ],
          pagination: {
            first: null,
            next: null,
            offset: null,
            pages: 1,
            previous: null,
            previousOffset: null,
            limit: -1,
            totalItems: 0,
          },
        });
        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.EMPLOYEE,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        mock
          .onGet(
            `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}/policies/${firstPolicyDetails.id}`,
          )
          .reply(200, {
            ...firstPolicyDetails,
            userGroups: [
              {
                userIds: [
                  {
                    id: mockExternalID,
                  },
                  {
                    id: "some-other-user",
                  },
                ],
              },
            ],
          });

        mock
          .onGet(`https://apis.spotnana.com/v2/users/${mockExternalID}/applicable-policies`)
          .reply(200, {
            policies: [companyPolicies[1]],
          });

        const updatePoliciesForUserSpy = vi.spyOn(spotnanaTMC, "updatePoliciesForUser");

        try {
          await spotnanaTMC.updateUser(
            {
              travelPolicies: [secondPolicyDetails.id],
              changes: ["travelPolicies"],
            },
            userObject,
          );
        } catch (e) {
          expect(e, "updateUser should not return an error").to.not.exist;
        }

        // pass through to a call that updates policies
        expect(updatePoliciesForUserSpy).toHaveBeenCalledTimes(1);
        // leads to spotnana API call that updates policies on spotnana
        expect(mock.history.put?.[0]?.url).to.equal(
          `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}/policies/${firstPolicyDetails.id}`,
        );
        let putBody = JSON.parse(mock.history.put![0]!.data);
        expect(putBody).to.exist;
        expect(putBody?.userGroups?.[0]?.userIds).lengthOf(1);
        expect(putBody?.userGroups?.[0]?.userIds?.[0]?.id).to.equal("some-other-user");

        expect(mock.history.put?.[1]?.url).to.equal(
          `https://apis.spotnana.com/v2/companies/${spotnanaExistingOrgID}/policies/${secondPolicyDetails.id}`,
        );
        putBody = JSON.parse(mock.history.put![1]!.data);
        expect(putBody).to.exist;
        expect(putBody?.userGroups?.[0]?.userIds).lengthOf(1);
        expect(putBody?.userGroups?.[0]?.userIds?.[0]?.id).to.equal(mockExternalID);
      });

      it("should throw is try to set up travelPolicies for someone not in spotnana", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        // stub for Users
        vi.spyOn(Users, "getAllInOrg").mockResolvedValue({
          items: [
            {
              ID: "some-other-user",
            } as unknown as IUser,
          ],
          pagination: {
            first: null,
            next: null,
            offset: null,
            pages: 1,
            previous: null,
            previousOffset: null,
            limit: -1,
            totalItems: 0,
          },
        });
        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "ta-test-1",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.EMPLOYEE,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        const updatePoliciesForUserSpy = vi.spyOn(spotnanaTMC, "updatePoliciesForUser");
        let error;
        try {
          await spotnanaTMC.updateUser(
            {
              travelPolicies: [firstPolicyDetails.id],
              changes: ["travelPolicies"],
            },
            userObject,
          );
        } catch (e) {
          error = e;
        }

        expect(error).to.exist;

        // pass through to a call that updates policies
        expect(updatePoliciesForUserSpy).toHaveBeenCalledTimes(1);
        // no call made to spotnana
        expect(mock.history.post?.[1]).to.not.exist;
      });

      it("should add employee to TAs (company scope, all/employee users) during creation", async function () {
        addFeatureToggle("web.ui.travel.guestTraveler");
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        vi.spyOn(Users, "getBatchUsers_private").mockResolvedValue([
          ...usersForTravelArrangerTests,
          {
            ID: "ta-test-1",
            roles: [RoleCode.FM],
          } as unknown as IUser,
        ]);

        vi.spyOn(Users, "getAllInOrgPrivate").mockResolvedValue(
          usersForTravelArrangerTests.filter(({ roles }) =>
            roles.includes(RoleCode.travelArranger),
          ),
        );

        for (const user of usersForTravelArrangerTests) {
          mock
            .onPut(
              `https://apis.spotnana.com/v2/users/${
                user.integrationInfo!.spotnana!.externalID
              }/roles`,
            )
            .reply(200, {});
          mock
            .onGet(
              `https://apis.spotnana.com/v2/users/${
                user.integrationInfo!.spotnana!.externalID
              }/roles`,
            )
            .reply(200, {});
        }

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject = {
          ID: "ta-test-1",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [RoleCode.FM],
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        const { ID } = await spotnanaTMC.createUser(userObject);

        await spotnanaTMC.syncCreatedUser(ID, userObject);

        expect(mock.history.put?.[0]?.url).to.equal(
          "https://apis.spotnana.com/v2/users/ta_company_all/roles",
        );

        const arrangerForCompanyAll = JSON.parse(
          mock.history.put![0]!.data,
        ).roles[0].roleMetadata.travelArrangerMetadata.arrangerFor.map(
          (x: { userId: string }) => x.userId,
        );

        expect(arrangerForCompanyAll).to.have.deep.members([
          tmcUserID,
          "ta_company_all",
          "ta_company_employees",
          "ta_company_guests",
          "ta_costcenters_all",
          "ta_costcenters_employees",
          "ta_costcenters_guests",
          "guest",
          "employee",
        ]);

        expect(mock.history.put?.[1]?.url).to.equal(
          "https://apis.spotnana.com/v2/users/ta_company_employees/roles",
        );

        const arrangerForCompanyEmployees = JSON.parse(
          mock.history.put![1]!.data,
        ).roles[0].roleMetadata.travelArrangerMetadata.arrangerFor.map(
          (x: { userId: string }) => x.userId,
        );

        expect(arrangerForCompanyEmployees).to.have.deep.members([
          tmcUserID,
          "ta_company_all",
          "ta_company_employees",
          "ta_company_guests",
          "ta_costcenters_all",
          "ta_costcenters_employees",
          "ta_costcenters_guests",
          "employee",
        ]);
      });

      it("should add guest to TAs (company scope, all/guest users) during creation", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        vi.spyOn(Users, "getBatchUsers_private").mockResolvedValue([
          ...usersForTravelArrangerTests,
          {
            ID: "ta-test-1",
            roles: [RoleCode.guestTraveler],
          } as unknown as IUser,
        ]);

        vi.spyOn(Users, "getAllInOrgPrivate").mockResolvedValue(
          usersForTravelArrangerTests.filter(({ roles }) =>
            roles.includes(RoleCode.travelArranger),
          ),
        );

        for (const user of usersForTravelArrangerTests) {
          mock
            .onPut(
              `https://apis.spotnana.com/v2/users/${
                user.integrationInfo!.spotnana!.externalID
              }/roles`,
            )
            .reply(200, {});
          mock
            .onGet(
              `https://apis.spotnana.com/v2/users/${
                user.integrationInfo!.spotnana!.externalID
              }/roles`,
            )
            .reply(200, {});
        }

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject = {
          ID: "ta-test-1",
          cards: [],
          emailAddress: "test-user3@getcenter.com",
          firstName: "Center",
          lastName: "Testuser",
          orgID,
          loginID: "test-user3@getcenter.com",
          roles: [RoleCode.guestTraveler],
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        const { ID } = await spotnanaTMC.createUser(userObject);

        await spotnanaTMC.syncCreatedUser(ID, userObject);

        expect(mock.history.put?.[0]?.url).to.equal(
          "https://apis.spotnana.com/v2/users/ta_company_all/roles",
        );

        const arrangerForCompanyAll = JSON.parse(
          mock.history.put![0]!.data,
        ).roles[0].roleMetadata.travelArrangerMetadata.arrangerFor.map(
          (x: { userId: string }) => x.userId,
        );

        expect(arrangerForCompanyAll).to.have.deep.members([
          tmcUserID,
          "ta_company_all",
          "ta_company_employees",
          "ta_company_guests",
          "ta_costcenters_all",
          "ta_costcenters_employees",
          "ta_costcenters_guests",
          "guest",
          "employee",
        ]);

        expect(mock.history.put?.[2]?.url).to.equal(
          "https://apis.spotnana.com/v2/users/ta_company_guests/roles",
        );

        const arrangerForCompanyGuests = JSON.parse(
          mock.history.put![2]!.data,
        ).roles[0].roleMetadata.travelArrangerMetadata.arrangerFor.map(
          (x: { userId: string }) => x.userId,
        );

        expect(arrangerForCompanyGuests).to.have.deep.members([tmcUserID, "guest"]);
      });

      it("should sync TAs (costcenters scope)", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        vi.spyOn(Users, "getBatchUsers_private").mockResolvedValue([
          ...usersForTravelArrangerTests,
          {
            ID: "ta-test-1",
            roles: [RoleCode.guestTraveler],
          } as unknown as IUser,
        ]);

        vi.spyOn(Users, "getAllInOrgPrivate").mockResolvedValue(
          usersForTravelArrangerTests.filter(({ roles }) =>
            roles.includes(RoleCode.travelArranger),
          ),
        );

        for (const user of usersForTravelArrangerTests) {
          mock
            .onPut(
              `https://apis.spotnana.com/v2/users/${
                user.integrationInfo!.spotnana!.externalID
              }/roles`,
            )
            .reply(200, {});
          mock
            .onGet(
              `https://apis.spotnana.com/v2/users/${
                user.integrationInfo!.spotnana!.externalID
              }/roles`,
            )
            .reply(200, {});
        }

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        await spotnanaTMC.syncTravelArrangersRolesByUsersCenterIDs({
          event: SyncTravelArrangersRolesEventENUM.CostCenterUpdated,
          costCenterUpdateData: {
            costCenterID: "costcenter1",
            affectedUsersIDs: {
              currentCostCentersUsersIDs: [
                "ta_company_all",
                "ta_company_employees",
                "ta_company_guests",
                "ta_costcenters_all",
                "ta_costcenters_employees",
                "ta_costcenters_guests",
                "guest",
                "employee",
              ],
              deletedCostCentersUsersIDs: [],
            },
          },
        });

        console.log("mock.history", mock.history.put);

        expect(mock.history.put?.[3]?.url).to.equal(
          "https://apis.spotnana.com/v2/users/ta_costcenters_all/roles",
        );

        const arrangerForCostCentersAll = JSON.parse(
          mock.history.put![3]!.data,
        ).roles[0].roleMetadata.travelArrangerMetadata.arrangerFor.map(
          (x: { userId: string }) => x.userId,
        );

        expect(arrangerForCostCentersAll).to.have.deep.members([
          "ta_company_all",
          "ta_company_employees",
          "ta_company_guests",
          "ta_costcenters_all",
          "ta_costcenters_employees",
          "ta_costcenters_guests",
          "guest",
          "employee",
        ]);

        expect(mock.history.put?.[4]?.url).to.equal(
          "https://apis.spotnana.com/v2/users/ta_costcenters_guests/roles",
        );

        const arrangerForCostCentersGuests = JSON.parse(
          mock.history.put![4]!.data,
        ).roles[0].roleMetadata.travelArrangerMetadata.arrangerFor.map(
          (x: { userId: string }) => x.userId,
        );

        expect(arrangerForCostCentersGuests).to.have.deep.members(["guest"]);

        expect(mock.history.put?.[5]?.url).to.equal(
          "https://apis.spotnana.com/v2/users/ta_costcenters_employees/roles",
        );

        const arrangerForCostCentersEmployees = JSON.parse(
          mock.history.put![5]!.data,
        ).roles[0].roleMetadata.travelArrangerMetadata.arrangerFor.map(
          (x: { userId: string }) => x.userId,
        );

        expect(arrangerForCostCentersEmployees).to.have.deep.members([
          "ta_company_all",
          "ta_company_employees",
          "ta_company_guests",
          "ta_costcenters_all",
          "ta_costcenters_employees",
          "ta_costcenters_guests",
          "employee",
        ]);
        removeFeatureToggle("web.ui.travel.guestTraveler");
      });

      it("should not create a new user if try to update a persona from GUEST to EMPLOYEE", async function () {
        const orgID = "1234";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "first-guest@getcenter.com",
          firstName: "First",
          lastName: "Guest",
          orgID,
          loginID: "first-guest@getcenter.com",
          roles: [],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.GUEST,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        const spotnanaUser = {
          id: mockExternalID,
          persona: PersonaType.GUEST,
        };

        mock.onGet(`https://apis.spotnana.com/v2/users/${mockExternalID}`).reply(200, spotnanaUser);
        mock.onDelete(`https://apis.spotnana.com/v2/users/${mockExternalID}`).reply(204);

        const createUserSpy = vi.spyOn(spotnanaTMC, "createUser");
        const deleteUserSpy = vi.spyOn(spotnanaTMC, "deleteUser");

        try {
          await spotnanaTMC.updateUser(
            {
              spotnanaPersonaType: PersonaType.EMPLOYEE,
              changes: ["spotnanaPersonaType"],
            },
            userObject,
          );
        } catch (e) {
          expect(e, "updateUser should not return an error").to.not.exist;
        }

        expect(createUserSpy).not.toHaveBeenCalled();
        expect(deleteUserSpy).not.toHaveBeenCalled();
      });

      it("should throw if try to update a persona from EMPLOYEE to GUEST", async function () {
        const orgID = "1234";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "first-guest@getcenter.com",
          firstName: "First",
          lastName: "Guest",
          orgID,
          loginID: "first-guest@getcenter.com",
          roles: [],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.EMPLOYEE,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        const spotnanaUser = {
          id: mockExternalID,
          persona: PersonaType.EMPLOYEE,
        };

        mock.onGet(`https://apis.spotnana.com/v2/users/${mockExternalID}`).reply(200, spotnanaUser);

        try {
          await spotnanaTMC.updateUser(
            {
              spotnanaPersonaType: PersonaType.GUEST,
              changes: ["spotnanaPersonaType"],
            },
            userObject,
          );
        } catch (e) {
          expect(e, "We can't update a persona from EMPLOYEE to GUEST").to.exist;
        }
        expect(mock.history.put).to.lengthOf(0);
      });

      it("should update firstName", async function () {
        const orgID = "1234";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "first-guest@getcenter.com",
          firstName: "First",
          lastName: "Guest",
          orgID,
          loginID: "first-guest@getcenter.com",
          roles: [],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.GUEST,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        const spotnanaUser = {
          id: mockExternalID,
          persona: PersonaType.GUEST,
        };

        mock.onGet(`https://apis.spotnana.com/v2/users/${mockExternalID}`).reply(200, spotnanaUser);

        try {
          await spotnanaTMC.updateUser(
            {
              firstName: "second",
              changes: ["firstName"],
            },
            userObject,
          );
        } catch (e) {
          expect(e, "updateUser should not return an error").to.not.exist;
        }

        expect(mock.history.put).to.lengthOf(2);
        expect(mock.history.post).to.lengthOf(0);
      });

      it("should reactivate user", async function () {
        const orgID = "1234";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );
        const spotnanaUser = {
          id: mockExternalID,
        };

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "first-guest@getcenter.com",
          firstName: "First",
          lastName: "Guest",
          orgID,
          loginID: "first-guest@getcenter.com",
          roles: [],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.GUEST,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        mock
          .onPost(`https://apis.spotnana.com/v2/users/${mockExternalID}/activate`)
          .reply(200, spotnanaUser);

        const syncTravelArrangersRolesByUsersCenterIDsSpy = vi.spyOn(
          spotnanaTMC,
          "syncTravelArrangersRolesByUsersCenterIDs",
        );
        const updateTravelArrangerOrTravelManagerRolesSpy = vi.spyOn(
          spotnanaTMC,
          "updateTravelArrangerOrTravelManagerRoles",
        );

        try {
          await spotnanaTMC.activateUser(mockExternalID, userObject);
          await spotnanaTMC.syncCreatedUser(mockExternalID, userObject);
        } catch (e) {
          expect(e, "activateUser should not return an error").to.not.exist;
        }

        // pass through to a call that creates a new user
        expect(syncTravelArrangersRolesByUsersCenterIDsSpy).toHaveBeenCalledTimes(1);
        expect(updateTravelArrangerOrTravelManagerRolesSpy).not.toHaveBeenCalled();
      });

      it("should reactivate travel arranger", async function () {
        const orgID = "1234";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: spotnanaExistingOrgID,
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );
        const spotnanaUser = {
          id: mockExternalID,
        };

        const userObject: IUser = {
          ID: "test",
          cards: [],
          emailAddress: "travel-arranger@getcenter.com",
          firstName: "Travel",
          lastName: "Arranger",
          orgID,
          loginID: "travel-arranger@getcenter.com",
          roles: [RoleCode.travelArranger],
          integrationInfo: {
            spotnana: {
              externalID: mockExternalID,
              persona: PersonaType.EMPLOYEE,
            },
          },
          hasToggle: () => true,
          hasRole: () => true,
          highestRole: () => RoleCode.FM,
        };

        mock
          .onPost(`https://apis.spotnana.com/v2/users/${mockExternalID}/activate`)
          .reply(200, spotnanaUser);

        const syncTravelArrangersRolesByUsersCenterIDsSpy = vi.spyOn(
          spotnanaTMC,
          "syncTravelArrangersRolesByUsersCenterIDs",
        );
        const updateTravelArrangerOrTravelManagerRolesSpy = vi.spyOn(
          spotnanaTMC,
          "updateTravelArrangerOrTravelManagerRoles",
        );

        try {
          await spotnanaTMC.activateUser(mockExternalID, userObject);
          await spotnanaTMC.syncCreatedUser(mockExternalID, userObject);
        } catch (e) {
          expect(e, "activateUser should not return an error").to.not.exist;
        }

        // // pass through to a call that creates a new user
        expect(syncTravelArrangersRolesByUsersCenterIDsSpy).toHaveBeenCalledTimes(1);
        expect(updateTravelArrangerOrTravelManagerRolesSpy).toHaveBeenCalledTimes(1);
      });
    });

    describe("Spotnana token refresh", () => {
      it("should try to re-auth and retry if get a 401", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: "test",
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };
        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const getTokenSpy = vi.spyOn(spotnanaTMC, "getToken");
        const orgTripsResp = { trips: [] };

        mock
          .onPost("https://apis.spotnana.com/v2/list-organisation-trips")
          .replyOnce(401, {
            timestamp: Time.now(),
            status: 999,
            error: "None",
            exception: "com.spotnana.exceptions.SpotnanaRuntimeException",
            errorCode: "USER_NOT_AUTHENTICATED",
          })
          .onPost("https://apis.spotnana.com/v2/list-organisation-trips")
          .reply(200, orgTripsResp);

        const orgTrips = await spotnanaTMC.listOrganizationTrips();

        expect(getTokenSpy).toHaveBeenCalledTimes(2);
        // called with possible cache
        expect(getTokenSpy).toHaveBeenNthCalledWith(1);
        // called cause unauthorized
        expect(getTokenSpy).toHaveBeenNthCalledWith(2, true);

        expect(orgTrips).to.deep.equal(orgTripsResp.trips);
      });

      it("should try to re-auth and retry if get a 401 even if error response does not match expected format", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: "test",
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };

        const unexpected401ResponseBody = {};
        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const getTokenSpy = vi.spyOn(spotnanaTMC, "getToken");
        const orgTripsResp = { trips: [] };

        mock
          .onPost("https://apis.spotnana.com/v2/list-organisation-trips")
          .replyOnce(401, unexpected401ResponseBody)
          .onPost("https://apis.spotnana.com/v2/list-organisation-trips")
          .reply(200, orgTripsResp);

        const orgTrips = await spotnanaTMC.listOrganizationTrips();

        expect(getTokenSpy).toHaveBeenCalledTimes(2);
        // called with possible cache
        expect(getTokenSpy).toHaveBeenNthCalledWith(1);

        // called cause unauthorized
        expect(getTokenSpy).toHaveBeenNthCalledWith(2, true);

        expect(orgTrips).to.deep.equal(orgTripsResp.trips);
      });

      it("should only try to auth 3 times before giving up", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: "test",
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };
        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const getTokenSpy = vi.spyOn(spotnanaTMC, "getToken");

        mock.onPost("https://apis.spotnana.com/v2/list-organisation-trips").reply(401, {
          timestamp: Time.now(),
          status: 999,
          error: "None",
          exception: "com.spotnana.exceptions.SpotnanaRuntimeException",
          errorCode: "USER_NOT_AUTHENTICATED",
        });
        let errorResp, orgTrips;
        try {
          orgTrips = await spotnanaTMC.listOrganizationTrips();
        } catch (err) {
          errorResp = err;
        }

        expect(getTokenSpy).toHaveBeenCalledTimes(3);
        // called with possible cache
        expect(getTokenSpy).toHaveBeenNthCalledWith(1);
        expect(getTokenSpy).toHaveBeenNthCalledWith(2, true);
        expect(getTokenSpy).toHaveBeenNthCalledWith(3, true);

        expect(errorResp).to.exist;
        expect(orgTrips).not.to.exist;
      });

      it("should process token refresh correctly", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: "test",
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };
        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        const newToken = "new-token";
        mock.onPost("https://apis.spotnana.com/get-auth-token").reply(200, {
          token: newToken,
        });

        let didRefreshToken = false;
        const getTokenSpy = vi.spyOn(spotnanaTMC, "getToken");

        mock.onPost("https://apis.spotnana.com/v2/list-organisation-trips").reply(function (
          config: any,
        ) {
          // `config` is the axios config and contains things like the url

          if (config.headers.authorization === `Bearer ${testToken}`) {
            // return an array in the form of [status, data, headers]
            return [
              401,
              {
                timestamp: Time.now(),
                status: 999,
                error: "None",
                exception: "com.spotnana.exceptions.SpotnanaRuntimeException",
                errorCode: "USER_NOT_AUTHENTICATED",
              },
            ];
          } else if (config.headers.authorization === `Bearer ${newToken}`) {
            didRefreshToken = true;
            return [
              200,
              [
                {
                  tripId: "165996",
                  tripName: "Trip 02082022 for Center card",
                  tripDescription: "-Updated(03/15/22)",
                },
              ],
            ];
          }
          throw new Error("Undefined test case for this mock");
        });

        let errorResp, orgTrips;
        try {
          orgTrips = await spotnanaTMC.listOrganizationTrips();
        } catch (err) {
          errorResp = err;
        }

        expect(didRefreshToken, "Token did not refresh").to.equal(true);
        expect(getTokenSpy).toHaveBeenCalledTimes(2);
        // called with possible cache
        expect(getTokenSpy).toHaveBeenNthCalledWith(1);
        expect(getTokenSpy).toHaveBeenNthCalledWith(2, true);

        expect(errorResp).to.not.exist;
        expect(orgTrips).to.exist;
      });
    });

    describe("Timeout", function () {
      it("throw on timeout", async function () {
        const orgID = "000";
        const orgObject: Partial<IOrganization> = {
          ID: orgID,
          partnerFields: {
            spotnana: {
              orgID: "test",
              legalEntityID: "legalTest",
              name: "spotnana",
              label: "test",
            },
          },
        };
        const spotnanaTMC = BaseTMC.createTMCClient(
          ctx,
          TMCName.spotnana,
          orgObject as IOrganization,
          secretsManagerStub,
        );

        mock.onPost("https://apis.spotnana.com/v2/list-organisation-trips").timeout();

        let orgTrips;
        let err;
        try {
          orgTrips = await spotnanaTMC.listOrganizationTrips();
        } catch (e) {
          err = e;
        }
        expect(orgTrips, "no response").not.to.exist;
        expect(err, "error was thrown").to.exist;
      });
    });
  });
});
