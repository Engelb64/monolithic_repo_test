/* eslint-disable no-param-reassign */
import type { Location } from "history";
import { createStore } from "zustand";
import { immer } from "zustand/middleware/immer";

import { RoleCode, type PermissionGroup } from "@core/access-checker";
import { MAX_CONSTRAINT_ITEMS } from "@core/entitlements-sdk";

import { ROLE_PAGE_MODES } from "./constants";
import { permissionGroupConfigMap } from "./role-wizard";
import type {
  ConstraintState,
  RolePageLocationState,
  RolePageState,
  RouteParams,
  State,
} from "./types";
import {
  getPageChanges,
  parseRoleWizardState,
  updateActionPermission,
  updateLevelPermission,
  updatePermissionGroupState,
} from "./utils";

type RolePageStoreProps = {
  location: Location<RolePageLocationState | undefined>;
  params: RouteParams;
};

export type RolePageStore = ReturnType<typeof createRolePageStore>;

const getConstraintError = (constraint: ConstraintState, permissionGroupKey: PermissionGroup) => {
  const permissionGroupConfig = permissionGroupConfigMap.get(permissionGroupKey);
  if (permissionGroupConfig?.kind !== "level") {
    return "";
  }

  const constraintConfig = permissionGroupConfig.constraint?.scopeOptions.find(
    (option) => option.type === constraint.type && option.kind === constraint.kind,
  );

  if (!constraintConfig) {
    return "";
  }

  if (
    constraint.kind === "select" &&
    constraintConfig.kind === "select" &&
    constraint.entities.length === 0
  ) {
    return constraintConfig.errors.atLeastOne;
  }

  if (
    constraint.kind === "select" &&
    constraintConfig.kind === "select" &&
    constraint.entities.length > MAX_CONSTRAINT_ITEMS
  ) {
    return constraintConfig.errors.maxItems;
  }

  return "";
};

const getInitialState = ({ location, params }: RolePageStoreProps): State => {
  const errors: State["errors"] = {
    name: "",
    roleWizard: {},
  };

  if (location.state?.source !== "duplication" && location.state?.role.ID === RoleCode.FM) {
    return {
      mode: ROLE_PAGE_MODES.VIEW,
      original: location.state.role,
      current: {
        name: location.state.role.name,
        roleWizard: parseRoleWizardState(
          location.state.role.permissions,
          location.state.role.constraints ?? {},
        ),
      },
      errors,
    };
  }

  const roleName = location.state?.role.name ?? "";

  return {
    mode:
      params.id && location.state?.source === "edit"
        ? ROLE_PAGE_MODES.EDIT
        : ROLE_PAGE_MODES.CREATE,
    original: location.state?.role,
    current: {
      name: location.state?.source === "duplication" ? `${roleName} copy` : roleName,
      roleWizard: parseRoleWizardState(
        location.state?.role.permissions ?? [],
        location.state?.role.constraints ?? {},
      ),
    },
    errors,
  };
};

export const createRolePageStore = (props: RolePageStoreProps) =>
  createStore<RolePageState>()(
    immer((set) => ({
      ...getInitialState(props),
      setOriginalRole: (originalRole) =>
        set((state) => {
          state.original = originalRole;

          state.mode =
            originalRole.ID === (RoleCode.FM as string)
              ? ROLE_PAGE_MODES.VIEW
              : ROLE_PAGE_MODES.EDIT;

          state.current = {
            name: originalRole.name,
            roleWizard: parseRoleWizardState(
              originalRole.permissions,
              originalRole.constraints ?? {},
            ),
          };

          state.errors = {
            name: "",
            roleWizard: {},
          };
        }),
      deleteRole: () =>
        set((state) => {
          if (state.original?.ID) {
            state.modal = {
              kind: "delete",
              role: state.original,
            };
          }
        }),
      discardChanges: () =>
        set((state) => {
          const changes = getPageChanges(state.current, {
            name: state.original?.name ?? "",
            roleWizard: parseRoleWizardState(
              state.original?.permissions ?? [],
              state.original?.constraints ?? {},
            ),
          });

          state.modal = {
            kind: "discard",
            hasChanges: Boolean(changes),
          };
        }),
      reviewChanges: () =>
        set((state) => {
          const changes = getPageChanges(state.current, {
            name: state.original?.name ?? "",
            roleWizard: parseRoleWizardState(
              state.original?.permissions ?? [],
              state.original?.constraints ?? {},
            ),
          });

          state.modal = {
            kind: "review",
            changes,
          };
        }),
      closeModal: () =>
        set((state) => {
          state.modal = undefined;
        }),
      setRoleName: (name: string) =>
        set((state) => {
          const error = name.length === 0 ? "Role name is required" : "";

          state.current.name = name;
          state.errors.name = error;
        }),
      setActionPermission: ({ permissionKey, permissionGroupKey, change }) =>
        set((state) => {
          const permissionGroupState = state.current.roleWizard[permissionGroupKey];
          if (!permissionGroupState) {
            return;
          }

          const groupPermissions = updateActionPermission(
            permissionGroupState.groupPermissions,
            permissionGroupKey,
            permissionKey,
            change,
          );

          state.current.roleWizard[permissionGroupKey] = updatePermissionGroupState({
            state: permissionGroupState,
            permissionGroup: permissionGroupKey,
            permissions: groupPermissions,
          });
        }),
      setLevelPermission: ({ level, permissionGroupKey }) =>
        set((state) => {
          const permissionGroupState = state.current.roleWizard[permissionGroupKey];
          if (!permissionGroupState || permissionGroupState.kind !== "level") {
            return;
          }

          const groupPermissions = updateLevelPermission(
            permissionGroupState.groupPermissions,
            permissionGroupKey,
            level,
          );

          state.current.roleWizard[permissionGroupKey] = updatePermissionGroupState({
            state: permissionGroupState,
            permissionGroup: permissionGroupKey,
            permissions: groupPermissions,
            level,
          });
        }),
      setPermissionConstraint: ({ permissionGroupKey, value }) =>
        set((state) => {
          const permissionGroupState = state.current.roleWizard[permissionGroupKey];
          if (!permissionGroupState || permissionGroupState.kind !== "level") {
            return;
          }

          state.errors.roleWizard[permissionGroupKey] = {
            constraint: getConstraintError(value, permissionGroupKey),
          };

          state.current.roleWizard[permissionGroupKey] = updatePermissionGroupState({
            state: permissionGroupState,
            permissionGroup: permissionGroupKey,
            constraint: value,
          });
        }),
    })),
  );
