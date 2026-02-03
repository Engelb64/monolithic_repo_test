import intersection from "lodash/intersection";

import {
  flattenPermissions,
  PermissionKinds,
  Permissions,
  RoleCode,
  type ConstraintsData,
  type EntityInfo,
  type Permission,
  type Unconstrained,
  type UserConstraints,
  type UserEntitlements,
} from "..";

const TABLE_MAPPINGS = {
  Cards: {
    field: "defaultCostCenterID",
    group: "cards",
  },
  UsersMapping: {
    field: "defaultCostCenterID",
    group: "users",
  },
  Expense: {
    field: "costCenterID",
    group: "expenses",
  },
};

export const UNCONSTRAINED: Unconstrained = "unconstrained";

export class AccessConstraints {
  public static getConstraints(
    userConstraints: UserConstraints,
    tableName: string,
    forOp = "read",
  ): ConstraintsData {
    if (!TABLE_MAPPINGS[tableName]) {
      return null;
    }

    const { group, field } = TABLE_MAPPINGS[tableName];
    const constraints = userConstraints || {};
    if (!constraints?.[group]) {
      return null;
    }

    const data: ConstraintsData = { field, list: [] };
    const constraintsGroup = constraints[group];

    if (!constraintsGroup || constraintsGroup === UNCONSTRAINED) {
      return null;
    }
    const ops: string[] = [];

    switch (forOp) {
      case "read":
        ops.push("read", "write", "action");
        break;
      case "write":
        ops.push("write");
        break;
      default: // actions
        ops.push("action");
        break;
    }

    for (const op of ops) {
      if (op === "action") {
        const actionType = forOp.replace("action.", "");
        const actionsConstraints = constraintsGroup.action;
        if (actionsConstraints === UNCONSTRAINED) {
          return null;
        }

        if (actionsConstraints) {
          const relatedLists = actionsConstraints
            .filter((ac) => ac.types.includes(actionType) || actionType === "read")
            .map((ac) => ac.list);

          for (const list of relatedLists) {
            if (list === UNCONSTRAINED) {
              return null;
            }

            if (list) {
              data.list.push(...list);
            }
          }
        }
      } else {
        const constraintsList = constraintsGroup[op];

        if (constraintsList === UNCONSTRAINED) {
          return null;
        } else if (!constraintsList) {
          continue;
        }

        data.list.push(...constraintsList);
      }
    }

    data.list = [...new Set(data.list)];

    return data.list.length ? data : null;
  }

  public static isItemActionPermitted<T>(
    constraints: ConstraintsData | undefined,
    item: T,
  ): boolean {
    if (!constraints) {
      return true;
    }
    if (!item) {
      return false;
    }

    const { field, list } = constraints;
    return item[field] && list.includes(item[field]);
  }

  public static getEntityPermissions(
    {
      roles: userRoles = [],
      permissions: userPermissions = [],
      constraints: userConstraints = {},
    }: UserEntitlements,
    entityInfo: EntityInfo,
  ): Set<Permission> {
    const groupConstraints = userConstraints[entityInfo.permissionGroup];
    const groupPermissions = Permissions[entityInfo.permissionGroup];
    const flattenGroupPermissions = flattenPermissions({
      [entityInfo.permissionGroup]: groupPermissions,
    }) as Permission[];

    if (userRoles.includes(RoleCode.FM) || userPermissions.includes(groupPermissions.admin)) {
      return new Set(flattenGroupPermissions);
    }

    const entityPermissions: Permission[] = [];

    if (!groupConstraints) {
      entityPermissions.push(...flattenGroupPermissions);
    }

    if (
      groupConstraints?.read === UNCONSTRAINED ||
      groupConstraints?.read?.some((ID) => entityInfo.constrainableByIDs.has(ID))
    ) {
      entityPermissions.push(groupPermissions.read);
    }

    if (
      groupConstraints?.write === UNCONSTRAINED ||
      groupConstraints?.write?.some((ID) => entityInfo.constrainableByIDs.has(ID))
    ) {
      entityPermissions.push(groupPermissions.read, groupPermissions.edit);
    }

    if (Array.isArray(groupConstraints?.action) && PermissionKinds.action in groupPermissions) {
      groupConstraints?.action
        .filter(
          ({ list }) =>
            list === UNCONSTRAINED || list.some((ID) => entityInfo.constrainableByIDs.has(ID)),
        )
        .flatMap(({ types }) => types)
        .filter((actionType) => actionType in groupPermissions.action)
        .map(
          (actionType) =>
            groupPermissions.action[actionType as keyof typeof groupPermissions.action],
        )
        .forEach((actionPermission) => {
          entityPermissions.push(groupPermissions.read, groupPermissions.edit, actionPermission);
        });
    }

    return new Set(intersection(userPermissions, entityPermissions));
  }
}
