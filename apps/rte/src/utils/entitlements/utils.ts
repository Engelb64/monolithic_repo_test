import {
  AccessChecker,
  AccessConstraints,
  ConstrainablePermissionGroups,
  type Permission,
  type UserEntitlements,
} from "@core/access-checker";

import type { CardType, UserType } from "../../common/types";
import type { DesiredEntitlements, EntityInfo } from "./types";

export const isEntitled = (
  userEntitlements: UserEntitlements,
  desiredEntitlements?: DesiredEntitlements,
): boolean => {
  return AccessChecker.callerHasAccess(userEntitlements, desiredEntitlements);
};

export const getConstrainableByIDs = (entityInfo: EntityInfo): string[] => {
  switch (entityInfo.permissionGroup) {
    case "users":
      return [entityInfo.data.defaultCostCenter?.ID].filter(Boolean) as string[];
    case "cards":
      return [entityInfo.data.defaultCostCenterID].filter(Boolean) as string[];
    case "expenses":
      return [entityInfo.data.costCenter?.ID ?? entityInfo.data.costCenterID].filter(
        Boolean,
      ) as string[];
    default:
      throw new Error("Unknown entity type");
  }
};

export const getEntityPermissions = (
  userEntitlements: UserEntitlements,
  entityInfo: EntityInfo,
): Set<Permission> => {
  const constrainableByIDs = new Set(getConstrainableByIDs(entityInfo));

  return AccessConstraints.getEntityPermissions(userEntitlements, {
    permissionGroup: entityInfo.permissionGroup,
    constrainableByIDs,
  });
};

export const getCardPermissions = (
  userEntitlements: UserEntitlements,
  card: CardType,
): Set<Permission> => {
  return getEntityPermissions(userEntitlements, {
    permissionGroup: ConstrainablePermissionGroups.cards,
    data: card,
  });
};

export const getUserPermissions = (
  userEntitlements: UserEntitlements,
  user: UserType,
): Set<Permission> => {
  return getEntityPermissions(userEntitlements, {
    permissionGroup: ConstrainablePermissionGroups.users,
    data: user,
  });
};
