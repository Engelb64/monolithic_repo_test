import type { ReactNode } from "react";
import type { DocumentNode } from "graphql";

import type { Permission, PermissionGroup } from "@core/access-checker";
import type { ConstraintItem, Role } from "@core/entitlements-sdk";
import { type FeatureFlag as LaunchDarklyFeatureFlag } from "@core/feature-flags/clients";

import { type FeatureFlag as MotherDuckFeatureFlag } from "../../utils/featureFlags";
import type { CONSTRAINT_TYPES } from "./constants";

export type LevelDropdownOption = {
  ID: VirtualPermission | Permission;
  name: string;
};

type LevelDropdownConfig = {
  options: LevelDropdownOption[];
};

type ConstraintTypeMap = typeof CONSTRAINT_TYPES;
export type ConstraintType = ConstraintTypeMap[keyof ConstraintTypeMap];

type AllCostCentersConstraintOption = {
  kind: "all";
  name: string;
  type: ConstraintTypeMap["costCenter"];
};

export type SelectEntitiesConstraintOption<TConstraintType extends ConstraintType> = {
  dropdown: {
    notFoundContent: string;
    optionKey: string;
    optionValue: string;
    placeholder: string;
    query: DocumentNode;
    queryDataField: string;
    serverSearchKey: string;
  };
  errors: {
    atLeastOne: string;
    maxItems: string;
  };
  kind: "select";
  name: string;
  type: TConstraintType;
};

type CostCenterConstraintOption =
  | AllCostCentersConstraintOption
  | SelectEntitiesConstraintOption<"cost-center">;

export type ConstraintConfigScopeOption = CostCenterConstraintOption;

export type ConstraintConfig = {
  scopeOptions: ConstraintConfigScopeOption[];
  title: string;
};

export type ActionConfig = {
  key: Permission;
  title: string;
};

export type DescriptionConfig = Partial<Record<VirtualPermission | Permission, ReactNode>>;

export type LevelConfig = {
  kind: "level";
  levelDropdown: LevelDropdownConfig;
  title: string;
  actions?: ActionConfig[];
  constraint?: ConstraintConfig;
  description?: DescriptionConfig;
  requiredFeatureFlags?: (MotherDuckFeatureFlag | LaunchDarklyFeatureFlag)[];
};

export type ActionGroupConfig = {
  actions: ActionConfig[];
  kind: "action-group";
  title: string;
  requiredFeatureFlags?: (MotherDuckFeatureFlag | LaunchDarklyFeatureFlag)[];
};

export type RoleWizardPermissionGroup = LevelConfig | ActionGroupConfig;

type RoleWizardSection = {
  permissionGroups: Partial<Record<PermissionGroup, RoleWizardPermissionGroup>>;
  description?: ReactNode;
  title?: string;
};

type RoleWizardTab = {
  sections: Record<string, RoleWizardSection>;
  title: string;
};

export type RoleWizardConfig = Record<string, RoleWizardTab>;

type AllCostCentersConstraintState = {
  kind: "all";
  type: ConstraintTypeMap["costCenter"];
};

type SelectEntitiesConstraintState<TConstraintType extends ConstraintType> = {
  entities: ConstraintItem[];
  kind: "select";
  type: TConstraintType;
};

type CostCenterConstraintState =
  | AllCostCentersConstraintState
  | SelectEntitiesConstraintState<"cost-center">;

export type ConstraintState = CostCenterConstraintState;

type ActionState = {
  isChecked: boolean;
  isDisabled?: boolean;
};

export type ActionsState = Partial<Record<Permission, ActionState>>;

export type LevelState = {
  actions: ActionsState;
  groupPermissions: Set<Permission>;
  kind: "level";
  level: VirtualPermission | Permission;
  constraint?: ConstraintState;
};

export type ActionGroupState = {
  actions: ActionsState;
  groupPermissions: Set<Permission>;
  kind: "action-group";
};

export type PermissionGroupState = LevelState | ActionGroupState;

export type RoleWizardState = Partial<Record<PermissionGroup, PermissionGroupState>>;

export type RouteParams = {
  id?: string;
};

export type NoAccessPermission = "virtual_permission__no_access";
export type CanEditPermission = "virtual_permission__can_edit";

export type ActionPermissionChange = "added" | "removed";

export type VirtualPermission = NoAccessPermission | CanEditPermission;

export type GroupedPermissions = Map<PermissionGroup, Set<Permission>>;

export type PermissionError = {
  constraint: string;
};

export type RolePageChangeKind = "added" | "updated" | "removed";

export type RolePageConstraintChange = {
  ID: string;
  changeKind: RolePageChangeKind;
  title: string;
};

export type RolePagePermissionChange = {
  changeKind: RolePageChangeKind;
  constraints: RolePageConstraintChange[];
  permissionKey: VirtualPermission | Permission;
  title: string;
};

export type RolePageChangeSection = {
  changes: RolePagePermissionChange[];
  title: string;
};

export type RolePageNameChange = {
  current: string;
  original: string;
};

export type RolePageChanges = {
  permissionSections: RolePageChangeSection[];
  name?: RolePageNameChange;
};

type DeleteModalState = {
  kind: "delete";
  role: Role;
};

type DiscardModalState = {
  hasChanges: boolean;
  kind: "discard";
};

type ReviewModalState = {
  kind: "review";
  changes?: RolePageChanges;
};

type ModalState = DeleteModalState | DiscardModalState | ReviewModalState;

export type State = {
  current: {
    name: string;
    roleWizard: RoleWizardState;
  };
  errors: {
    name: string;
    roleWizard: Partial<Record<PermissionGroup, PermissionError>>;
  };
  mode: string; // setting this to string union results in a type error in zustand for some reason
  modal?: ModalState;
  original?: Role;
};

type SetActionPermissionProps = {
  change: ActionPermissionChange;
  permissionGroupKey: PermissionGroup;
  permissionKey: Permission;
};

type SetLevelPermissionProps = {
  level: VirtualPermission | Permission;
  permissionGroupKey: PermissionGroup;
};

type SetPermissionConstraintProps = {
  permissionGroupKey: PermissionGroup;
  value: ConstraintState;
};

type Actions = {
  closeModal: () => void;
  deleteRole: () => void;
  discardChanges: () => void;
  reviewChanges: () => void;
  setActionPermission: (props: SetActionPermissionProps) => void;
  setLevelPermission: (props: SetLevelPermissionProps) => void;
  setOriginalRole: (role: Role) => void;
  setPermissionConstraint: (props: SetPermissionConstraintProps) => void;
  setRoleName: (name: string) => void;
};

export type RolePageState = State & Actions;

export type RolePageLocationState = {
  role: Role;
  source: "edit" | "duplication";
};
