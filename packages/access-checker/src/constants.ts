import { PermissionGroups } from "./permissions";

const { users, expenses, cards } = PermissionGroups;

export const ConstrainablePermissionGroups = {
  users,
  expenses,
  cards,
} as const;

export const ConstraintTypes = {
  costCenter: "CC",
} as const;
