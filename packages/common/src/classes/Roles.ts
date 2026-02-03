import { PERMISSIONS_VALUES, RoleCode, type Permission } from "@core/access-checker";

export * from "@core/access-checker";

export const TRAVEL_ROLES = [
  RoleCode.TM,
  RoleCode.travelArranger,
  RoleCode.traveler,
  RoleCode.guestTraveler,
];

export const EXPENSE_ROLES = [
  RoleCode.FM,
  RoleCode.EA,
  RoleCode.expenseDelegate,
  RoleCode.insightsViewer,
  RoleCode.SP,
];

export const CENTER_ROLES = [RoleCode.CR];

const allRoles: string[] = Object.values(RoleCode);
const scopedRoleCodes: (RoleCode | string)[] = [...CENTER_ROLES, ...EXPENSE_ROLES];
const relevantPermissions = new Set(PERMISSIONS_VALUES);

// is this a legal role?
export function isSystemRole(role: string | RoleCode): boolean {
  return allRoles.includes(role as RoleCode);
}

// some permissions are only of use for authorizer
// while other can be relevant for services' handlers
export function isRelevantPermission(permission: Permission): boolean {
  return relevantPermissions.has(permission);
}

/** @deprecated this only checks for expense roles */
export function highestRole(roles: RoleCode[] | null): RoleCode | null {
  let highestRole: RoleCode | null = null;
  if (roles && roles.length) {
    // The role with the highest access control will appear first
    // in the list (lowest index value).
    let lowestIdx = -1;
    for (const role of roles) {
      const idx = scopedRoleCodes.indexOf(role);
      if (idx === -1) {
        // This really should not happen with enum values...
        continue;
      } else if (lowestIdx === -1 || idx < lowestIdx) {
        lowestIdx = idx;
        highestRole = role;
      }
    }
  }
  return highestRole;
}
