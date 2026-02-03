import { describe, expect, it } from "vitest";

import { RoleCode, type AccessData, type Permission } from "..";
import { AccessChecker } from "../classes/AccessChecker";
import { Permissions } from "../permissions";

describe("AccessChecker", () => {
  it("should return true if user has required role", function () {
    const accessData: AccessData = { roles: [RoleCode.SP] };
    const result = AccessChecker.callerHasAccess(accessData, accessData);

    expect(result).to.equal(true);
  });
  it("should return true if user has required permission", function () {
    const accessData: AccessData = { permissions: [Permissions.cards.read] };
    const result = AccessChecker.callerHasAccess(accessData, accessData);

    expect(result).to.equal(true);
  });
  it("should return true if user has required role, but not permission", function () {
    const userData: AccessData = { roles: [RoleCode.SP] };
    const requirements: AccessData = {
      roles: [RoleCode.SP],
      permissions: [Permissions.cards.read],
    };
    const result = AccessChecker.callerHasAccess(userData, requirements);

    expect(result).to.equal(true);
  });
  it("should return true if user has required permission, but not role", function () {
    const userData: AccessData = { permissions: [Permissions.cards.read] };
    const requirements: AccessData = {
      permissions: [Permissions.cards.read],
      roles: [RoleCode.FM],
    };
    const result = AccessChecker.callerHasAccess(userData, requirements);

    expect(result).to.equal(true);
  });
  it("should return true if user is CR", function () {
    const userData: AccessData = { roles: [RoleCode.CR] };
    const requirements: AccessData = { permissions: [Permissions.users.admin] };
    const result = AccessChecker.callerHasAccess(userData, requirements);

    expect(result).to.equal(true);
  });
  it("should return true if there are no requirements", function () {
    const userData: AccessData = { roles: [RoleCode.SP] };
    const result = AccessChecker.callerHasAccess(userData);

    expect(result).to.equal(true);
  });
  it("should return true if user is admin, but requirements are to read", function () {
    const userData: AccessData = { permissions: [Permissions.cards.admin] };
    const requirements: AccessData = { permissions: [Permissions.cards.read] };
    const result = AccessChecker.callerHasAccess(userData, requirements);

    expect(result).to.equal(true);
  });
  it("should return true if user is admin, but requirements are to edit", function () {
    const userData: AccessData = { permissions: [Permissions.cards.admin] };
    const requirements: AccessData = { permissions: [Permissions.cards.action.issue] };
    const result = AccessChecker.callerHasAccess(userData, requirements);

    expect(result).to.equal(true);
  });
  it("should return true if user is admin, but requirements are to read or edit", function () {
    const userData: AccessData = { permissions: [Permissions.cards.admin] };
    const requirements: AccessData = {
      permissions: [Permissions.cards.action.issue, Permissions.cards.read],
    };
    const result = AccessChecker.callerHasAccess(userData, requirements);

    expect(result).to.equal(true);
  });
  it("should return true if user is admin, but requirements are to read unknown service", function () {
    const userData: AccessData = { permissions: ["whatever.admin" as Permission] };
    const requirements: AccessData = { permissions: ["whatever.read" as Permission] };
    const result = AccessChecker.callerHasAccess(userData, requirements);

    expect(result).to.equal(true);
  });
  it("should return false if user don't have required roles or permissions", function () {
    const userData: AccessData = { roles: [RoleCode.SP] };
    const requirements: AccessData = {
      permissions: [Permissions.cards.admin],
      roles: [RoleCode.FM],
    };
    const result = AccessChecker.callerHasAccess(userData, requirements);

    expect(result).to.equal(false);
  });
});
