import type { ConstrainablePermissionGroups, ConstraintTypes } from "../constants";
import type { AccessData } from "./accessData";

export type ConstraintsData = {
  field: string;
  list: string[];
} | null;

export type Unconstrained = "unconstrained";

export type UserConstraintList = string[] | Unconstrained;

export type UserConstraintAction = {
  list: UserConstraintList;
  types: string[];
};

export type UserConstraintItem = {
  action?: UserConstraintAction[] | Unconstrained;
  read?: UserConstraintList;
  write?: UserConstraintList;
};

export type ConstrainablePermissionGroup =
  (typeof ConstrainablePermissionGroups)[keyof typeof ConstrainablePermissionGroups];

export type ConstraintType = (typeof ConstraintTypes)[keyof typeof ConstraintTypes];

export type UserConstraints = Partial<Record<ConstrainablePermissionGroup, UserConstraintItem>>;

export type EntityInfo = {
  constrainableByIDs: Set<string>;
  permissionGroup: ConstrainablePermissionGroup;
};

export type UserEntitlements = AccessData & {
  constraints?: UserConstraints;
};
