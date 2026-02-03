import { describe, expect, it } from "vitest";

import { Permissions } from "@core/access-checker";

import { getHighestLevelPermissions } from "../roles.utils";

describe("Role Utils", () => {
  it("should return highest level permissions", () => {
    const permissions = getHighestLevelPermissions();

    expect(permissions).to.deep.equal([
      Permissions.account.read,
      Permissions.cards.admin,
      Permissions.costcenters.admin,
      Permissions.entitlements.admin,
      Permissions.expensehubreports.action.erpsync,
      Permissions.expensehubreports.action.export,
      Permissions.expenses.admin,
      Permissions.expensetypes.admin,
      Permissions.exports.admin,
      Permissions.fields.admin,
      Permissions.forms.admin,
      Permissions.generalledger.admin,
      Permissions.hrc.admin,
      Permissions.integrations.admin,
      Permissions.notifications.admin,
      Permissions.reimbursements.admin,
      Permissions.reports.read,
      Permissions.rules.admin,
      Permissions.sftp.admin,
      Permissions.sso.admin,
      Permissions.travel.admin,
      Permissions.users.admin,
    ]);
  });
});
