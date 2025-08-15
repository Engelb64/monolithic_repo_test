import { z } from "zod";

import {
  ConstrainablePermissionGroups,
  ConstraintTypes,
  PermissionGroups,
  PermissionKinds,
  type ConstraintType as BackendConstraintType,
  type ConstrainablePermissionGroup,
  type Permission,
  type PermissionGroup,
} from "@core/access-checker";
import type { ConstraintGroup, Constraints, ConstraintsInput } from "@core/entitlements-sdk";

import { VIRTUAL_PERMISSIONS } from "./constants";
import { permissionGroupConfigMap, roleWizardConfig } from "./role-wizard";
import type {
  ActionGroupConfig,
  ActionGroupState,
  ActionPermissionChange,
  ActionsState,
  ConstraintConfig,
  ConstraintState,
  ConstraintType as FrontendConstraintType,
  GroupedPermissions,
  LevelConfig,
  LevelDropdownOption,
  LevelState,
  PermissionGroupState,
  RolePageChangeKind,
  RolePageChanges,
  RolePageChangeSection,
  RolePageConstraintChange,
  RolePageNameChange,
  RolePagePermissionChange,
  RolePageState,
  RoleWizardPermissionGroup,
  RoleWizardState,
  VirtualPermission,
} from "./types";

const permissionGroupValues = Object.values(PermissionGroups) as [
  PermissionGroup,
  ...PermissionGroup[],
];

const permissionGroupEnumSchema = z.enum(permissionGroupValues);

export const groupPermissions = (permissions: Permission[]): GroupedPermissions => {
  const initialValue = new Map(
    Object.values(PermissionGroups).map((group) => [group, new Set<Permission>()]),
  );

  return permissions.reduce<Map<PermissionGroup, Set<Permission>>>((acc, permission) => {
    const [groupKey] = permission.split(".");
    const parseResult = permissionGroupEnumSchema.safeParse(groupKey);
    if (!parseResult.success) {
      return acc;
    }

    const group = acc.get(parseResult.data) ?? new Set<Permission>();

    group.add(permission);
    acc.set(parseResult.data, group);

    return acc;
  }, initialValue);
};

export const isConstraintVisible = (
  levelValue: VirtualPermission | Permission,
  config?: ConstraintConfig,
) => {
  return (
    Boolean(config) &&
    levelValue !== VIRTUAL_PERMISSIONS.noAccess &&
    !levelValue.endsWith(PermissionKinds.admin)
  );
};

export const getSelectedLevel = (
  options: LevelDropdownOption[],
  permissions: Set<Permission>,
  permissionGroup: PermissionGroup,
): VirtualPermission | Permission => {
  const optionsSet = new Set(options.map((option) => option.ID));

  const adminPermission = `${permissionGroup}.${PermissionKinds.admin}` as Permission;
  if (optionsSet.has(adminPermission) && permissions.has(adminPermission)) {
    return adminPermission;
  }

  const editPermission = `${permissionGroup}.${PermissionKinds.edit}` as Permission;
  if (optionsSet.has(editPermission) && permissions.has(editPermission)) {
    return editPermission;
  }

  const readPermission = `${permissionGroup}.${PermissionKinds.read}` as Permission;
  if (optionsSet.has(readPermission) && permissions.has(readPermission)) {
    return readPermission;
  }

  return VIRTUAL_PERMISSIONS.noAccess;
};

export const updateLevelPermission = (
  permissions: Set<Permission>,
  groupKey: PermissionGroup,
  levelPermission: VirtualPermission | Permission,
): Set<Permission> => {
  permissions.clear();

  if (levelPermission === VIRTUAL_PERMISSIONS.noAccess) {
    return permissions;
  }

  const readPermission = `${groupKey}.${PermissionKinds.read}` as Permission;
  const editPermission = `${groupKey}.${PermissionKinds.edit}` as Permission;
  const adminPermission = `${groupKey}.${PermissionKinds.admin}` as Permission;

  if (levelPermission === readPermission) {
    permissions.add(readPermission);

    return permissions;
  }

  if (levelPermission === editPermission) {
    permissions.add(readPermission);
    permissions.add(editPermission);

    return permissions;
  }

  if (levelPermission === adminPermission) {
    permissions.add(adminPermission);

    return permissions;
  }

  throw new Error(`Permission ${levelPermission} is not a level permission for group ${groupKey}`);
};

