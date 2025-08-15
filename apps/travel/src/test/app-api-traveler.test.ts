import { afterAll, describe, vi } from "vitest";

import { TravelDataUtils, Users } from "@core/center-sdk";
import { fake } from "@core/fake-data";
import { Expect, type ILambdaErrorBody } from "@core/test-utils";
import { BaseTMC, type SpotnanaTMC } from "@core/tmcs";

import { travelPersonalInfo, travelPreferences } from "./mocks";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";
import spotnanaUserListResponse from "./spotnanaData/userListResponse.json";

describe("API - Traveler", () => {
  afterAll(teardown);

  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: false });

    context.ctx.user = context.testUsers.travelManager;

    vi.spyOn(Users, "getUserByID").mockRejectedValue("not implemented for test");

    return runAfter;
  });

  describe("Get personal info", () => {
    it("GET /v3.0/traveler should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.getPersonalInfo<ILambdaErrorBody>();
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("GET /v3.0/traveler should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getPersonalInfo<ILambdaErrorBody>({ tmc: "spotnana" });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("GET /v3.0/traveler/{userID} should fail if no integrationInfo was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};
      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.getPersonalInfo<ILambdaErrorBody>({ tmc: "spotnana" });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Error getting tmc user ID by tmc = spotnana",
      );
    });

    it("GET /v3.0/traveler should return traveler personal info for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getTraveler() {
          return Promise.resolve(travelPersonalInfo());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.getPersonalInfo({ tmc: "spotnana" });
      expect(response.statusCode).to.be.equal(200);
    });

    it("GET /v3.0/traveler/me should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.getPersonalInfoMe<ILambdaErrorBody>();
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("GET /v3.0/traveler/me should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getPersonalInfoByID<ILambdaErrorBody>(ctx.user.ID, {
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("GET /v3.0/traveler/me should fail if no integrationInfo was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};
      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.getPersonalInfoByID<ILambdaErrorBody>(ctx.user.ID, {
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Error getting tmc user ID by tmc = spotnana",
      );
    });

    it("GET /v3.0/traveler/me should return traveler personal info for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getTraveler() {
          return Promise.resolve(travelPersonalInfo());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.getPersonalInfoByID(ctx.user.ID, { tmc: "spotnana" });
      expect(response.statusCode).to.be.equal(200);
    });

    it("GET /v3.0/traveler/{userID} should fail if tmc was not provided", async ({
      expect,
      travelerApi,
      ctx,
    }) => {
      const response = await travelerApi.getPersonalInfoByID<ILambdaErrorBody>(ctx.user.ID, {});
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("GET /v3.0/traveler/{userID} should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getPersonalInfoByID<ILambdaErrorBody>(ctx.user.ID, {
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("GET /v3.0/traveler/{userID} should fail if no integrationInfo was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};
      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.getPersonalInfoByID<ILambdaErrorBody>(ctx.user.ID, {
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Error getting tmc user ID by tmc = spotnana",
      );
    });

    it("GET /v3.0/traveler/{userID} should return traveler personal info for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getTraveler() {
          return Promise.resolve(travelPersonalInfo());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.getPersonalInfoByID(ctx.user.ID, { tmc: "spotnana" });
      expect(response.statusCode).to.be.equal(200);
    });
  });

  describe("Update personal info", () => {
    const personalInfoUpdateRequest = {
      spotnana: {
        dob: {
          iso8601: "2017-07-22",
        },
      },
    };

    it("PUT /v3.0/traveler should fail if tmc was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};
      const response =
        await travelerApi.updatePersonalInfo<ILambdaErrorBody>(personalInfoUpdateRequest);
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("PUT /v3.0/traveler should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updatePersonalInfo<ILambdaErrorBody>(
        personalInfoUpdateRequest,
        {
          tmc: "spotnana",
        },
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("PUT /v3.0/traveler should fail if no integrationInfo was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};
      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.updatePersonalInfo<ILambdaErrorBody>(
        personalInfoUpdateRequest,
        {
          tmc: "spotnana",
        },
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Error getting tmc user ID by tmc = spotnana",
      );
    });

    it("PUT /v3.0/traveler should update traveler personal info for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getTraveler() {
          return Promise.resolve(travelPersonalInfo());
        },
        updateTraveler() {
          return Promise.resolve(travelPersonalInfo());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.updatePersonalInfo(personalInfoUpdateRequest, {
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(200);
    });

    it("PUT /v3.0/traveler/me should fail if tmc was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};
      const response =
        await travelerApi.updatePersonalInfoMe<ILambdaErrorBody>(personalInfoUpdateRequest);
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("PUT /v3.0/traveler/me should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updatePersonalInfoMe<ILambdaErrorBody>(
        personalInfoUpdateRequest,
        {
          tmc: "spotnana",
        },
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("PUT /v3.0/traveler/me should fail if no integrationInfo was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};
      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.updatePersonalInfoMe<ILambdaErrorBody>(
        personalInfoUpdateRequest,
        {
          tmc: "spotnana",
        },
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Error getting tmc user ID by tmc = spotnana",
      );
    });

    it("PUT /v3.0/traveler/me should update traveler personal info for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getTraveler() {
          return Promise.resolve(travelPersonalInfo());
        },
        updateTraveler() {
          return Promise.resolve(travelPersonalInfo());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.updatePersonalInfoMe(personalInfoUpdateRequest, {
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(200);
    });

    it("PUT /v3.0/traveler/{userID} should fail if tmc was not provided", async ({
      ctx,
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.updatePersonalInfoByID<ILambdaErrorBody>(
        personalInfoUpdateRequest,
        {},
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("PUT /v3.0/traveler/{userID} should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updatePersonalInfoByID<ILambdaErrorBody>(
        personalInfoUpdateRequest,
        { tmc: "spotnana" },
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("PUT /v3.0/traveler/{userID} should fail if no integrationInfo was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};
      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.updatePersonalInfoByID<ILambdaErrorBody>(
        personalInfoUpdateRequest,
        { tmc: "spotnana" },
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Error getting tmc user ID by tmc = spotnana",
      );
    });

    it("PUT /v3.0/traveler/{userID} should update traveler personal info for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getTraveler() {
          return Promise.resolve(travelPersonalInfo());
        },
        updateTraveler() {
          return Promise.resolve(travelPersonalInfo());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.updatePersonalInfoByID(
        personalInfoUpdateRequest,
        { tmc: "spotnana" },
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(200);
    });
  });

  describe("Get travel preferences", () => {
    it("GET /v3.0/travelPreferences should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.getTravelPreferences<ILambdaErrorBody>({});
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("GET /v3.0/travelPreferences should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getTravelPreferences<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("GET /v3.0/travelPreferences should fail if no integrationInfo was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.getTravelPreferences<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Error getting tmc user ID by tmc = spotnana",
      );
    });

    it("GET /v3.0/travelPreferences should return travel preferences for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getTravelPreferences() {
          return Promise.resolve(travelPreferences());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.getTravelPreferences({ tmc: "spotnana" });
      expect(response.statusCode).to.be.equal(200);
    });

    it("GET /v3.0/traveler/me/travelPreferences should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.getTravelPreferencesMe<ILambdaErrorBody>({});
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("GET /v3.0/traveler/me/travelPreferences should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getTravelPreferencesMe<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("GET /v3.0/traveler/me/travelPreferences should fail if no integrationInfo was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.getTravelPreferencesMe<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Error getting tmc user ID by tmc = spotnana",
      );
    });

    it("GET /v3.0/traveler/me/travelPreferences should return travel preferences for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getTravelPreferences() {
          return Promise.resolve(travelPreferences());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.getTravelPreferencesMe({ tmc: "spotnana" });
      expect(response.statusCode).to.be.equal(200);
    });

    it("GET /v3.0/traveler/{userID/travelPreferences should fail if tmc was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getTravelPreferencesByID<ILambdaErrorBody>(
        {},
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("GET /v3.0/traveler/{userID/travelPreferences should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getTravelPreferencesByID<ILambdaErrorBody>(
        { tmc: "spotnana" },
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("GET /v3.0/traveler/{userID/travelPreferences should fail if no integrationInfo was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.getTravelPreferencesByID<ILambdaErrorBody>(
        { tmc: "spotnana" },
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Error getting tmc user ID by tmc = spotnana",
      );
    });

    it("GET /v3.0/traveler/{userID/travelPreferences should return travel preferences for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getTravelPreferences() {
          return Promise.resolve(travelPreferences());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.getTravelPreferencesByID({ tmc: "spotnana" }, ctx.user.ID);
      expect(response.statusCode).to.be.equal(200);
    });
  });

  describe("Update travel preferences", () => {
    const travelPreferencesUpdateRequest = {
      spotnana: {
        preferences: {
          airPref: {
            airlinePrefs: [
              {
                airlines: ["string"],
                flightType: "DOMESTIC",
              },
            ],
          },
        },
      },
    };

    it("PUT /v3.0/traveler/me/travelPreferences should fail if tmc was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};
      const response = await travelerApi.updateTravelPreferencesMe<ILambdaErrorBody>(
        travelPreferencesUpdateRequest,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("PUT /v3.0/traveler/me/travelPreferences should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updateTravelPreferencesMe<ILambdaErrorBody>(
        travelPreferencesUpdateRequest,
        {
          tmc: "spotnana",
        },
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("PUT /v3.0/traveler/me/travelPreferences should fail if no integrationInfo was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};
      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.updateTravelPreferencesMe<ILambdaErrorBody>(
        travelPreferencesUpdateRequest,
        {
          tmc: "spotnana",
        },
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Error getting tmc user ID by tmc = spotnana",
      );
    });

    it("PUT /v3.0/traveler/me/travelPreferences should update travel preferences for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getTravelPreferences() {
          return Promise.resolve(travelPreferences());
        },
        updateTravelPreferences() {
          return Promise.resolve();
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.updateTravelPreferencesMe(travelPreferencesUpdateRequest, {
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(200);
    });

    it("PUT /v3.0/traveler/{userID/travelPreferences should fail if tmc was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};
      const response = await travelerApi.updateTravelPreferencesByID<ILambdaErrorBody>(
        travelPreferencesUpdateRequest,
        {},
        null as unknown as string, // force bad data
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("PUT /v3.0/traveler/{userID/travelPreferences should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updateTravelPreferencesByID<ILambdaErrorBody>(
        travelPreferencesUpdateRequest,
        {
          tmc: "spotnana",
        },
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("PUT /v3.0/traveler/{userID/travelPreferences should fail if no integrationInfo was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {};
      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.updateTravelPreferencesByID<ILambdaErrorBody>(
        travelPreferencesUpdateRequest,
        {
          tmc: "spotnana",
        },
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Error getting tmc user ID by tmc = spotnana",
      );
    });

    it("PUT /v3.0/traveler/{userID/travelPreferences should update travel preferences for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getTravelPreferences() {
          return Promise.resolve(travelPreferences());
        },
        updateTravelPreferences() {
          return Promise.resolve();
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.updateTravelPreferencesByID(
        travelPreferencesUpdateRequest,
        {
          tmc: "spotnana",
        },
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(200);
    });
  });

  describe("Get email preferences", () => {
    it("GET /v3.0/emailPreferences/{userID} should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.getEmailPreferences<ILambdaErrorBody>();
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("GET /v3.0/emailPreferences should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getEmailPreferences<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("GET /v3.0/emailPreferences should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = null as unknown as string;
      const response = await travelerApi.getEmailPreferences<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/emailPreferences should fail if incorrect orgID", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = "incorrect_orgID";
      const response = await travelerApi.getEmailPreferences<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/emailPreferences should return email preferences for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getNotificationPreferences() {
          return Promise.resolve(fake.travel.getNotificationPreferences("test@mail.com"));
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.getEmailPreferences({ tmc: "spotnana" });
      expect(response.statusCode).to.be.equal(200);
    });

    it("GET /v3.0/traveler/me/emailPreferences should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.getEmailPreferencesMe<ILambdaErrorBody>();
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("GET /v3.0/traveler/me/emailPreferences should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getEmailPreferencesMe<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("GET /v3.0/traveler/me/emailPreferences should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = null as unknown as string; // force bad data
      const response = await travelerApi.getEmailPreferencesMe<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/traveler/me/emailPreferences should fail if incorrect orgID", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = "incorrect_orgID";
      const response = await travelerApi.getEmailPreferencesMe<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/traveler/me/emailPreferences should return email preferences for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getNotificationPreferences() {
          return Promise.resolve(fake.travel.getNotificationPreferences("test@mail.com"));
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.getEmailPreferencesMe({ tmc: "spotnana" });
      expect(response.statusCode).to.be.equal(200);
    });

    it("GET /v3.0/traveler/{userID}/emailPreferences should fail if tmc was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getEmailPreferencesByID<ILambdaErrorBody>(ctx.user.ID);
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("GET /v3.0/traveler/{userID}/emailPreferences should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getEmailPreferencesByID<ILambdaErrorBody>(ctx.user.ID, {
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("GET /v3.0/traveler/{userID}/emailPreferences should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID, ID } = ctx.user;
      ctx.user.orgID = null as unknown as string; // force bad data
      const response = await travelerApi.getEmailPreferencesByID<ILambdaErrorBody>(ID, {
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/traveler/{userID}/emailPreferences should fail if incorrect orgID", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID, ID } = ctx.user;
      ctx.user.orgID = "incorrect_orgID";
      const response = await travelerApi.getEmailPreferencesByID<ILambdaErrorBody>(ID, {
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/traveler/{userID}/emailPreferences should return email preferences for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getNotificationPreferences() {
          return Promise.resolve(fake.travel.getNotificationPreferences("test@mail.com"));
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.getEmailPreferencesByID(ctx.user.ID, {
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(200);
    });
  });

  describe("Get loyalty programs", () => {
    it("GET /v3.0/loyaltyPrograms should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.getLoyaltyPrograms<ILambdaErrorBody>({});
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("GET /v3.0/loyaltyPrograms should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getLoyaltyPrograms<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("GET /v3.0/loyaltyPrograms should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = null as unknown as string; // force bad data
      const response = await travelerApi.getLoyaltyPrograms<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Missing required parameter 'orgid'.",
      );
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/loyaltyPrograms should fail if incorrect user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID, ID } = ctx.user;
      ctx.user.orgID = "incorrect_orgID";
      const response = await travelerApi.getLoyaltyPrograms<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ID}`,
      );
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/loyaltyPrograms should return userLoyaltyPrograms data", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getLoyaltyPrograms() {
          return Promise.resolve(fake.travel.getLoyaltyPrograms());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.getLoyaltyPrograms({ tmc: "spotnana" });
      expect(response.statusCode).to.be.equal(200);
      expect(response.body?.spotnana).to.exist;
      Expect.exists(response.body?.spotnana);
      const data = response.body.spotnana;
      expect(data.length).to.be.equal(2);
      expect(data?.[0]?.id).to.be.equal("2323223");
      expect(data?.[0]?.issuedBy).to.be.equal("AR");
      expect(data?.[0]?.type).to.be.equal("AIR");
      // @ts-expect-error TS2339
      expect(data?.[0]?.name).to.be.equal("Aerolíneas Argentinas");
    });

    it("GET /v3.0/traveler/me/loyaltyPrograms should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      // @ts-expect-error TS2345
      const response = await travelerApi.getLoyaltyProgramsMe<ILambdaErrorBody>(null);
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("GET /v3.0/traveler/me/loyaltyPrograms should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getLoyaltyProgramsMe<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("GET /v3.0/traveler/me/loyaltyPrograms should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = null as unknown as string; // force bad data
      const response = await travelerApi.getLoyaltyProgramsMe<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Missing required parameter 'orgid'.",
      );
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/traveler/me/loyaltyPrograms should fail if incorrect user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID, ID } = ctx.user;
      ctx.user.orgID = "incorrect_orgID";
      const response = await travelerApi.getLoyaltyProgramsMe<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ID}`,
      );
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/traveler/me/loyaltyPrograms should return userLoyaltyPrograms data", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getLoyaltyPrograms() {
          return Promise.resolve(fake.travel.getLoyaltyPrograms());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.getLoyaltyProgramsMe({ tmc: "spotnana" });
      expect(response.body?.spotnana).to.exist;
      Expect.exists(response.body?.spotnana);

      const data = response.body.spotnana;
      expect(response.statusCode).to.be.equal(200);
      expect(data.length).to.be.equal(2);
      expect(data?.[0]?.id).to.be.equal("2323223");
      expect(data?.[0]?.issuedBy).to.be.equal("AR");
      expect(data?.[0]?.type).to.be.equal("AIR");
    });

    it("GET /v3.0/traveler/{userID}/loyaltyPrograms should fail if tmc was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getLoyaltyProgramsByID<ILambdaErrorBody>(
        undefined,
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("GET /v3.0/traveler/{userID}/loyaltyPrograms should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.getLoyaltyProgramsByID<ILambdaErrorBody>(
        { tmc: "spotnana" },
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("GET /v3.0/traveler/{userID}/loyaltyPrograms should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID, ID } = ctx.user;
      ctx.user.orgID = null as unknown as string; // force bad data
      const response = await travelerApi.getLoyaltyProgramsByID<ILambdaErrorBody>(
        { tmc: "spotnana" },
        ID,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Missing required parameter 'orgid'.",
      );
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/traveler/{userID}/loyaltyPrograms should fail if incorrect user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID, ID } = ctx.user;
      ctx.user.orgID = "incorrect_orgID";
      const response = await travelerApi.getLoyaltyProgramsByID<ILambdaErrorBody>(
        { tmc: "spotnana" },
        ID,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ID}`,
      );
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/traveler/{userID}/loyaltyPrograms should return userLoyaltyPrograms data", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getLoyaltyPrograms() {
          return Promise.resolve(fake.travel.getLoyaltyPrograms());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.getLoyaltyProgramsByID({ tmc: "spotnana" }, ctx.user.ID);
      expect(response.statusCode).to.be.equal(200);
      const data = response.body?.spotnana;
      expect(data?.length).to.be.equal(2);
      expect(data?.[0]?.id).to.be.equal("2323223");
      expect(data?.[0]?.issuedBy).to.be.equal("AR");
      expect(data?.[0]?.type).to.be.equal("AIR");
    });
  });

  describe("Get loyalty programs options (air/hotel/car)", () => {
    it("GET /v3.0/airLoyaltyProgramsList should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      // @ts-expect-error TS2345
      const response = await travelerApi.getAirLoyaltyProgramsList<ILambdaErrorBody>(null);
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. TMC was not provided");
    });

    it("GET /v3.0/hotelLoyaltyProgramsList should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      // @ts-expect-error TS2345
      const response = await travelerApi.getHotelLoyaltyProgramsList<ILambdaErrorBody>(null);
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. TMC was not provided");
    });

    it("GET /v3.0/carLoyaltyProgramsList should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      // @ts-expect-error TS2345
      const response = await travelerApi.getCarLoyaltyProgramsList<ILambdaErrorBody>(null);
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. TMC was not provided");
    });

    it("GET /v3.0/airLoyaltyProgramsList should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = null as unknown as string; // force bad data
      const response = await travelerApi.getAirLoyaltyProgramsList<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Missing required parameter 'orgid'.",
      );
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/hotelLoyaltyProgramsList should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = null as unknown as string; // force bad data
      const response = await travelerApi.getHotelLoyaltyProgramsList<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Missing required parameter 'orgid'.",
      );
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/carLoyaltyProgramsList should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = null as unknown as string; // force bad data
      const response = await travelerApi.getCarLoyaltyProgramsList<ILambdaErrorBody>({
        tmc: "spotnana",
      });
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        "Invalid request. Missing required parameter 'orgid'.",
      );
      ctx.user.orgID = orgID;
    });

    it("GET /v3.0/airLoyaltyProgramsList should return userLoyaltyPrograms data", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getAirLoyaltyPrograms() {
          return Promise.resolve(fake.travel.getAirLoyaltyPrograms());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.getAirLoyaltyProgramsList({ tmc: "spotnana" });
      expect(response.statusCode).to.be.equal(200);
      expect(response.body?.length).to.be.equal(4);
    });

    it("GET /v3.0/hotelLoyaltyProgramsList should return userLoyaltyPrograms data", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getHotelLoyaltyPrograms() {
          return Promise.resolve(fake.travel.getHotelLoyaltyPrograms());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.getHotelLoyaltyProgramsList({ tmc: "spotnana" });
      expect(response.statusCode).to.be.equal(200);
      expect(response.body?.length).to.be.equal(4);
    });

    it("GET /v3.0/carLoyaltyProgramsList should return userLoyaltyPrograms data", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error 2322
          externalID: spotnanaUserListResponse[0]?.userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        getCarLoyaltyPrograms() {
          return TravelDataUtils.getCarLoyaltyPrograms();
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.getCarLoyaltyProgramsList({ tmc: "spotnana" });
      expect(response.statusCode).to.be.equal(200);
      expect(response.body?.length).to.be.equal(10);
    });
  });

  describe("Put email preferences", () => {
    const body = {
      spotnana: {
        confirmationEmailsPreference: {
          enabled: true,
          ccEmails: ["test@mail.com"],
        },
        notificationEmailsPreference: {
          enabled: true,
          ccEmails: ["a-guest@example.com", "test@mail.com"],
        },
      },
    };

    it("PUT /v3.0/emailPreferences should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.updateEmailPreferences<ILambdaErrorBody>();
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("PUT /v3.0/emailPreferences should fail if empty body", async ({ expect, travelerApi }) => {
      const response = await travelerApi.updateEmailPreferences<ILambdaErrorBody>(
        { tmc: "spotnana" },
        {},
      );
      expect(response.statusCode).to.be.equal(400);
    });

    it("PUT /v3.0/emailPreferences should fail if invalid body", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.updateEmailPreferences<ILambdaErrorBody>(
        { tmc: "spotnana" },
        { invalid: "invalid" },
      );
      expect(response.statusCode).to.be.equal(400);
    });

    it("PUT /v3.0/emailPreferences should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updateEmailPreferences<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("PUT /v3.0/emailPreferences should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = null as unknown as string; // force bad data
      const response = await travelerApi.updateEmailPreferences<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
      );
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("PUT /v3.0/emailPreferences should fail if incorrect orgID", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = "incorrect_orgID";
      const response = await travelerApi.updateEmailPreferences<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
      );
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("PUT /v3.0/emailPreferences should return email preferences for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        updateUserNotificationPreferences() {
          return Promise.resolve({});
        },
        getNotificationPreferences() {
          return Promise.resolve(fake.travel.getNotificationPreferences("test@mail.com"));
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.updateEmailPreferences({ tmc: "spotnana" }, body);
      expect(response.statusCode).to.be.equal(200);
    });

    it("PUT /v3.0/traveler/me/emailPreferences should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      // Override types to simulate an invalid request
      const response = await travelerApi.updateEmailPreferencesMe<ILambdaErrorBody>(
        undefined as unknown as Record<string, string>,
        undefined as unknown as Record<string, string>,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("PUT /v3.0/traveler/me/emailPreferences should fail if empty body", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.updateEmailPreferencesMe<ILambdaErrorBody>(
        { tmc: "spotnana" },
        {},
      );
      expect(response.statusCode).to.be.equal(400);
    });

    it("PUT /v3.0/traveler/me/emailPreferences should fail if invalid body", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.updateEmailPreferencesMe<ILambdaErrorBody>(
        { tmc: "spotnana" },
        { invalid: "invalid" },
      );
      expect(response.statusCode).to.be.equal(400);
    });

    it("PUT /v3.0/traveler/me/emailPreferences should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updateEmailPreferencesMe<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("PUT /v3.0/traveler/me/emailPreferences should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = null as unknown as string; // force bad data
      const response = await travelerApi.updateEmailPreferencesMe<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
      );
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("PUT /v3.0/traveler/me/emailPreferences should fail if incorrect orgID", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = "incorrect_orgID";
      const response = await travelerApi.updateEmailPreferencesMe<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
      );
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("PUT /v3.0/traveler/me/emailPreferences should return email preferences for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        updateUserNotificationPreferences() {
          return Promise.resolve({});
        },
        getNotificationPreferences() {
          return Promise.resolve(fake.travel.getNotificationPreferences("test@mail.com"));
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.updateEmailPreferencesMe({ tmc: "spotnana" }, body);
      expect(response.statusCode).to.be.equal(200);
    });

    it("PUT /v3.0/traveler/{userID}/emailPreferences should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      // Override types to simulate an invalid request
      const response = await travelerApi.updateEmailPreferencesByID<ILambdaErrorBody>(
        undefined as unknown as Record<string, string>,
        undefined as unknown as Record<string, string>,
        null as unknown as string,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("PUT /v3.0/traveler/{userID}/emailPreferences should fail if empty body", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updateEmailPreferencesByID<ILambdaErrorBody>(
        { tmc: "spotnana" },
        {},
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
    });

    it("PUT /v3.0/traveler/{userID}/emailPreferences should fail if invalid body", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updateEmailPreferencesByID<ILambdaErrorBody>(
        { tmc: "spotnana" },
        { invalid: "invalid" },
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
    });

    it("PUT /v3.0/traveler/{userID}/emailPreferences should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updateEmailPreferencesByID<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("PUT /v3.0/traveler/{userID}/emailPreferences should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID, ID } = ctx.user;
      ctx.user.orgID = null as unknown as string; // force bad data
      const response = await travelerApi.updateEmailPreferencesByID<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
        ID,
      );
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("PUT /v3.0/traveler/{userID}/emailPreferences should fail if incorrect orgID", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID, ID } = ctx.user;
      ctx.user.orgID = "incorrect_orgID";
      const response = await travelerApi.updateEmailPreferencesByID<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
        ID,
      );
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("PUT /v3.0/traveler/{userID}/emailPreferences should return email preferences for the user", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        updateUserNotificationPreferences() {
          return Promise.resolve({});
        },
        getNotificationPreferences() {
          return Promise.resolve(fake.travel.getNotificationPreferences("test@mail.com"));
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.updateEmailPreferencesByID(
        { tmc: "spotnana" },
        body,
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(200);
    });
  });

  describe("Update loyaltyPrograms", () => {
    const body = {
      spotnana: [
        {
          appliedTo: [],
          id: "12345",
          issuedBy: "A3",
          type: "AIR",
        },
        {
          appliedTo: [],
          id: "777777",
          issuedBy: "ZI",
          type: "CAR",
        },
      ],
    };

    it("PUT /v3.0/loyaltyPrograms should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.updateLoyaltyPrograms<ILambdaErrorBody>();
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("PUT /v3.0/loyaltyPrograms should fail if empty body", async ({ expect, travelerApi }) => {
      const response = await travelerApi.updateLoyaltyPrograms<ILambdaErrorBody>(
        { tmc: "spotnana" },
        {},
      );
      expect(response.statusCode).to.be.equal(400);
    });

    it("PUT /v3.0/loyaltyPrograms should fail if invalid body", async ({ expect, travelerApi }) => {
      const response = await travelerApi.updateLoyaltyPrograms<ILambdaErrorBody>(
        { tmc: "spotnana" },
        { invalid: "invalid" },
      );
      expect(response.statusCode).to.be.equal(400);
    });

    it("PUT /v3.0/loyaltyPrograms should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updateLoyaltyPrograms<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("PUT /v3.0/loyaltyPrograms should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = null as unknown as string; // force bad data
      const response = await travelerApi.updateLoyaltyPrograms<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
      );
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("PUT /v3.0/loyaltyPrograms should fail if incorrect orgID", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = "incorrect_orgID";
      const response = await travelerApi.updateLoyaltyPrograms<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
      );
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("PUT /v3.0/loyaltyPrograms should return loyalty programs after update", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        updateLoyaltyPrograms() {
          return Promise.resolve({});
        },
        getLoyaltyPrograms() {
          return Promise.resolve(fake.travel.getLoyaltyPrograms());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.updateLoyaltyPrograms({ tmc: "spotnana" }, body);
      expect(response.statusCode).to.be.equal(200);
      expect(response.body?.spotnana.length).to.be.equal(2);
    });

    it("PUT /v3.0/loyaltyPrograms should return loyalty programs after delete", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        updateLoyaltyPrograms() {
          return Promise.resolve({});
        },
        getLoyaltyPrograms() {
          return Promise.resolve([]);
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.updateLoyaltyPrograms(
        { tmc: "spotnana" },
        { spotnana: [] },
      );
      expect(response.statusCode).to.be.equal(200);
      expect(response.body?.spotnana.length).to.be.equal(0);
    });

    it("PUT /v3.0/traveler/me/loyaltyPrograms should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.updateLoyaltyProgramsMe<ILambdaErrorBody>();
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("PUT /v3.0/traveler/me/loyaltyPrograms should fail if empty body", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.updateLoyaltyProgramsMe<ILambdaErrorBody>(
        { tmc: "spotnana" },
        {},
      );
      expect(response.statusCode).to.be.equal(400);
    });

    it("PUT /v3.0/traveler/me/loyaltyPrograms should fail if invalid body", async ({
      expect,
      travelerApi,
    }) => {
      const response = await travelerApi.updateLoyaltyProgramsMe(
        { tmc: "spotnana" },
        { invalid: "invalid" },
      );
      expect(response.statusCode).to.be.equal(400);
    });

    it("PUT /v3.0/traveler/me/loyaltyPrograms should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updateLoyaltyProgramsMe<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("PUT /v3.0/traveler/me/loyaltyPrograms should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = null as unknown as string; // force bad data
      const response = await travelerApi.updateLoyaltyProgramsMe<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
      );
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("PUT /v3.0/traveler/me/loyaltyPrograms should fail if incorrect orgID", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID } = ctx.user;
      ctx.user.orgID = "incorrect_orgID";
      const response = await travelerApi.updateLoyaltyProgramsMe<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
      );
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("PUT /v3.0/traveler/me/loyaltyPrograms should return loyalty programs after update", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        updateLoyaltyPrograms() {
          return Promise.resolve({});
        },
        getLoyaltyPrograms() {
          return Promise.resolve(fake.travel.getLoyaltyPrograms());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.updateLoyaltyProgramsMe({ tmc: "spotnana" }, body);
      expect(response.statusCode).to.be.equal(200);
      expect(response.body?.spotnana?.length).to.be.equal(2);
    });

    it("PUT /v3.0/traveler/me/loyaltyPrograms should return loyalty programs after delete", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        updateLoyaltyPrograms() {
          return Promise.resolve({});
        },
        getLoyaltyPrograms() {
          return Promise.resolve([]);
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValue(ctx.user);
      const response = await travelerApi.updateLoyaltyProgramsMe(
        { tmc: "spotnana" },
        { spotnana: [] },
      );
      expect(response.statusCode).to.be.equal(200);
      expect(response.body?.spotnana?.length).to.be.equal(0);
    });

    it("PUT /v3.0/traveler/{userID}/loyaltyPrograms should fail if tmc was not provided", async ({
      expect,
      travelerApi,
    }) => {
      // Override types to simulate an invalid request
      const response = await travelerApi.updateLoyaltyProgramsByID<ILambdaErrorBody>(
        undefined as unknown as Record<string, string>,
        undefined as unknown as Record<string, string>,
        null as unknown as string,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal("Invalid request. tmc was not provided");
    });

    it("PUT /v3.0/traveler/{userID}/loyaltyPrograms should fail if empty body", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updateLoyaltyProgramsByID<ILambdaErrorBody>(
        { tmc: "spotnana" },
        {},
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
    });

    it("PUT /v3.0/traveler/{userID}/loyaltyPrograms should fail if invalid body", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updateLoyaltyProgramsByID<ILambdaErrorBody>(
        { tmc: "spotnana" },
        { invalid: "invalid" },
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
    });

    it("PUT /v3.0/traveler/{userID}/loyaltyPrograms should fail if wrong userID was provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const response = await travelerApi.updateLoyaltyProgramsByID<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(400);
      expect(response?.body?.errorMessage).to.be.equal(
        `Invalid request. Error getting user with ID = ${ctx.user.ID}`,
      );
    });

    it("PUT /v3.0/traveler/{userID}/loyaltyPrograms should fail if orgID was not provided", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID, ID } = ctx.user;
      ctx.user.orgID = null as unknown as string; // force bad data
      const response = await travelerApi.updateLoyaltyProgramsByID<ILambdaErrorBody>(
        { tmc: "spotnana" },
        body,
        ID,
      );
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("PUT /v3.0/traveler/{userID}/loyaltyPrograms should fail if incorrect orgID", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      const { orgID, ID } = ctx.user;
      ctx.user.orgID = "incorrect_orgID";
      const response = await travelerApi.updateLoyaltyProgramsByID({ tmc: "spotnana" }, body, ID);
      expect(response.statusCode).to.be.equal(400);
      ctx.user.orgID = orgID;
    });

    it("PUT /v3.0/traveler/{userID}/loyaltyPrograms should return loyalty programs after update", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        updateLoyaltyPrograms() {
          return Promise.resolve({});
        },
        getLoyaltyPrograms() {
          return Promise.resolve(fake.travel.getLoyaltyPrograms());
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.updateLoyaltyProgramsByID(
        { tmc: "spotnana" },
        body,
        ctx.user.ID,
      );
      expect(response.statusCode).to.be.equal(200);
      expect(response.body?.spotnana?.length).to.be.equal(2);
    });

    it("PUT /v3.0/traveler/{userID}/loyaltyPrograms should return loyalty programs after delete", async ({
      expect,
      ctx,
      travelerApi,
    }) => {
      ctx.user.integrationInfo = {
        spotnana: {
          // @ts-expect-error TS2532
          externalID: spotnanaUserListResponse[0].userBasicInfo.userOrgId.userId.id,
          persona: "EMPLOYEE",
        },
      };
      vi.spyOn(BaseTMC, "createTMCClient").mockReturnValue({
        updateLoyaltyPrograms() {
          return Promise.resolve({});
        },
        getLoyaltyPrograms() {
          return Promise.resolve([]);
        },
      } as unknown as SpotnanaTMC);

      vi.spyOn(Users, "getUserByID").mockResolvedValueOnce(ctx.user);
      const response = await travelerApi.updateLoyaltyProgramsMe(
        { tmc: "spotnana" },
        { spotnana: [] },
      );
      expect(response.statusCode).to.be.equal(200);
      expect(response.body?.spotnana?.length).to.be.equal(0);
    });
  });
});
