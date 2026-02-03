import { afterAll, describe, expect } from "vitest";

import type { IUserCommunicationPreferences } from "@core/center-sdk";
import { RoleCode, type IPaginatedResponse, type IUser } from "@core/common";
import { Expect } from "@core/test-utils";

import { apiBaseURI } from "../config";
import swagger from "../swagger.json";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";
import {
  createCommunicationPreferences,
  deleteCommunicationPreferences,
  updateAlternateEmail,
} from "./utils";

const mockOrgID = "42X";

const userFM = {
  orgID: mockOrgID,
  loginID: "synthetic@auto.domain",
  firstName: "synthesized",
  lastName: "user",
  emailAddress: "synthetic@auto.domain",
  ID: "ID1000",
  cards: [],
  roles: [RoleCode.FM],
} as unknown as IUser;

const userCR = {
  orgID: "CR-ORG",
  loginID: "test@example.com",
  firstName: "test",
  lastName: "test",
  emailAddress: "test@example.com",
  ID: "ID2000",
  cards: [],
  roles: [RoleCode.CR],
} as unknown as IUser;

describe("======= Communication Preferences Unit Tests =======", () => {
  beforeEach(setup);
  afterAll(teardown);

  it("should create a new CommPrefs and return userID", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    const response = await createCommunicationPreferences(callApi, "ID1000");

    expect(response).to.exist;
    expect(response.body?.userID).to.exist;
  });

  it("should return an array of org's user CommPrefs table", async ({ ctx, callApi }) => {
    ctx.user = userFM;
    await createCommunicationPreferences(callApi, "ID1000");

    const request = {
      httpMethod: "GET",
      url: apiBaseURI,
      queryParams: { limit: 200 },
    };
    const response = await callApi<IPaginatedResponse<IUserCommunicationPreferences>>(request);
    Expect.validSchema(response.body, swagger.definitions, "CommPrefs");
    expect(response.body.items.length).to.equal(1);
  });

  it("should return singleton CommPrefs (by userID)", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createCommunicationPreferences(callApi, "ID1000");

    const request = {
      httpMethod: "GET",
      url: `${apiBaseURI}/{userID}`,
      pathParams: { userID: "ID1000" },
    };
    const response = await callApi<{ userID: string }>(request);
    expect(response).to.exist;
    expect(response.body?.userID).to.equal("ID1000");
  });

  it("should update a CommPrefs", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createCommunicationPreferences(callApi, "ID1000");
    const response = await updateAlternateEmail(callApi, "ID1000", "alt@example.com");

    expect(response).to.exist;
  });

  it("should return updated CommPrefs (by userID)", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createCommunicationPreferences(callApi, "ID1000");
    await updateAlternateEmail(callApi, "ID1000", "alt@example.com");

    const request = {
      httpMethod: "GET",
      url: `${apiBaseURI}/{userID}`,
      pathParams: { userID: "ID1000" },
    };
    const response = await callApi<{ emails: { alternateEmail: string } }>(request);
    expect(response).to.exist;
    expect(response.body?.emails.alternateEmail).to.equal("alt@example.com");
  });

  it("CR should fail to return updated CommPrefs (by userID) when orgid not specified", async ({
    ctx,
    callApi,
  }) => {
    ctx.user = userFM;

    await createCommunicationPreferences(callApi, "ID1000");
    await updateAlternateEmail(callApi, "ID1000", "alt@example.com");

    ctx.user = userCR;

    const request = {
      httpMethod: "GET",
      url: `${apiBaseURI}/{userID}`,
      pathParams: { userID: "ID1000" },
    };
    const response = await callApi(request);
    expect(response).to.exist;
    expect(response.statusCode).to.equal(400);
  });

  it("CR should return updated CommPrefs (by userID)", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createCommunicationPreferences(callApi, "ID1000");
    await updateAlternateEmail(callApi, "ID1000", "alt@example.com");

    ctx.user = userCR;
    const request = {
      httpMethod: "GET",
      url: `${apiBaseURI}/{userID}`,
      pathParams: { userID: "ID1000" },
      queryParams: { orgid: mockOrgID },
    };
    const response = await callApi<{ emails: { alternateEmail: string } }>(request);
    expect(response).to.exist;
    expect(response.body?.emails.alternateEmail).to.equal("alt@example.com");
  });

  it("should create another CommPrefs", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createCommunicationPreferences(callApi, "ID1000");
    await updateAlternateEmail(callApi, "ID1000", "alt@example.com");
    const response = await createCommunicationPreferences(callApi, "ID1001", "example@example.com");

    expect(response).to.exist;
    expect(response.body?.userID).to.exist;
  });

  it("should return updated array of org's user CommPrefs table", async ({ ctx, callApi }) => {
    ctx.user = userFM;
    await createCommunicationPreferences(callApi, "ID1000");
    await updateAlternateEmail(callApi, "ID1000", "alt@example.com");
    await createCommunicationPreferences(callApi, "ID1001", "example@example.com");

    const request = {
      httpMethod: "GET",
      url: apiBaseURI,
      queryParams: { limit: 200 },
    };
    const response = await callApi<IPaginatedResponse<IUserCommunicationPreferences>>(request);
    Expect.validSchema(response.body, swagger.definitions, "CommPrefs");
    expect(response.body.items.length).to.equal(2);
  });

  it("should delete a CommPrefs", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    const response = await deleteCommunicationPreferences(callApi, "ID1000");

    expect(response).to.exist;
  });

  it("should return 404 after CommPrefs deletion (by userID)", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createCommunicationPreferences(callApi, "ID1000");
    await updateAlternateEmail(callApi, "ID1000", "alt@example.com");
    await createCommunicationPreferences(callApi, "ID1001", "example@example.com");
    await deleteCommunicationPreferences(callApi, "ID1000");

    const request = {
      httpMethod: "GET",
      url: `${apiBaseURI}/{userID}`,
      pathParams: { userID: "ID1000" },
    };
    const response = await callApi(request);
    expect(response.statusCode).to.equal(404);
  });

  it("should return updated array of org's CommPrefs table", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createCommunicationPreferences(callApi, "ID1000");
    await updateAlternateEmail(callApi, "ID1000", "alt@example.com");
    await createCommunicationPreferences(callApi, "ID1001", "example@example.com");
    await deleteCommunicationPreferences(callApi, "ID1000");

    const request = {
      httpMethod: "GET",
      url: apiBaseURI,
      queryParams: { limit: 200 },
    };
    const response =
      await callApi<IPaginatedResponse<{ emails: { alternateEmail: string } }>>(request);
    Expect.validSchema(response.body, swagger.definitions, "CommPrefs");
    expect(response.body.items.length).to.equal(1);
    expect(response.body.items[0]?.emails.alternateEmail).to.equal("example@example.com");
  });

  it("should return array of org's CommPrefs table for CR", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createCommunicationPreferences(callApi, "ID1000");
    await updateAlternateEmail(callApi, "ID1000", "alt@example.com");
    await createCommunicationPreferences(callApi, "ID1001", "example@example.com");
    await deleteCommunicationPreferences(callApi, "ID1000");

    ctx.user = userCR;
    const request = {
      httpMethod: "GET",
      url: apiBaseURI,
      queryParams: { orgid: mockOrgID, limit: 200 },
    };
    const response = await callApi<IPaginatedResponse<IUserCommunicationPreferences>>(request);
    Expect.validSchema(response.body, swagger.definitions, "CommPrefs");
    expect(response.body.items.length).to.equal(1);
  });
});