export const updateActionPermission = (
  permissions: Set<Permission>,
  groupKey: PermissionGroup,
  actionPermission: Permission,
  change: ActionPermissionChange,
): Set<Permission> => {
  if (!actionPermission.startsWith(`${groupKey}.${PermissionKinds.action}`)) {
    throw new Error("Action permission does not belong to the group");
  }

  if (permissions.has(`${groupKey}.${PermissionKinds.admin}` as Permission)) {
    throw new Error("Cannot update action permission when admin permission is present");
  }

  if (change === "added") {
    permissions.add(actionPermission);
  } else {
    permissions.delete(actionPermission);
  }

  return permissions;
};

type ParsePermissionGroupLevelStateProps = {
  config: LevelConfig;
  permissionGroup: PermissionGroup;
  permissions: Set<Permission>;
  constraint?: ConstraintState;
  level?: VirtualPermission | Permission;
};

const parsePermissionGroupLevelState = ({
  permissionGroup,
  permissions,
  config,
  level,
  constraint,
}: ParsePermissionGroupLevelStateProps): LevelState => {
  const levelValue =
    level ?? getSelectedLevel(config.levelDropdown.options, permissions, permissionGroup);

  const isAdmin = levelValue === (`${permissionGroup}.${PermissionKinds.admin}` as Permission);
  const hasConstraint = isConstraintVisible(levelValue, config.constraint);

  let constraintState: ConstraintState | undefined;
  if (hasConstraint) {
    constraintState = constraint ?? {
      type: "cost-center",
      kind: "all",
    };
  }

  return {
    kind: "level",
    groupPermissions: permissions,
    level: levelValue,
    actions: (config?.actions ?? []).reduce<ActionsState>((acc, actionConfig) => {
      acc[actionConfig.key] = {
        isChecked: permissions.has(actionConfig.key) || isAdmin,
        isDisabled: isAdmin,
      };

      return acc;
    }, {}),
    constraint: constraintState,
  };
};

type ParseActionGroupStateProps = {
  config: ActionGroupConfig;
  permissions: Set<Permission>;
};

const parseActionGroupState = ({
  permissions,
  config,
}: ParseActionGroupStateProps): ActionGroupState => {
  return {
    kind: "action-group",
    groupPermissions: permissions,
    actions: config.actions.reduce<ActionsState>((acc, actionConfig) => {
      acc[actionConfig.key] = {
        isChecked: permissions.has(actionConfig.key),
      };

      return acc;
    }, {}),
  };
};

type ParsePermissionGroupStateProps = {
  permissionGroup: PermissionGroup;
  permissions: Set<Permission>;
  constraint?: ConstraintState;
  level?: VirtualPermission | Permission;
};

export const parsePermissionGroupState = ({
  permissionGroup,
  permissions,
  level,
  constraint,
}: ParsePermissionGroupStateProps): PermissionGroupState | undefined => {
  const config = permissionGroupConfigMap.get(permissionGroup);
  if (!config) {
    return undefined;
  }

  if (config.kind === "level") {
    return parsePermissionGroupLevelState({
      config,
      permissions,
      permissionGroup,
      level,
      constraint,
    });
  }

  if (config.kind === "action-group") {
    return parseActionGroupState({
      config,
      permissions,
    });
  }

  return undefined;
};

type UpdatePermissionGroupStateProps = {
  permissionGroup: PermissionGroup;
  state: PermissionGroupState;
  constraint?: ConstraintState;
  level?: VirtualPermission | Permission;
  permissions?: Set<Permission>;
};

export const updatePermissionGroupState = ({
  state,
  permissionGroup,
  permissions,
  level,
  constraint,
}: UpdatePermissionGroupStateProps): PermissionGroupState | undefined => {
  let levelValue = level;
  if (!levelValue && state.kind === "level") {
    levelValue = state.level;
  }

  let constraintValue = constraint;
  if (!constraintValue && state.kind === "level") {
    constraintValue = state.constraint;
  }

  let permissionsValue = permissions;
  if (!permissionsValue) {
    permissionsValue = state.groupPermissions;
  }

  return parsePermissionGroupState({
    permissionGroup,
    permissions: permissionsValue,
    level: levelValue,
    constraint: constraintValue,
  });
};

