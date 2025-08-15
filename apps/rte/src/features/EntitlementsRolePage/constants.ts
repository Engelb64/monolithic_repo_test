import type { NoAccessPermission } from "./types";

export const NO_ACCESS_PERMISSION_NAME = "No access";
export const CAN_VIEW_PERMISSION_NAME = "Can view";
export const CAN_EDIT_PERMISSION_NAME = "Can edit";
export const ADMIN_PERMISSION_NAME = "Admin";

export const VIRTUAL_PERMISSIONS: {
  noAccess: NoAccessPermission;
} = {
  noAccess: "virtual_permission__no_access",
} as const;

export const ROLE_PAGE_MODES = {
  CREATE: "create",
  EDIT: "edit",
  VIEW: "view",
};

export const DISABLED_TEXT_CLASS = "text-[#6C7580]";

export const CONSTRAINT_TYPES = {
  costCenter: "cost-center",
} as const;
