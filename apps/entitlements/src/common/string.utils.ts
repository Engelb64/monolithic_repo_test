type PrefixType = "ORG" | "ROLE" | "NAME" | "DELETED";

/**
 * Generates a partition or sort key.
 * @param prefix - The key prefix (e.g., "ORG", "ROLE", "NAME", "DELETED").
 * @param value - Must be a RoleCode, UUID, or a role name (string).
 * @param type - Required when prefix is "DELETED" (e.g., "ROLE" or "NAME").
 * @returns A formatted key string.
 */
export function createKey(
  prefix: PrefixType,
  value: string,
  type?: Exclude<PrefixType, "DELETED">,
): string {
  if (prefix === "DELETED" && type) {
    return `${prefix}#${type}#${value}`;
  }
  return `${prefix}#${value}`;
}

export const createPKString = (orgID: string) => createKey("ORG", orgID);
export const createGSI1PKString = (orgID: string) => createKey("ORG", orgID);
export const createSKString = (roleID: string) => createKey("ROLE", roleID);
export const createGSI1SKString = (roleName: string) => createKey("NAME", roleName);

export const createDeletedSKString = (roleID: string) => createKey("DELETED", roleID, "ROLE");

export const createDeletedGSI1SKString = (roleName: string) =>
  createKey("DELETED", roleName, "NAME");
