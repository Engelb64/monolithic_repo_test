import { RoleCode } from "@core/access-checker";
import { Role } from "@core/entitlements-sdk";

import { IEntitlementSchema } from "../modules/roles/roles.repository";
import { getHighestLevelPermissions } from "../modules/roles/roles.utils";
import {
  createGSI1PKString,
  createGSI1SKString,
  createPKString,
  createSKString,
} from "./string.utils";

/**
 * Formats an IEntitlementSchema into a RoleSegmentDto for API responses.
 * @param role - The role record from DynamoDB.
 * @returns A formatted RoleSegmentDto.
 */
export function formatRoleResponse(role: IEntitlementSchema): Role {
  return {
    ID: role.roleID,
    orgID: role.orgID,
    name: role.name,
    permissions:
      role.roleID === (RoleCode.FM as string) ? getHighestLevelPermissions() : role.permissions,
    isCustom: role.isCustom ?? true,
    constraints: role.constraints,
    createdAt: role.createdAt,
    modifiedAt: role.modifiedAt,
    userCount: role.userCount ?? 0,
    userPreviews: role.userPreviews ?? [],
  };
}

/**
 * Ensures formatting for Database (excluding createdAt) for updates.
 * @param role - The role update DTO.
 * @returns A formatted IEntitlementSchema object.
 */
export function formatRoleDto(role: IEntitlementSchema): Omit<IEntitlementSchema, "createdAt"> {
  return {
    roleID: role.roleID,
    PK: createPKString(role.orgID),
    SK: createSKString(role.roleID),
    "GSI1-PK": createGSI1PKString(role.orgID),
    "GSI1-SK": createGSI1SKString(role.name),
    name: role.name,
    orgID: role.orgID,
    isCustom: role.isCustom ?? true,
    permissions: role.permissions,
    constraints: role.constraints,
    userPreviews: role.userPreviews ?? [],
    deletedAt: null,
    userCount: role.userCount ?? 0,
    modifiedAt: new Date().toISOString(),
  };
}

/**
 * Sorts roles by system roles first, then custom roles, then alphabetically by name.
 * @param roles - The roles to sort.
 * @returns The sorted roles.
 */
export function sortRoles(roles: Role[]): Role[] {
  const systemRoleCodes = new Set<RoleCode>(Object.values(RoleCode));

  return roles.sort((a, b) => {
    const aIsSystem = systemRoleCodes.has(a.ID as RoleCode);
    const bIsSystem = systemRoleCodes.has(b.ID as RoleCode);

    return aIsSystem === bIsSystem
      ? a.isCustom === b.isCustom
        ? a.name.localeCompare(b.name)
        : a.isCustom
          ? 1
          : -1
      : aIsSystem
        ? -1
        : 1;
  });
}
