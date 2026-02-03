import { describe, expect, it } from "vitest";

import { PermissionKinds } from "../permissions";
import { flattenPermissions, preparePermissionGroups, preparePermissions } from "../utils";

const { read, edit, admin } = PermissionKinds;

describe("utils", () => {
  it("should prepare permissions in {group}.{kind}.{action} format", () => {
    const permissions = preparePermissions({
      expenses: {
        read,
        edit,
        admin,
      },
      cards: {
        read,
        edit,
        admin,
        action: ["issue", "replace", "limits", "lock", "close"],
      },
    } as const);

    expect(permissions).toEqual({
      expenses: {
        read: "expenses.read",
        edit: "expenses.edit",
        admin: "expenses.admin",
      },
      cards: {
        read: "cards.read",
        edit: "cards.edit",
        admin: "cards.admin",
        action: {
          issue: "cards.action.issue",
          replace: "cards.action.replace",
          limits: "cards.action.limits",
          lock: "cards.action.lock",
          close: "cards.action.close",
        },
      },
    });
  });

  it("should prepare permission groups according to permissions", () => {
    const permissions = preparePermissions({
      expenses: {
        read,
        edit,
        admin,
      },
      cards: {
        read,
        edit,
        admin,
        action: ["issue", "replace", "limits", "lock", "close"],
      },
    } as const);

    const permissionGroups = preparePermissionGroups(permissions);

    expect(permissionGroups).toEqual({
      expenses: "expenses",
      cards: "cards",
    });
  });

  it("should flatten permissions", () => {
    const permissions = preparePermissions({
      expenses: {
        read,
        edit,
        admin,
      },
      cards: {
        read,
        edit,
        admin,
        action: ["issue", "replace", "limits", "lock", "close"],
      },
    } as const);

    const permissionsAsArray = flattenPermissions(permissions);

    expect(permissionsAsArray).toEqual([
      "expenses.read",
      "expenses.edit",
      "expenses.admin",
      "cards.read",
      "cards.edit",
      "cards.admin",
      "cards.action.issue",
      "cards.action.replace",
      "cards.action.limits",
      "cards.action.lock",
      "cards.action.close",
    ]);
  });
});
