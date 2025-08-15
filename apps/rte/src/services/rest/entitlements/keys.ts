const ENTITLEMENTS_KEY = "entitlements";

const UPSERT_KEY = "upsert";

export const getEntitlementsKey = () => [ENTITLEMENTS_KEY];

export const getUpdateRoleMutationKey = (): string[] => [
  ENTITLEMENTS_KEY,
  UPSERT_KEY,
  "updateRole",
];

export const getSearchRolesBaseQueryKey = (): string[] => [ENTITLEMENTS_KEY, "searchRoles"];

export const getSearchRolesQueryKey = (roleIDs: string[]) => [
  ...getSearchRolesBaseQueryKey(),
  roleIDs,
];

export const getRoleQueryKey = (roleID: string): string[] => [ENTITLEMENTS_KEY, "getRole", roleID];

export const getCreateRoleMutationKey = (): string[] => [
  ENTITLEMENTS_KEY,
  UPSERT_KEY,
  "createRole",
];

export const getRolesBaseQueryKey = (): string[] => [ENTITLEMENTS_KEY, "getRoles"];

export const getRolesQueryKey = (search?: string): string[] => [
  ...getRolesBaseQueryKey(),
  search || "all",
];

export const getDeleteRoleMutationKey = (): string[] => [ENTITLEMENTS_KEY, "deleteRole"];

export const getUpsertRoleMutationKey = (): string[] => [ENTITLEMENTS_KEY, UPSERT_KEY];
