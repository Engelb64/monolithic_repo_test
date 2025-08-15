import { useCallback, useContext, useEffect, useMemo } from "react";
import { useIsMutating } from "@tanstack/react-query";
import { shallowEqual } from "fast-equals";
import { useApolloClient } from "react-apollo";
import { useHistory } from "react-router-dom";

import {
  PermissionKinds,
  Permissions,
  RoleCode,
  type Permission,
  type PermissionGroup,
} from "@core/access-checker";
import {
  featureFlagsSet as launchDarklyFeatureFlags,
  useLazyFlag,
  type FeatureFlag as LaunchDarklyFeatureFlag,
} from "@core/feature-flags/clients";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import { getEntitlementsKey, getUpsertRoleMutationKey } from "../../services/rest/entitlements";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import * as Routes from "../../utils/routes";
import type { IAuthUser } from "../UserInfoPage/types";
import { ROLE_PAGE_MODES, VIRTUAL_PERMISSIONS } from "./constants";
import { useRolePageContext } from "./context";
import { roleWizardConfig, selectEntitiesOptions } from "./role-wizard";
import type {
  ActionConfig,
  ConstraintConfig,
  DescriptionConfig,
  RoleWizardPermissionGroup,
} from "./types";
import { isConstraintVisible } from "./utils";

type UsePermissionGroupProps = {
  permissionGroupKey: PermissionGroup;
  sectionKey: string;
  tabKey: string;
};

type UseSectionInfoProps = {
  sectionKey: string;
  tabKey: string;
};

export const useConstraintError = (permissionGroupKey: PermissionGroup) =>
  useRolePageContext((state) => state.errors.roleWizard[permissionGroupKey]?.constraint ?? "");

export const usePageHasErrors = () =>
  useRolePageContext(
    (state) =>
      state.errors.name.length > 0 ||
      Object.values(state.errors.roleWizard).some((error) => Boolean(error.constraint)),
  );

export const useLevelValue = (permissionGroupKey: PermissionGroup) =>
  useRolePageContext((state) => {
    const permissionGroup = state.current.roleWizard[permissionGroupKey];
    if (!permissionGroup || permissionGroup.kind !== "level") {
      throw new Error(`Permission group state not found: ${permissionGroupKey}`);
    }

    return permissionGroup.level;
  });

export const useActionCheckboxState = (
  permissionGroupKey: PermissionGroup,
  actionKey: Permission,
) =>
  useRolePageContext((state) => {
    const permissionGroup = state.current.roleWizard[permissionGroupKey];
    if (!permissionGroup) {
      throw new Error(`Permission group state not found: ${permissionGroupKey}`);
    }

    const actionState = permissionGroup.actions[actionKey];
    if (!actionState) {
      throw new Error(`Action state not found: ${actionKey}`);
    }

    return actionState;
  }, shallowEqual);

export const useLevelDescription = (
  permissionGroupKey: PermissionGroup,
  config?: DescriptionConfig,
) => {
  const value = useLevelValue(permissionGroupKey);

  return useMemo(() => {
    if (!config) {
      return undefined;
    }

    return config[value];
  }, [config, value]);
};

export const useIsLevelConstraintVisible = (
  permissionGroupKey: PermissionGroup,
  config?: ConstraintConfig,
) => {
  const levelValue = useLevelValue(permissionGroupKey);

  return isConstraintVisible(levelValue, config);
};

export const useAreLevelActionsVisible = (
  permissionGroupKey: PermissionGroup,
  configs?: ActionConfig[],
) => {
  const levelValue = useLevelValue(permissionGroupKey);

  return (
    levelValue !== VIRTUAL_PERMISSIONS.noAccess &&
    !levelValue.endsWith(PermissionKinds.read) &&
    !!configs &&
    configs.length > 0
  );
};

