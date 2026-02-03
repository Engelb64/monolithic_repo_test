import { describe, expect, it, vi } from "vitest";

import { RoleCode, Utils } from "@core/common";
import { SanctionStatus, type IUser } from "@core/common/src/interfaces/User";
import { Expect } from "@core/test-utils";

import { UserSanctionLock } from "../../../../../apps/utils/src/userSanctionLock";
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
    SanctionStatus.RegionBlocked,
  ])("should return InvalidRequest when user's sanction status is %s", async (sanctionStatus) => {
    vi.spyOn(UserSanctionLock, "updateAllUserSegments").mockResolvedValue(undefined);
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

  it("should return InvalidRequest when user's sanction status is Screened and both DOB and homeAddress are present", async () => {
    vi.spyOn(UserSanctionLock, "updateAllUserSegments").mockResolvedValue(undefined);
    ctx.user = {
      ...user,
      sanctionStatus: SanctionStatus.Screened,
      DOB: "04/18/2025",
      homeAddress: {
        address1: "1 1st Street",
        city: "City",
        country: "Country",
        postalCode: "00000",
        state: "State",
      },
    };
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
      /Can only provide additional sanction screening information when requested to do so or when missing required information/,
    );
  });

  it("should update user and return SanctionStatus when user's sanction status is Screened but missing DOB or homeAddress", async () => {
    vi.spyOn(UserSanctionLock, "updateAllUserSegments").mockResolvedValue(undefined);
    ctx.user = { ...user, sanctionStatus: SanctionStatus.Screened };
    await addMockSnapshot(ctx.user);

    const body: Pick<IUser, "DOB" | "homeAddress"> = {
      DOB: "04/18/2025",
      homeAddress: {
        address1: "1 1st Street",
        city: "City",
        country: "USA",
        postalCode: "00000",
        state: "State",
      },
    };

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/me/incrementalinfo",
      body,
    });

    Expect.httpSuccess(response);

    const userResponseAfter = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/me",
    });

    Expect.httpSuccess<IUser>(userResponseAfter);

    // When user is already Screened and country is allowed, updateAllUserSegments should NOT be called
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(UserSanctionLock.updateAllUserSegments).not.toBeCalled();
    expect(userResponseAfter.body.ID).toBe(user.ID);
    expect(userResponseAfter.body.sanctionStatus).toBe(SanctionStatus.Screened);
    expect(userResponseAfter.body.DOB).toBe(body.DOB);
    expect(userResponseAfter.body.homeAddress).toStrictEqual(body.homeAddress);
  });

  it("should update user as RegionBlocked and return SanctionStatus when user's sanction status is IncrementalInfoRequested for non-US/CANs user", async () => {
    vi.spyOn(UserSanctionLock, "updateAllUserSegments").mockResolvedValue(undefined);
    ctx.user = {
      ...user,
      sanctionStatus: SanctionStatus.IncrementalInfoRequested,
      DOB: undefined,
      homeAddress: undefined,
    };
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
        country: "BR",
        postalCode: "00000",
        state: "State",
      },
    };

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/me/incrementalinfo",
      body,
    });

    Expect.httpSuccess(response);

    const updatedUser = {
      ...ctx.user,
      sanctionStatus: SanctionStatus.RegionBlocked,
      DOB: body.DOB,
      homeAddress: body.homeAddress,
    };
    await addMockSnapshot(updatedUser);

    const userResponseAfter = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/me",
    });

    Expect.httpSuccess<IUser>(userResponseAfter);

    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(UserSanctionLock.updateAllUserSegments).toBeCalled();
    expect(userResponseAfter.body.ID).toEqual(user.ID);
    expect(userResponseAfter.body.sanctionStatus).toEqual(SanctionStatus.RegionBlocked);
    expect(userResponseAfter.body.DOB).toBe(body.DOB);
    expect(userResponseAfter.body.homeAddress).toStrictEqual(body.homeAddress);
  });

  it("should update user and return SanctionStatus when user's sanction status is IncrementalInfoRequested for US/CAN user", async () => {
    vi.spyOn(UserSanctionLock, "updateAllUserSegments").mockResolvedValue(undefined);
    ctx.user = {
      ...user,
      sanctionStatus: SanctionStatus.IncrementalInfoRequested,
      DOB: undefined,
      homeAddress: undefined,
    };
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
        country: "US",
        postalCode: "00000",
        state: "State",
      },
    };

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/me/incrementalinfo",
      body,
    });

    Expect.httpSuccess(response);

    // Update the mock snapshot to reflect the expected sanction status after the API call
    const updatedUser = {
      ...ctx.user,
      sanctionStatus: SanctionStatus.IncrementalInfoCollected,
      DOB: body.DOB,
      homeAddress: body.homeAddress,
    };
    await addMockSnapshot(updatedUser);

    const userResponseAfter = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/me",
    });

    Expect.httpSuccess<IUser>(userResponseAfter);

    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(UserSanctionLock.updateAllUserSegments).toBeCalled();
    expect(userResponseAfter.body.ID).toBe(user.ID);
    expect(userResponseAfter.body.sanctionStatus).toEqual(SanctionStatus.IncrementalInfoCollected);
    expect(userResponseAfter.body.DOB).toEqual(body.DOB);
    expect(userResponseAfter.body.homeAddress).toStrictEqual(body.homeAddress);
  });
});
