import { describe, expect, it } from "vitest";

import { RoleCode, Utils } from "@core/common";
import { SanctionStatus, type IUser } from "@core/common/src/interfaces/User";
import { Expect } from "@core/test-utils";

import { addMockSnapshot, callAPI, createUser, ctx, setup, userData } from "./setup-unit-test";

const { TEST_USER_ORG } = userData;

describe("User sanction screening incremental info endpoint tests", { sequential: true }, () => {
  const userID = Utils.newID();
  let user;

  setup(async () => {
    user = createUser(
      TEST_USER_ORG,
      [RoleCode.SP],
      userID,
      `${userID.slice(0, 8)}@bogus.domain`,
      "Incremental",
      "Info Requested",
    );
    await addMockSnapshot(user);
  });

  it("should return InvalidRequest when DOB is not provided", async () => {
    ctx.user = user;

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/me/incrementalinfo",
      body: {},
    });

    Expect.httpInvalidRequest(response, /DOB/);
  });

  it("should return InvalidRequest when homeAddress is not provided", async () => {
    ctx.user = user;

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/me/incrementalinfo",
      body: { DOB: "04/18/2025" },
    });

    Expect.httpInvalidRequest(response, /homeAddress/);
  });

  it("should return NotFound when user does not exist (just got deactivated?)", async () => {
    ctx.user = {
      ...user,
      ID: Utils.newID(),
    };

    const body: Pick<IUser, "DOB" | "homeAddress"> = {
      DOB: "04/18/2025",
      homeAddress: {
        address1: "1 1st Street",
        city: "City",
        country: "Country",
        postalCode: "00000",
        state: "State",
      },
    };

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/me/incrementalinfo",
      body,
    });

    Expect.httpNotFound(response);
  });

  it.each([
    SanctionStatus.Null,
    SanctionStatus.PrimarySubmitted,
    SanctionStatus.IncrementalInfoCollected,
    SanctionStatus.Rejected,
    SanctionStatus.SecondarySubmitted,
    SanctionStatus.Screened,
  ])("should return InvalidRequest when user's sanction status is %s", async (sanctionStatus) => {
    ctx.user = { ...user, sanctionStatus };
    await addMockSnapshot(ctx.user);

    const body: Pick<IUser, "DOB" | "homeAddress"> = {
      DOB: "04/18/2025",
      homeAddress: {
        address1: "1 1st Street",
        city: "City",
        country: "Country",
        postalCode: "00000",
        state: "State",
      },
    };

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/me/incrementalinfo",
      body,
    });

    Expect.httpInvalidRequest(
      response,
      /Can only provide additional sanction screening information when requested to do so/,
    );
  });

  it("should update user and return NoContent when user's sanction status is IncrementalInfoRequested", async () => {
    ctx.user = { ...user, sanctionStatus: SanctionStatus.IncrementalInfoRequested };
    await addMockSnapshot(ctx.user);

    const userResponseBefore = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/me",
    });

    Expect.httpSuccess<IUser>(userResponseBefore);

    expect(userResponseBefore.body.ID).toBe(user.ID);
    expect(userResponseBefore.body.sanctionStatus).toBe(SanctionStatus.IncrementalInfoRequested);
    expect(userResponseBefore.body.DOB).toBe(undefined);
    expect(userResponseBefore.body.homeAddress).toBe(undefined);

    const body: Pick<IUser, "DOB" | "homeAddress"> = {
      DOB: "04/18/2025",
      homeAddress: {
        address1: "1 1st Street",
        city: "City",
        country: "Country",
        postalCode: "00000",
        state: "State",
      },
    };

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/me/incrementalinfo",
      body,
    });

    Expect.httpNoContent(response);

    const userResponseAfter = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/me",
    });

    Expect.httpSuccess<IUser>(userResponseAfter);

    expect(userResponseAfter.body.ID).toBe(user.ID);
    expect(userResponseAfter.body.sanctionStatus).toBe(SanctionStatus.IncrementalInfoCollected);
    expect(userResponseAfter.body.DOB).toBe(body.DOB);
    expect(userResponseAfter.body.homeAddress).toStrictEqual(body.homeAddress);
  });
});