export const usePermissionGroupConfig = ({
  tabKey,
  sectionKey,
  permissionGroupKey,
}: UsePermissionGroupProps): RoleWizardPermissionGroup =>
  useMemo(() => {
    const permissionGroup =
      roleWizardConfig[tabKey]?.sections[sectionKey]?.permissionGroups[permissionGroupKey];

    if (!permissionGroup) {
      throw new Error(`Permission group not found: ${tabKey}.${sectionKey}.${permissionGroupKey}`);
    }

    return permissionGroup;
  }, [permissionGroupKey, sectionKey, tabKey]);

export const useSectionConfig = ({ tabKey, sectionKey }: UseSectionInfoProps) =>
  useMemo(() => {
    const section = roleWizardConfig[tabKey]?.sections[sectionKey];
    if (!section) {
      throw new Error(`Section not found: ${tabKey}.${sectionKey}`);
    }

    return {
      title: section.title,
      description: section.description,
      permissionGroups: Object.keys(section.permissionGroups) as PermissionGroup[],
    };
  }, [sectionKey, tabKey]);

export const useTabsConfig = () =>
  useMemo(
    () =>
      Object.entries(roleWizardConfig).map(([tabKey, tabConfig]) => ({
        tabKey,
        title: tabConfig.title,
        sectionKeys: Object.keys(tabConfig.sections),
      })),
    [],
  );

export const useIsPageDisabled = () => {
  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.entitlements.admin],
  });

  return !hasAdminAccess;
};

export const useIsViewMode = () => {
  return useRolePageContext((state) => state.mode === ROLE_PAGE_MODES.VIEW);
};

export const useIsMutatingRole = () => {
  const ongoingMutationCount = useIsMutating(getEntitlementsKey());

  return ongoingMutationCount > 0;
};

export const useIsUpsertingRole = () => {
  const ongoingMutationCount = useIsMutating(getUpsertRoleMutationKey());

  return ongoingMutationCount > 0;
};

export const useIsWizardDisabled = () => {
  const isViewMode = useIsViewMode();
  const isMutating = useIsMutatingRole();

  return isViewMode || isMutating;
};

export const useConstraintScope = (permissionGroupKey: PermissionGroup) =>
  useRolePageContext((state) => {
    const permissionGroup = state.current.roleWizard[permissionGroupKey];
    if (!permissionGroup || permissionGroup.kind !== "level") {
      throw new Error(`Permission group state not found: ${permissionGroupKey}`);
    }

    const value = permissionGroup.constraint;
    if (!value) {
      throw new Error(`Scope not found for constraint: ${permissionGroupKey}`);
    }

    return value;
  }, shallowEqual);

export const useGoBack = () => {
  const history = useHistory();

  return useCallback(() => {
    history.replace(Routes.ENTITLEMENTS);
  }, [history]);
};

export const useConstraintsPrefetch = () => {
  const isWizardDisabled = useIsWizardDisabled();
  const client = useApolloClient();

  useEffect(() => {
    if (isWizardDisabled) {
      return;
    }

    selectEntitiesOptions.forEach((option) => {
      void client.query({
        query: option.dropdown.query,
      });
    });
  }, [client, isWizardDisabled]);
};

export const useIsPermissionGroupVisible = (config: RoleWizardPermissionGroup) => {
  const hasLaunchDarklyFlag = useLazyFlag();
  const authUser = useContext<IAuthUser>(AuthUserContext);
  const authUserFeatureFlags = useMemo(() => new Set<string>(authUser.toggles ?? []), [authUser]);

  return useMemo(() => {
    const requiredFlags = config.requiredFeatureFlags;
    if (!requiredFlags || requiredFlags.length === 0) {
      return true;
    }

    return requiredFlags.every((flag) => {
      const launchDarklyFlag = flag as LaunchDarklyFeatureFlag;
      if (launchDarklyFeatureFlags.has(launchDarklyFlag)) {
        return hasLaunchDarklyFlag(launchDarklyFlag);
      }

      return authUserFeatureFlags.has(flag);
    });
  }, [authUserFeatureFlags, config.requiredFeatureFlags, hasLaunchDarklyFlag]);
};
