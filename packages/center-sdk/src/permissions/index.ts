import _chunk from "lodash/chunk";

import {
  isRelevantPermission,
  isSystemRole,
  PermissionGroups,
  UNCONSTRAINED,
  type ConstraintType,
  type IContext,
  type Permission,
  type RoleCode,
  type UserConstraintAction,
  type UserConstraintItem,
  type UserConstraints,
} from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";

export type PermissionPathMapping = {
  apiId: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  paths: string[];
  deny?: boolean;
};

export type PermissionData = {
  apiId: string;
  deny: boolean;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  paths: string[];
  mappings?: PermissionPathMapping[];
};

export type ConstraintListItem = {
  ID: string;
  name: string;
};

export type Constraint = {
  action: "read" | "action" | "edit";
  list: ConstraintListItem[];
  type: ConstraintType;
};

export type Role = {
  constraints: Record<string, Constraint>;
  name: string;
  permissions: Permission[];
  roleID: string;
};

type AccessData = {
  constraints: UserConstraints;
  permissionData: PermissionData[];
  permissions: Permission[];
};

const CONSTRAINTABLE_GROUPS = [
  PermissionGroups.cards,
  PermissionGroups.expenses,
  PermissionGroups.users,
];

export class Permissions {
  static readonly PERMISSIONS_TABLE = "Permissions";
  static readonly ENTITLEMENTS_TABLE = "entitlements-db";
  static readonly SYSTEM_PK = "SYSTEM";
  static readonly ROLE_SK_PREFIX = "ROLE#";
  static readonly PERMISSION_SK_PREFIX = "PERMISSION#";
  static readonly CUSTOM_PREFIX = "ORG#";
  static _dbInstance: DynamoDBClient | null = null;

  /**
   * Gets the instance of the DynamoDB client.
   * @param ctx - Center ID Context
   * @returns The DynamoDB client instance.
   */
  private static getDBInstance(ctx: IContext) {
    if (!Permissions._dbInstance) {
      Permissions._dbInstance = new DynamoDBClient();
      Permissions._dbInstance.setCtx(ctx);
    }

    return Permissions._dbInstance;
  }

  /**
   * Queries roles from DynamoDB.
   * @param ctx - Center ID Context
   * @param roles - An array of role codes or custom role ids
   * @param isCustom - Which roles to query custom or system
   * @returns A promise resolving to the user roles.
   */
  private static async queryRoles(
    ctx: IContext,
    roles: RoleCode[] | string[],
    isCustom = false,
  ): Promise<Role[]> {
    let tableName = Permissions.PERMISSIONS_TABLE;
    let PK = Permissions.SYSTEM_PK;

    if (isCustom) {
      tableName = Permissions.ENTITLEMENTS_TABLE;
      PK = `${Permissions.CUSTOM_PREFIX}${ctx.user.orgID}`;
    }

    const db: DynamoDBClient = Permissions.getDBInstance(ctx);

    // DynamoDB's query FilterExpression with the 'IN' operator supports a maximum of 100 elements.
    const chunks: string[][] = _chunk(roles, 100);

    const promises = chunks.map((chunk) =>
      db.read<Role>(tableName, {
        key: {
          PK,
          SK: {
            begins_with: Permissions.ROLE_SK_PREFIX,
          },
        },
        filter: {
          roleID: {
            IN: chunk,
          },
        },
      }),
    );

    const result = await Promise.all(promises);

    return result.flat();
  }

  /**
   * Queries permissions from DynamoDB.
   * @param ctx - Center ID Context
   * @param PK - The partition key.
   * @param permissionNames - An array of permission names
   * @returns A promise resolving to the permissions for the user.
   */
  private static async queryPermissions(
    ctx: IContext,
    PK: string,
    permissionNames: Permission[],
  ): Promise<PermissionData[]> {
    const db: DynamoDBClient = Permissions.getDBInstance(ctx);

    // DynamoDB's query FilterExpression with the 'IN' operator supports a maximum of 100 elements.
    const chunks: string[][] = _chunk(permissionNames, 100);

    const promises = chunks.map((chunk) =>
      db.read<PermissionData>(Permissions.PERMISSIONS_TABLE, {
        key: {
          PK,
          SK: {
            begins_with: Permissions.PERMISSION_SK_PREFIX,
          },
        },
        filter: {
          name: {
            IN: chunk,
          },
        },
      }),
    );

    const result = await Promise.all(promises);

    return result.flat();
  }

  /**
   * Gets roles for a specific user.
   * @param ctx - Center ID Context
   * @param roles - An array of role codes
   * @returns a list of roles for the user.
   */
  private static async getUserRoles(ctx: IContext, roles: (RoleCode | string)[]): Promise<Role[]> {
    try {
      const legacyRoles: (RoleCode | string)[] = [];
      const customRoles: string[] = [];

      // we keep system (legacy) roles and custom roles in separate tables
      // to know which table to query we have to split roles into two category
      for (const role of roles) {
        if (isSystemRole(role)) {
          legacyRoles.push(role);
        } else {
          customRoles.push(role);
        }
      }

      const promises: Promise<Role[]>[] = [];

      if (legacyRoles.length) {
        promises.push(Permissions.queryRoles(ctx, legacyRoles));
      }
      if (customRoles.length) {
        promises.push(Permissions.queryRoles(ctx, customRoles, true));
      }

      const result = await Promise.all(promises);

      return result.flat();
    } catch (error) {
      ctx.logger.error("Failed to get roles", { error });
      throw error;
    }
  }

