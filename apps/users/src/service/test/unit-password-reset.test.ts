import { describe, expect, it } from "vitest";

import { RoleCode, Utils } from "@core/common";

import { UserUtilities } from "../utils";
import { addMockSnapshot, admin, createUser, ctx, setup, userData } from "./setup-unit-test";

const { TEST_USER_ORG } = userData;
describe("Password Reset utilities", () => {
  setup();

  it("set and reset and clear password token", async function () {
    const newID = Utils.newID();
    const projection = createUser(
      TEST_USER_ORG,
      [RoleCode.SP],
      newID,
      `${newID.slice(0, 8)}@bogus.domain`,
      "Ostin",
      "notThere",
    );
    ctx.user = admin;
    await addMockSnapshot(projection);
    const token = await UserUtilities.setResetPasswordToken(ctx, projection.loginID, 1622306990836);
    const resetInfo = await UserUtilities.getResetPasswordToken(ctx, projection.loginID);
    expect(token).equal(resetInfo.code);
    await UserUtilities.clearResetPasswordToken(ctx, projection.loginID);
    const emptyToken = await UserUtilities.getResetPasswordToken(ctx, projection.loginID);
    expect(emptyToken).to.be.undefined;
  });

  it("update snapshot timestamp", async function () {
    const newID = Utils.newID();
    const projection = createUser(
      TEST_USER_ORG,
      [RoleCode.SP],
      newID,
      `${newID.slice(0, 8)}@bogus.domain`,
      "Ostin",
      "notThere",
    );

    ctx.user = admin;

    await addMockSnapshot(projection);
    const timeStamp = "2022-05-17T11:48:26.817Z";
    let snapshot = await UserUtilities.getUserSnapshot(projection.ID, ctx);
    await UserUtilities.updateUserSnapshotTimestamp(ctx, snapshot, timeStamp);

    snapshot = await UserUtilities.getUserSnapshot(projection.ID, ctx);
    expect(snapshot.timeStamp).equal(timeStamp);
  });
});
