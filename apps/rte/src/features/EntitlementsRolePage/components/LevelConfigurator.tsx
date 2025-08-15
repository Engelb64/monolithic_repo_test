import type { PermissionGroup } from "@core/access-checker";
import { Text } from "@core/ui";

import { DISABLED_TEXT_CLASS } from "../constants";
import {
  useAreLevelActionsVisible,
  useIsLevelConstraintVisible,
  useIsWizardDisabled,
  useLevelDescription,
} from "../hooks";
import type { LevelConfig } from "../types";
import ActionCheckbox from "./ActionCheckbox";
import ConstraintConfigurator from "./ConstraintConfigurator";
import PermissionLevelSelect from "./PermissionLevelSelect";

type LevelConfiguratorProps = {
  permissionGroupConfig: LevelConfig;
  permissionGroupKey: PermissionGroup;
};

const LevelConfigurator = ({
  permissionGroupKey,
  permissionGroupConfig: config,
}: LevelConfiguratorProps) => {
  const isWizardDisabled = useIsWizardDisabled();
  const description = useLevelDescription(permissionGroupKey, config.description);
  const isConstraintVisible = useIsLevelConstraintVisible(permissionGroupKey, config.constraint);
  const areActionsVisible = useAreLevelActionsVisible(permissionGroupKey, config.actions);
  const showSubSection = isConstraintVisible || areActionsVisible;

  return (
    <>
      <div>
        <PermissionLevelSelect
          permissionGroupKey={permissionGroupKey}
          options={config.levelDropdown.options}
          title={config.title}
        />
        {description && (
          <Text variant="medium" className={isWizardDisabled ? DISABLED_TEXT_CLASS : ""}>
            {description}
          </Text>
        )}
      </div>
      {showSubSection && (
        <div className="flex flex-col gap-4 rounded bg-[#F1F1F5] p-4">
          {isConstraintVisible && config.constraint && (
            <ConstraintConfigurator
              permissionGroupKey={permissionGroupKey}
              config={config.constraint}
            />
          )}
          {areActionsVisible &&
            config.actions?.map((actionConfig) => (
              <ActionCheckbox
                key={actionConfig.key}
                permissionGroupKey={permissionGroupKey}
                permissionKey={actionConfig.key}
                title={actionConfig.title}
              />
            ))}
        </div>
      )}
    </>
  );
};

export default LevelConfigurator;
