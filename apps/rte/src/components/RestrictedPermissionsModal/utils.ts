import { capitalize } from "lodash";

import {
  ConstrainablePermissionGroups,
  type ConstrainablePermissionGroup,
  type Permission,
} from "@core/access-checker";

import type { CardType, Expense, UserType } from "../../common/types";
import type { IAuthUser } from "../../features/UserInfoPage/types";
import { getEntityPermissions } from "../../utils/entitlements/utils";
import type { BaseEntity, EntityDescription } from "./types";

const mapExpense = (expense: Expense): EntityDescription => ({
  ID: expense.ID,
  title: expense.merchant?.name ?? "Unknown Merchant",
  subtitle: expense.userFullName ?? "Unknown User",
});

const mapCard = (card: CardType): EntityDescription => ({
  ID: card.ID,
  title: card.cardholder
    ? `${card.cardholder.firstName} ${card.cardholder.lastName}`
    : "Unknown Cardholder",
  subtitle: `${capitalize(card.cardFormat)} card (... ${card.last4})`,
});

const mapUser = (user: UserType): EntityDescription => ({
  ID: user.ID,
  title: `${user.firstName} ${user.lastName}`,
  subtitle: user.defaultCostCenter?.name ?? "Unknown Cost Center",
});

export const mapEntity = (
  permissionGroup: ConstrainablePermissionGroup,
  entity: BaseEntity,
): EntityDescription => {
  switch (permissionGroup) {
    case ConstrainablePermissionGroups.expenses:
      return mapExpense(entity as Expense);
    case ConstrainablePermissionGroups.cards:
      return mapCard(entity as CardType);
    case ConstrainablePermissionGroups.users:
      return mapUser(entity as UserType);
    default:
      throw new Error("Unknown entity type");
  }
};

export const splitByRestrictions = <T extends BaseEntity>(
  permissionGroup: ConstrainablePermissionGroup,
  entities: T[],
  permission: Permission,
  authUser: IAuthUser,
): { permittedEntities: T[]; restrictedEntities: T[] } => {
  return entities.reduce<{
    permittedEntities: T[];
    restrictedEntities: T[];
  }>(
    (acc, entity) => {
      const entityPermissions = getEntityPermissions(authUser, {
        permissionGroup,
        data: entity,
      });

      if (entityPermissions.has(permission)) {
        acc.permittedEntities.push(entity);
      } else {
        acc.restrictedEntities.push(entity);
      }

      return acc;
    },
    {
      permittedEntities: [],
      restrictedEntities: [],
    },
  );
};
