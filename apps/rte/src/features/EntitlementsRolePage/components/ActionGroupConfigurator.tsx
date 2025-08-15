import type { PermissionGroup } from "@core/access-checker";
import { Text } from "@core/ui";

import { DISABLED_TEXT_CLASS } from "../constants";
import { useIsWizardDisabled } from "../hooks";
import type { ActionGroupConfig } from "../types";
import ActionCheckbox from "./ActionCheckbox";

type ActionGroupConfiguratorProps = {
  config: ActionGroupConfig;
  permissionGroupKey: PermissionGroup;
};

const ActionGroupConfigurator = ({ permissionGroupKey, config }: ActionGroupConfiguratorProps) => {
  const isWizardDisabled = useIsWizardDisabled();

  return (
    <div className="flex flex-col gap-4">
      <Text className={isWizardDisabled ? DISABLED_TEXT_CLASS : ""}>{config.title}</Text>
      {config.actions?.map((actionConfig) => (
        <ActionCheckbox
          key={actionConfig.key}
          permissionGroupKey={permissionGroupKey}
          permissionKey={actionConfig.key}
          title={actionConfig.title}
        />
      ))}
    </div>
  );
};

export default ActionGroupConfigurator;
