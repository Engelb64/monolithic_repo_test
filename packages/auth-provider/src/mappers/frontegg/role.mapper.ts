import type { RoleDto } from "../../api-schema/frontegg";
import type { Role } from "../../domain/role";

export const mapRoleDto = (role: RoleDto): Role => ({
  ID: role.id,
  key: role.key,
});
