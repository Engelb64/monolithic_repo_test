import { useContext, useMemo } from "react";

import { ConstrainablePermissionGroups, type Permission } from "@core/access-checker";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import type { CardType, DeepPartial, Expense, UserType } from "../../common/types";
import type { IAuthUser } from "../../features/UserInfoPage/types";
import type { DesiredEntitlements, EntityInfo } from "./types";
import { getEntityPermissions, isEntitled } from "./utils";

export const useIsUserEntitledTo = (desiredEntitlements: DesiredEntitlements): boolean => {
  const authUser = useContext<IAuthUser>(AuthUserContext);

  return useMemo(() => isEntitled(authUser, desiredEntitlements), [authUser, desiredEntitlements]);
};

export const useEntityPermissions = (entityInfo: EntityInfo): Set<Permission> => {
  const authUser = useContext<IAuthUser>(AuthUserContext);

  return useMemo(() => getEntityPermissions(authUser, entityInfo), [authUser, entityInfo]);
};

export const useUserPermissions = (user: DeepPartial<UserType>): Set<Permission> => {
  return useEntityPermissions({
    permissionGroup: ConstrainablePermissionGroups.users,
    data: user,
  });
};

export const useExpensePermissions = (expense: DeepPartial<Expense>): Set<Permission> => {
  return useEntityPermissions({
    permissionGroup: ConstrainablePermissionGroups.expenses,
    data: expense,
  });
};

export const useCardPermissions = (card: DeepPartial<CardType>): Set<Permission> => {
  return useEntityPermissions({
    permissionGroup: ConstrainablePermissionGroups.cards,
    data: card,
  });
};

export const useUserCardPermissions = (user: DeepPartial<UserType>): Set<Permission> => {
  return useCardPermissions({ defaultCostCenterID: user.defaultCostCenter?.ID });
};

export const useHasAccessToUser = (
  permission: Permission,
  user: DeepPartial<UserType>,
): boolean => {
  const userPermissions = useUserPermissions(user);

  return userPermissions.has(permission);
};

export const useHasAccessToExpense = (
  permission: Permission,
  expense: DeepPartial<Expense>,
): boolean => {
  const expensePermissions = useExpensePermissions(expense);

  return expensePermissions.has(permission);
};

export const useHasAccessToCard = (
  permission: Permission,
  card: DeepPartial<CardType>,
): boolean => {
  const cardPermissions = useCardPermissions(card);

  return cardPermissions.has(permission);
};

export const useHasAccessToUserCard = (
  permission: Permission,
  user: DeepPartial<UserType>,
): boolean => {
  const cardPermissions = useUserCardPermissions(user);

  return cardPermissions.has(permission);
};