const mapConstraint = (constraint?: ConstraintGroup): ConstraintState | undefined => {
  if (!constraint) {
    return undefined;
  }

  let constraintType: FrontendConstraintType | undefined;
  if (constraint.type === ConstraintTypes.costCenter) {
    constraintType = "cost-center";
  }

  if (!constraintType) {
    throw new Error(`Unknown constraint type ${constraint.type}`);
  }

  return {
    kind: "select",
    entities: constraint.list,
    type: constraintType,
  };
};

export const parseRoleWizardState = (
  permissions: Permission[],
  constraints: Constraints,
): RoleWizardState =>
  [...groupPermissions(permissions).entries()].reduce<RoleWizardState>(
    (acc, [permissionGroup, permissionSet]) => {
      const groupConstraint = constraints[permissionGroup as ConstrainablePermissionGroup];

      const permissionGroupState = parsePermissionGroupState({
        permissionGroup,
        permissions: permissionSet,
        constraint: mapConstraint(groupConstraint),
      });

      if (!permissionGroupState) {
        return acc;
      }

      acc[permissionGroup] = permissionGroupState;

      return acc;
    },
    {},
  );

const getLevelPermissionChangeKind = (
  current: VirtualPermission | Permission,
  original: VirtualPermission | Permission,
  constraintChanges: RolePageConstraintChange[],
): RolePageChangeKind | undefined => {
  if (current === VIRTUAL_PERMISSIONS.noAccess && original !== VIRTUAL_PERMISSIONS.noAccess) {
    return "removed";
  }

  if (original === VIRTUAL_PERMISSIONS.noAccess && current !== VIRTUAL_PERMISSIONS.noAccess) {
    return "added";
  }

  if (current !== original || constraintChanges.length > 0) {
    return "updated";
  }

  return undefined;
};

const getLevelPermissionChangeTitle = (value: VirtualPermission | Permission, title: string) => {
  if (value.endsWith(PermissionKinds.read)) {
    return `Can view ${title}`;
  }

  if (value.endsWith(PermissionKinds.edit)) {
    return `Can edit ${title}`;
  }

  if (value.endsWith(PermissionKinds.admin)) {
    return `Admin for ${title}`;
  }

  throw new Error(`Cannot determine title for permission ${value}`);
};

const getConstraintChanges = (
  current?: ConstraintState,
  original?: ConstraintState,
): RolePageConstraintChange[] => {
  const originalMap = new Map(
    original?.kind === "select" ? original.entities.map((entity) => [entity.ID, entity]) : [],
  );

  const currentConstraintValue = current?.kind === "select" ? current.entities : [];

  const addedEntities = currentConstraintValue.reduce<RolePageConstraintChange[]>((acc, entity) => {
    // entity was not changed
    if (originalMap.delete(entity.ID)) {
      return acc;
    }

    acc.push({
      ID: entity.ID,
      changeKind: "added",
      title: entity.name,
    });

    return acc;
  }, []);

  const removedEntities: RolePageConstraintChange[] = [...originalMap.values()].map((entity) => ({
    ID: entity.ID,
    changeKind: "removed",
    title: entity.name,
  }));

  return [...removedEntities, ...addedEntities];
};

const getLevelPermissionChange = (
  current: PermissionGroupState,
  original: PermissionGroupState,
  config: RoleWizardPermissionGroup,
): RolePagePermissionChange | undefined => {
  if (current.kind !== "level" || original.kind !== "level") {
    return undefined;
  }

  const constraintChanges = getConstraintChanges(current.constraint, original.constraint);
  const changeKind = getLevelPermissionChangeKind(current.level, original.level, constraintChanges);

  if (!changeKind) {
    return undefined;
  }

  const title = getLevelPermissionChangeTitle(
    changeKind === "removed" ? original.level : current.level,
    config.title,
  );

  return {
    permissionKey: current.level,
    changeKind,
    title,
    constraints: constraintChanges,
  };
};

