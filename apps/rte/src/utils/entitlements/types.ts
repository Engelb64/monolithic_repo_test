import type { AccessData, ConstrainablePermissionGroups } from "@core/access-checker";

import type { CardType, DeepPartial, Expense, UserType } from "../../common/types";

export type UserEntityInfo = {
  data: DeepPartial<UserType>;
  permissionGroup: typeof ConstrainablePermissionGroups.users;
};

export type ExpenseEntityInfo = {
  data: DeepPartial<Expense>;
  permissionGroup: typeof ConstrainablePermissionGroups.expenses;
};

export type CardEntityInfo = {
  data: DeepPartial<CardType>;
  permissionGroup: typeof ConstrainablePermissionGroups.cards;
};

export type EntityInfo = UserEntityInfo | ExpenseEntityInfo | CardEntityInfo;

export type DesiredEntitlements = AccessData;
