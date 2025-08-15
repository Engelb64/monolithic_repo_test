import type { Role, UpsertRoleRequest } from "@core/entitlements-sdk";

export type CreateRoleRequest = {
  data: UpsertRoleRequest;
  originalRole?: Role;
};

export type UpdateRoleRequest = {
  ID: string;
  data: UpsertRoleRequest;
};
