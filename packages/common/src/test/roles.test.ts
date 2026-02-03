import { describe, expect, it } from "vitest";

import { highestRole, isSystemRole, RoleCode } from "..";

describe("Roles", () => {
  it("should calculate highestRole correctly", async function () {
    expect(highestRole([RoleCode.SP, RoleCode.CR])).to.equal(RoleCode.CR);
    expect(highestRole([RoleCode.FM, RoleCode.CR])).to.equal(RoleCode.CR);
    expect(highestRole([RoleCode.SP, RoleCode.FM])).to.equal(RoleCode.FM);
  });
  it("should identify roles correctly", async function () {
    expect(isSystemRole(RoleCode.CR)).to.be.true;
    expect(isSystemRole("CR")).to.be.true;
    expect(isSystemRole("not-a-role")).to.be.false;
  });
});
