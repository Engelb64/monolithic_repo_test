import type { PermissionKey } from "./types/permissions";
import { flattenPermissions, preparePermissionGroups, preparePermissions } from "./utils";

export const PermissionKinds = {
  action: "action",
  admin: "admin",
  edit: "edit",
  read: "read",
} as const;

const { read, edit, admin } = PermissionKinds;

export const Permissions = preparePermissions({
  account: {
    read,
  },
  cards: {
    read,
    edit,
    action: ["close", "issue", "limits", "lock", "replace"],
    admin,
  },
  costcenters: {
    read,
    admin,
  },
  entitlements: {
    read,
    admin,
  },
  expensehubreports: {
    action: ["erpsync", "export"],
  },
  expenses: {
    read,
    edit,
    admin,
  },
  expensetypes: {
    read,
    admin,
  },
  exports: {
    read,
    admin,
  },
  fields: {
    read,
    admin,
  },
  forms: {
    read,
    admin,
  },
  generalledger: {
    read,
    admin,
  },
  hrc: {
    admin,
  },
  integrations: {
    admin,
  },
  notifications: {
    read,
    admin,
  },
  reimbursements: {
    read,
    admin,
  },
  reports: {
    read,
  },
  rules: {
    read,
    admin,
  },
  sftp: {
    admin,
  },
  sso: {
    admin,
  },
  travel: {
    read,
    admin,
  },
  users: {
    read,
    edit,
    admin,
  },
} as const);

export const PERMISSIONS_VALUES = flattenPermissions(Permissions) as [
  PermissionKey,
  ...PermissionKey[],
];

export const PermissionGroups = preparePermissionGroups(Permissions);
