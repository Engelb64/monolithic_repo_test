import { describe, expect, it } from "vitest";

import { Permissions } from "@core/access-checker";

import { getHighestLevelPermissions } from "../roles.utils";

describe("Role Utils", () => {
  it("should return highest level permissions", () => {
    const permissions = getHighestLevelPermissions();

    expect(permissions).to.deep.equal([
      Permissions.expenses.admin,
      Permissions.reports.read,
      Permissions.rules.admin,
      Permissions.costcenters.admin,
      Permissions.forms.admin,
      Permissions.fields.admin,
      Permissions.expensetypes.admin,
      Permissions.generalledger.admin,
      Permissions.notifications.admin,
      Permissions.entitlements.admin,
      Permissions.users.admin,
      Permissions.cards.admin,
      Permissions.exports.admin,
      Permissions.reimbursements.admin,
      Permissions.travel.admin,
      Permissions.integrations.admin,
      Permissions.sso.admin,
      Permissions.sftp.admin,
      Permissions.hrc.admin,
      Permissions.account.read,
      Permissions.expensehubreports.action.export,
      Permissions.expensehubreports.action.erpsync,
    ]);
  });
});
