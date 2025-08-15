import { useCallback } from "react";

import type { Permission, PermissionGroup } from "@core/access-checker";
import { Text } from "@core/ui";

import { DISABLED_TEXT_CLASS, VIRTUAL_PERMISSIONS } from "../constants";
import { useRolePageContext } from "../context";
import { useIsPageDisabled, useIsWizardDisabled, useLevelValue } from "../hooks";
import type { LevelDropdownOption, VirtualPermission } from "../types";
import DropdownMenu from "./DropdownMenu";

type PermissionLevelSelectProps = {
  options: LevelDropdownOption[];
  permissionGroupKey: PermissionGroup;
  title: string;
};

type PermissionLevelSelectValue = VirtualPermission | Permission;

const PermissionLevelSelect = ({
  permissionGroupKey,
  title,
  options,
}: PermissionLevelSelectProps) => {
  const isWizardDisabled = useIsWizardDisabled();
  const isPageDisabled = useIsPageDisabled();
  const value = useLevelValue(permissionGroupKey);
  const setLevelPermission = useRolePageContext((state) => state.setLevelPermission);

  const handleChange = useCallback(
    (level: PermissionLevelSelectValue) => {
      setLevelPermission({
        permissionGroupKey,
        level,
      });
    },
    [permissionGroupKey, setLevelPermission],
  );

  return (
    <div className="flex items-center justify-between">
      <Text className={isWizardDisabled ? DISABLED_TEXT_CLASS : ""}>{title}</Text>
      <DropdownMenu<PermissionLevelSelectValue>
        disabled={isWizardDisabled || isPageDisabled}
        onChange={handleChange}
        value={value ?? VIRTUAL_PERMISSIONS.noAccess}
      >
        {options}
      </DropdownMenu>
    </div>
  );
};

export default PermissionLevelSelect;
