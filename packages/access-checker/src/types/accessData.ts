import type { PermissionKey as Permission } from "./permissions";
import type { RoleCode } from "./roles";

export type AccessData = {
  permissions?: Permission[];
  roles?: (RoleCode | string)[];
};
