import _ from "lodash";
import { afterAll, afterEach, beforeAll, beforeEach, describe, it, vi } from "vitest";

import { Users } from "@core/center-sdk";
import type { IPaginatedResponseMeta, IUser } from "@core/common";
import { BaseTMC, type SpotnanaTMC } from "@core/tmcs";

import { UserEventStore } from "../EventStore";
import { api, callAPI, setup, spender, teardown } from "./setup-legacy-tests";
import spotnanaUserListResponse from "./spotnanaData/userListResponse.json";
import { EventBus, SimpleSpotnanaMock, TMCClientMock } from "./utils";

describe.sequential("TMC Organization", () => {
  beforeAll(setup);
  afterAll(teardown);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("TMC organization create tests", () => {
    it("should create new organization", async ({ expect }) => {
      const baseTMCStub = vi.spyOn(BaseTMC, "createTMCClient");
      baseTMCStub.mockReturnValue(SimpleSpotnanaMock as unknown as SpotnanaTMC);

      const orgsCount = SimpleSpotnanaMock.allOrgs.length;
      const orgObject = {
        ID: "be5d9d18-c782-4f59-be2d-43b7f3c6d940",
        partnerFields: {
          spotnana: {
            name: "spotnana",
            orgID: "",
            spotnanaData: {
              action: "create",
            },
          },
        },
      };

      await EventBus.mockEvent(api, "organization", "upsert", "67890", orgObject).catch((err) => {
        expect(err).to.not.exist;
      });

      expect(SimpleSpotnanaMock.allOrgs.length).to.equal(orgsCount + 1);
    });

    it("should not create a new organization and try merging users if org exists on TMC side", async ({
      expect,
    }) => {
      // Configuring mock for this specific scenario, since "vi" doesn't support call params preservation
      const orgName = "existingTMCOrgID";
      SimpleSpotnanaMock.orgName = orgName;

      const stubbedEventstore = vi.spyOn(UserEventStore, "writeEvent");

      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue(
        SimpleSpotnanaMock as unknown as SpotnanaTMC,
      );

      vi.spyOn(Users, "getAllUsers").mockResolvedValue({
        items: [spender as IUser],
        pagination: {} as IPaginatedResponseMeta,
      });

      const partnerFields = {
        spotnana: {
          name: "spotnana",
          orgID: orgName,
          spotnanaData: {
            action: "create",
            linkedToExistingOrg: true,
          },
        },
      };
      const orgsCount = SimpleSpotnanaMock.allOrgs.length;

      const orgObject = {
        ID: "be5d9d18-c782-4f59-be2d-43b7f3c6d940",
        partnerFields,
        changes: ["partnerFields"],
      };

      await EventBus.mockEvent(api, "organization", "upsert", "67890", orgObject).catch((err) => {
        expect(err).to.not.exist;
      });

      const userUpdate = {
        ID: spender.ID,
        integrationInfo: {
          spotnana: {
            externalID: spotnanaUserListResponse[0]?.userBasicInfo.userOrgId.userId.id,
            persona: "EMPLOYEE",
          },
        },
      };
      expect(stubbedEventstore).toHaveBeenCalledTimes(1);
      expect(stubbedEventstore.mock.calls?.[0]?.[2]).to.deep.equal(userUpdate);
      expect(SimpleSpotnanaMock.allOrgs.length).to.equal(orgsCount);
    });

    it("should return an error when orgID does not exist", async ({ expect }) => {
      const baseTMCStub = vi.spyOn(BaseTMC, "createTMCClient");
      baseTMCStub.mockReturnValue(SimpleSpotnanaMock as unknown as SpotnanaTMC);

      const orgObject = {
        ID: "be5d9d18-c782-4f59-be2d-43b7f3c6d940",
        partnerFields: {
          spotnana: {
            name: "spotnana",
            orgID: "",
            spotnanaData: {
              action: "create",
              linkedToExistingOrg: true,
            },
          },
        },
      };

      await EventBus.mockEvent(api, "organization", "upsert", "67890", orgObject).catch((err) => {
        expect(err).to.exist;
        expect(err.message).to.equal("OrgID doesn`t exist in Center");
      });
    });

    it("should not update organization without orgID", async ({ expect }) => {
      const baseTMCStub = vi.spyOn(BaseTMC, "createTMCClient");
      baseTMCStub.mockReturnValue(SimpleSpotnanaMock as unknown as SpotnanaTMC);

      const orgObject = {
        ID: "be5d9d18-c782-4f59-be2d-43b7f3c6d940",
        partnerFields: {
          spotnana: {
            name: "spotnana",
            orgID: "",
            legalEntityID: "legalEntityID",
            spotnanaData: {
              action: "update",
              linkedToExistingOrg: true,
            },
          },
        },
      };

      await EventBus.mockEvent(api, "organization", "upsert", "67890", orgObject).catch((err) => {
        expect(err).to.exist;
        expect(err.message).to.equal(
          "Error updating TMC org: Error: Spotnana orgID can not be empty",
        );
      });
    });

    it("should not update organization without existing orgID", async ({ expect }) => {
      const baseTMCStub = vi.spyOn(BaseTMC, "createTMCClient");
      baseTMCStub.mockReturnValue(SimpleSpotnanaMock as unknown as SpotnanaTMC);

      const orgObject = {
        ID: "be5d9d18-c782-4f59-be2d-43b7f3c6d940",
        partnerFields: {
          spotnana: {
            name: "spotnana",
            orgID: "test",
            legalEntityID: "legalEntityID",
            spotnanaData: {
              action: "update",
              linkedToExistingOrg: true,
            },
          },
        },
      };

      await EventBus.mockEvent(api, "organization", "upsert", "67890", orgObject).catch((err) => {
        expect(err).to.exist;
        expect(err.message).to.equal(
          "Error updating TMC org: Error: Organization with ID test does not exist in spotnana",
        );
      });
    });

    it("should update organization", async ({ expect }) => {
      const baseTMCStub = vi.spyOn(BaseTMC, "createTMCClient");
      baseTMCStub.mockReturnValue(SimpleSpotnanaMock as unknown as SpotnanaTMC);

      const orgObject = {
        ID: "be5d9d18-c782-4f59-be2d-43b7f3c6d940",
        partnerFields: {
          spotnana: {
            name: "spotnana",
            orgID: "orgID",
            legalEntityID: "legalEntityID",
            spotnanaData: {
              action: "update",
              linkedToExistingOrg: true,
            },
          },
        },
      };

      await EventBus.mockEvent(api, "organization", "upsert", "67890", orgObject).catch((err) => {
        expect(err).to.not.exist;
      });

      expect(SimpleSpotnanaMock.updatedOrgs.length).to.equal(1);
    });
  });
});

describe("Spotnana organization API tests", () => {
  beforeEach(() => {
    const createTMCClientMock = vi.spyOn(BaseTMC, "createTMCClient");
    createTMCClientMock.mockReturnValue({
      getOrganizationByID: async (spotnanaOrgID) => {
        return await TMCClientMock.getOrganizationByID(spotnanaOrgID);
      },
    } as unknown as SpotnanaTMC);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("GET /tmc/organization/{orgID}", async ({ expect }) => {
    const request: any = {
      httpMethod: "GET",
      url: "/v3.0/tmc/organization/{orgID}",
      pathParams: { orgID: "orgID" },
      queryParams: { tmc: "spotnana" },
    };

    const expected = await TMCClientMock.getOrganizationByID("test");
    expect(expected).to.exist;
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
  });

  it("GET /tmc/organization/{orgID} no orgTMCName", async ({ expect }) => {
    const request: any = {
      httpMethod: "GET",
      url: "/v3.0/tmc/organization/{orgID}",
      pathParams: { orgID: "orgID" },
      queryParams: { tmc: "spotnana" },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
  });
});
