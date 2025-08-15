import { BadRequestException } from "@nestjs/common";

import { Permission, PermissionGroup, PERMISSIONS_VALUES } from "@core/access-checker";

const validPermissions = new Set(PERMISSIONS_VALUES);

export const groupPermissions = (
  permissions: Permission[],
): Map<PermissionGroup, Set<Permission>> => {
  return permissions.reduce<Map<PermissionGroup, Set<Permission>>>((acc, permission) => {
    if (!validPermissions.has(permission)) {
      throw new BadRequestException(`Invalid permission: ${permission}`);
    }

    const [groupKey] = permission.split(".");
    const permissionGroup = groupKey as PermissionGroup;

    const permissionsInGroup = acc.get(permissionGroup) ?? new Set<Permission>();

    permissionsInGroup.add(permission);
    acc.set(permissionGroup, permissionsInGroup);

    return acc;
  }, new Map());
};
