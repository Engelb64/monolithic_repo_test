import { useCallback, useMemo } from "react";

import { RoleCode } from "@core/access-checker";
import { isSystemRole } from "@core/common/src/classes/Roles";
import { MAX_CUSTOMIZABLE_ROLES } from "@core/common/src/constants";
import type { Role } from "@core/entitlements-sdk";

import { GENERAL_ROLE_SELECT_ID } from "./GeneralRoleSelect";
import { LEGACY_TRAVEL_ARRANGER_CONFIGURATOR } from "./LegacyTravelArrangerConfigurator";
import {
  TRAVEL_ARRANGER_CONFIGURATOR_COST_CENTERS,
  TRAVEL_ARRANGER_CONFIGURATOR_USERS,
} from "./TravelArrangerConfigurator";
import type {
  CostCenter,
  EntitlementsConfiguration,
  InsightsChange,
  TravelConfiguration,
  User,
} from "./types";

export const ERROR_DELIMITER = " --- ";

export const useEntitlementsConfigurationActions = (
  configuration: EntitlementsConfiguration,
  onChange: (configuration: EntitlementsConfiguration) => void,
  availableCostCenters: CostCenter[],
) => {
  const handleRoleSelectChange = useCallback(
    (roles: Pick<Role, "ID" | "name">[]) => {
      const newRoleMap = new Map(roles.map((role) => [role.ID, role.name]));
      const isFMPresent = newRoleMap.has(RoleCode.FM);

      onChange({
        ...configuration,
        generalRoleSelect: {
          assignedRoles: newRoleMap,
        },
        insights: isFMPresent ? [] : configuration.insights,
      });
    },
    [configuration, onChange],
  );

  const handleInsightsChange = useCallback(
    (change: InsightsChange) => {
      const updatedInsights = change.kind === "all" ? availableCostCenters : change.costCenters;

      onChange({
        ...configuration,
        insights: updatedInsights,
      });
    },
    [availableCostCenters, configuration, onChange],
  );

  const handleTravelChange = useCallback(
    (value: TravelConfiguration) => {
      onChange({
        ...configuration,
        travel: value,
      });
    },
    [configuration, onChange],
  );

  const handleDelegateOfChange = useCallback(
    (delegateOf: User[]) => {
      onChange({
        ...configuration,
        delegateOf,
      });
    },
    [configuration, onChange],
  );

  return {
    onRoleSelectChange: handleRoleSelectChange,
    onInsightsChange: handleInsightsChange,
    onTravelChange: handleTravelChange,
    onDelegateOfChange: handleDelegateOfChange,
  };
};

export const useEntitlementsValidationRules = () => {
  return useMemo(() => {
    const validators: ((
      _: unknown,
      value: EntitlementsConfiguration,
      callback: (error?: string) => void,
    ) => void)[] = [
      (_, value, callback) => {
        if (value.travel.kind === "legacy-arranger" && value.travel.canBookFor.length === 0) {
          callback(
            `${LEGACY_TRAVEL_ARRANGER_CONFIGURATOR}${ERROR_DELIMITER}Select at least one user.`,
          );

          return;
        }

        callback();
      },
      (_, value, callback) => {
        if (
          value.travel.kind === "arranger" &&
          value.travel.bookingConfiguration.kind === "specified" &&
          value.travel.bookingConfiguration.forUsers.length === 0
        ) {
          callback(
            `${TRAVEL_ARRANGER_CONFIGURATOR_USERS}${ERROR_DELIMITER}Select at least one user.`,
          );

          return;
        }

        if (
          value.travel.kind === "arranger" &&
          value.travel.bookingConfiguration.kind === "scoped" &&
          Array.isArray(value.travel.bookingConfiguration.scope) &&
          value.travel.bookingConfiguration.scope.length === 0
        ) {
          callback(
            `${TRAVEL_ARRANGER_CONFIGURATOR_COST_CENTERS}${ERROR_DELIMITER}Select at least one cost center.`,
          );

          return;
        }

        callback();
      },
      (_, value, callback) => {
        const assignedCustomizableRoles = [...value.generalRoleSelect.assignedRoles.keys()].filter(
          (roleID) => !isSystemRole(roleID),
        );

        if (assignedCustomizableRoles.length > MAX_CUSTOMIZABLE_ROLES) {
          callback(
            `${GENERAL_ROLE_SELECT_ID}${ERROR_DELIMITER}You can only select up to ${MAX_CUSTOMIZABLE_ROLES} customizable roles.`,
          );

          return;
        }

        callback();
      },
    ];

    return validators.map((validator) => ({ validator }));
  }, []);
};

export const useUserAssignedCostCenters = (
  availableCostCenters: CostCenter[],
  userForm?: { costCenters?: CostCenter[] | string[] },
) =>
  useMemo(() => {
    const costCenters = userForm?.costCenters ?? [];
    const [costCenter] = costCenters;

    if (typeof costCenter === "string") {
      const userCostCenterIDs = new Set<string>(costCenters as string[]);

      return availableCostCenters.filter(({ ID }) => userCostCenterIDs.has(ID));
    }

    if (typeof costCenter === "object" && costCenter.ID && costCenter.name) {
      return costCenters as CostCenter[];
    }

    return [];
  }, [availableCostCenters, userForm?.costCenters]);
