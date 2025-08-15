import type { PermissionGroup } from "@core/access-checker";

import { useIsPermissionGroupVisible, usePermissionGroupConfig } from "../hooks";
import ActionGroupConfigurator from "./ActionGroupConfigurator";
import LevelConfigurator from "./LevelConfigurator";

type PermissionConfiguratorProps = {
  permissionGroupKey: PermissionGroup;
  sectionKey: string;
  tabKey: string;
};

const PermissionGroupConfigurator = ({
  tabKey,
  sectionKey,
  permissionGroupKey,
}: PermissionConfiguratorProps) => {
  const permissionGroupConfig = usePermissionGroupConfig({
    tabKey,
    sectionKey,
    permissionGroupKey,
  });

  const isVisible = useIsPermissionGroupVisible(permissionGroupConfig);
  if (!isVisible) {
    return null;
  }

  return permissionGroupConfig.kind === "level" ? (
    <LevelConfigurator
      permissionGroupKey={permissionGroupKey}
      permissionGroupConfig={permissionGroupConfig}
    />
  ) : (
    <ActionGroupConfigurator
      config={permissionGroupConfig}
      permissionGroupKey={permissionGroupKey}
    />
  );
};

export default PermissionGroupConfigurator;
