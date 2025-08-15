import { Permission, PermissionKinds, Permissions } from "@core/access-checker";

export const getHighestLevelPermissions = (): Permission[] => {
  return Object.values(Permissions).flatMap((permissionGroup): Permission[] => {
    if (PermissionKinds.admin in permissionGroup) {
      return [permissionGroup.admin];
    }

    if (PermissionKinds.edit in permissionGroup) {
      // Had to add this type assertion because technically current groups with '.admin' level permissions cover all '.edit' level permissions,
      // so this evaluates to 'unknown' instead of 'Permission'
      const editPermission = permissionGroup.edit as Permission;

      if (PermissionKinds.action in permissionGroup) {
        return [editPermission, ...Object.values(permissionGroup.action)];
      }

      return [editPermission];
    }

    if (PermissionKinds.action in permissionGroup) {
      return Object.values(permissionGroup.action);
    }

    if (PermissionKinds.read in permissionGroup) {
      return [permissionGroup.read];
    }

    return [];
  });
};