  /**
   * Gets permissions by their names for a specific user.
   * @param ctx - Center ID Context
   * @param permissionNames - An array of permission names
   * @returns a list of permissions for the user.
   */
  static async getUserPermissions(
    ctx: IContext,
    permissionNames: Permission[],
  ): Promise<PermissionData[]> {
    try {
      const result = await Permissions.queryPermissions(
        ctx,
        Permissions.SYSTEM_PK,
        permissionNames,
      );

      return result.flat();
    } catch (error) {
      ctx.logger.error("Failed to get permissions", { error });
      throw error;
    }
  }

  /**
   * Gets path permissions for a user based on his roles.
   * @param ctx - Center ID Context
   * @param roles - An array of role codes
   * @returns A promise resolving to user's access data (permissions and constraints).
   * Be advised that this method requires read access to `Permissions_${env}` and `entitlements-db_${env}` dynamodb tables
   */
  static async getUsersAccessData(ctx: IContext): Promise<AccessData> {
    const userRoles: Role[] = await Permissions.getUserRoles(ctx, ctx.user.roles);
    const permissions: Permission[] = Permissions.extractUniquePermissionNamesFromRoles(userRoles);
    const permissionData = await Permissions.getUserPermissions(ctx, permissions);
    const constraints = Permissions.getUserConstraints(userRoles);

    return {
      constraints,
      permissionData,
      permissions: permissions.filter((p) => isRelevantPermission(p)),
    };
  }

  /**
   * Extract unique permission names from roles.
   * @param roles - The roles to extract permission names from.
   * @returns An array of unique permission names.
   */
  private static extractUniquePermissionNamesFromRoles(roles: Role[]): Permission[] {
    return [...new Set(roles.flatMap((role) => role.permissions))];
  }

  /**
   * Extract all constraints sets for each of users roles.
   *
   * Should be private, but exposed for unit tests
   *
   * @param roles - The roles to extract constraints sets from.
   * @returns An all constraints for the user.
   */
  static getUserConstraints(roles: Role[]): UserConstraints {
    const mergedConstraints: UserConstraints = {};

    roles.forEach((role) => {
      // do not try to extract constraints from SYSTEM roles
      if (isSystemRole(role.roleID)) {
        return;
      }

      CONSTRAINTABLE_GROUPS.forEach((group) => {
        const permissions = role.permissions.filter((p) => p.startsWith(group));
        const actions: string[] = [];
        let accessLevel = "";
        mergedConstraints[group] = mergedConstraints[group] || ({} as UserConstraintItem);

        for (const p of permissions) {
          if (p.includes(".admin")) {
            accessLevel = "admin";
            break;
          }

          if (p.includes(".edit")) {
            accessLevel = "write";
          }

          if (p.includes(".action")) {
            actions.push(p.replace(`${group}.action.`, ""));
            accessLevel = "action";
          }

          if (p.includes(".read") && !accessLevel) {
            accessLevel = "read";
          }
        }

        if (accessLevel === "admin") {
          mergedConstraints[group] = {
            read: UNCONSTRAINED,
            write: UNCONSTRAINED,
            action: UNCONSTRAINED,
          };
          return;
        }

        const constraint = role.constraints?.[group];

        if (!constraint) {
          if (accessLevel === "read") {
            mergedConstraints[group]!.read = UNCONSTRAINED;
          }
          if (accessLevel === "write") {
            mergedConstraints[group] = {
              read: UNCONSTRAINED,
              write: UNCONSTRAINED,
              action: UNCONSTRAINED,
            };
          }
          if (accessLevel === "action") {
            mergedConstraints[group]!.read = UNCONSTRAINED;
            if (Array.isArray(mergedConstraints[group]?.action)) {
              (mergedConstraints[group]!.action as UserConstraintAction[]).push({
                types: actions,
                list: UNCONSTRAINED,
              });
            } else if (mergedConstraints[group]!.action !== UNCONSTRAINED) {
              mergedConstraints[group]!.action = [{ types: actions, list: UNCONSTRAINED }];
            }
          }
          return;
        }

        const { list } = constraint;
        const ids = list.map((li) => li.ID);

        if (accessLevel === "action") {
          if (Array.isArray(mergedConstraints[group]?.action)) {
            (mergedConstraints[group]!.action as UserConstraintAction[]).push({
              types: actions,
              list: ids,
            });
          } else if (mergedConstraints[group]![accessLevel] !== UNCONSTRAINED) {
            mergedConstraints[group]!.action = [{ types: actions, list: ids }];
          }
        } else {
          if (Array.isArray(mergedConstraints[group]![accessLevel])) {
            mergedConstraints[group]![accessLevel] = [
              ...new Set([...mergedConstraints[group]![accessLevel]!, ...ids]),
            ];
          } else if (mergedConstraints[group]![accessLevel] !== UNCONSTRAINED) {
            mergedConstraints[group]![accessLevel] = ids;
          }
        }
      });
    });

    return mergedConstraints;
  }
}