const getActionPermissionChanges = (
  current: PermissionGroupState,
  original: PermissionGroupState,
  config: RoleWizardPermissionGroup,
): RolePagePermissionChange[] => {
  const originalActionsMap = new Map(
    Object.entries(original.actions).map(([key, actionState]) => [
      key as Permission,
      actionState.isChecked,
    ]) ?? [],
  );

  const actionConfigMap = new Map(
    (config?.actions ?? []).map((actionConfig) => [actionConfig.key, actionConfig]),
  );

  return (
    Object.entries(current.actions).reduce<RolePagePermissionChange[]>(
      (acc, [key, actionState]) => {
        const permissionKey = key as Permission;
        const actionConfig = actionConfigMap.get(permissionKey);

        if (!actionConfig) {
          return acc;
        }

        if (actionState.isChecked && !originalActionsMap.get(permissionKey)) {
          acc.push({
            permissionKey,
            changeKind: "added",
            title: actionConfig.title,
            constraints: [],
          });
        }

        if (!actionState.isChecked && originalActionsMap.get(permissionKey)) {
          acc.push({
            permissionKey,
            changeKind: "removed",
            title: actionConfig.title,
            constraints: [],
          });
        }

        return acc;
      },
      [],
    ) ?? []
  );
};

const getPermissionGroupChanges = (
  current: RoleWizardState,
  original: RoleWizardState,
  permissionGroupKey: PermissionGroup,
  permissionGroupConfig: RoleWizardPermissionGroup,
) => {
  const currentPermissionGroup = current[permissionGroupKey];
  const originalPermissionGroup = original[permissionGroupKey];

  if (!currentPermissionGroup || !originalPermissionGroup) {
    return [];
  }

  const levelPermissionChange = getLevelPermissionChange(
    currentPermissionGroup,
    originalPermissionGroup,
    permissionGroupConfig,
  );

  const actionPermissionChanges = getActionPermissionChanges(
    currentPermissionGroup,
    originalPermissionGroup,
    permissionGroupConfig,
  );

  return levelPermissionChange
    ? [levelPermissionChange, ...actionPermissionChanges]
    : actionPermissionChanges;
};

const groupChangeSectionsByTitle = (
  changeSections: RolePageChangeSection[],
): RolePageChangeSection[] => {
  const grouped = changeSections.reduce<Record<string, RolePageChangeSection>>((acc, section) => {
    const existingSection = acc[section.title];
    if (existingSection) {
      existingSection.changes.push(...section.changes);

      return acc;
    }

    acc[section.title] = section;

    return acc;
  }, {});

  return Object.values(grouped);
};

export const getPageChanges = (
  current: RolePageState["current"],
  original: RolePageState["current"],
): RolePageChanges | undefined => {
  let nameChange: RolePageNameChange | undefined;
  if (current.name !== original.name) {
    nameChange = {
      current: current.name,
      original: original.name,
    };
  }

  let permissionSections = Object.values(roleWizardConfig)
    .flatMap((tab) =>
      Object.values(tab.sections).map((section) => ({
        title: section.title ?? tab.title,
        changes: Object.entries(section.permissionGroups).reduce<RolePagePermissionChange[]>(
          (acc, [key, permissionGroupConfig]) => {
            const permissionGroupChanges = getPermissionGroupChanges(
              current.roleWizard,
              original.roleWizard,
              key as PermissionGroup,
              permissionGroupConfig,
            );

            acc.push(...permissionGroupChanges);

            return acc;
          },
          [],
        ),
      })),
    )
    .filter(({ changes }) => changes.length > 0);

  permissionSections = groupChangeSectionsByTitle(permissionSections);

  if (!nameChange && permissionSections.length === 0) {
    return undefined;
  }

  return {
    permissionSections,
    name: nameChange,
  };
};

export const flattenPermissions = (roleWizard: RoleWizardState): Permission[] => {
  return Object.values(roleWizard).flatMap((permissionGroup) => [
    ...permissionGroup.groupPermissions,
  ]);
};

export const buildConstraintsInput = (roleWizard: RoleWizardState): ConstraintsInput => {
  const validGroupKeys = new Set(Object.values(ConstrainablePermissionGroups));

  return Object.entries(roleWizard).reduce<ConstraintsInput>((acc, [permissionGroupKey, state]) => {
    if (state.kind !== "level" || state.constraint?.kind !== "select") {
      return acc;
    }

    const groupKey = permissionGroupKey as ConstrainablePermissionGroup;
    if (!validGroupKeys.has(groupKey)) {
      return acc;
    }

    let type: BackendConstraintType | undefined;
    if (state.constraint.type === "cost-center") {
      type = ConstraintTypes.costCenter;
    }

    if (!type) {
      return acc;
    }

    acc[groupKey] = {
      type,
      list: state.constraint.entities.map((entity) => entity.ID),
    };

    return acc;
  }, {});
};
