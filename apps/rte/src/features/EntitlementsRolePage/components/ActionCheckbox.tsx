import { useCallback } from "react";
import type { CheckboxChangeEvent } from "antd/lib/checkbox/Checkbox";

import type { Permission, PermissionGroup } from "@core/access-checker";
import { Checkbox } from "@core/ui-legacy";

import { useRolePageContext } from "../context";
import { useActionCheckboxState, useIsPageDisabled, useIsWizardDisabled } from "../hooks";

type PermissionActionCheckboxProps = {
  permissionGroupKey: PermissionGroup;
  permissionKey: Permission;
  title: string;
};

const ActionCheckbox = ({
  permissionGroupKey,
  permissionKey,
  title,
}: PermissionActionCheckboxProps) => {
  const isWizardDisabled = useIsWizardDisabled();
  const isPageDisabled = useIsPageDisabled();
  const setActionPermission = useRolePageContext((state) => state.setActionPermission);
  const { isChecked, isDisabled } = useActionCheckboxState(permissionGroupKey, permissionKey);

  const handleChange = useCallback(
    (e: CheckboxChangeEvent) => {
      const change = e.target.checked ? "added" : "removed";

      setActionPermission({
        permissionGroupKey,
        permissionKey,
        change,
      });
    },
    [permissionGroupKey, permissionKey, setActionPermission],
  );

  return (
    <Checkbox
      className="!m-0 [&_.ant-checkbox-disabled+span]:!text-[#6C7580] [&_.ant-checkbox-inner]:border-[#E6E6E6]"
      checked={isChecked}
      disabled={isDisabled || isWizardDisabled || isPageDisabled}
      onChange={handleChange}
    >
      {title}
    </Checkbox>
  );
};

export default ActionCheckbox;
