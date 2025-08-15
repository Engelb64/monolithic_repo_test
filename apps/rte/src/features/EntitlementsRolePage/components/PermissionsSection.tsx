import { Text } from "@core/ui";

import { useSectionConfig } from "../hooks";
import PermissionGroupConfigurator from "./PermissionGroupConfigurator";

type PermissionsSectionProps = {
  sectionKey: string;
  tabKey: string;
};

const PermissionsSection = ({ tabKey, sectionKey }: PermissionsSectionProps) => {
  const sectionConfig = useSectionConfig({ tabKey, sectionKey });

  return (
    <div className="rounded-lg border border-solid border-neutrals-200 bg-[#F8F8FA] px-6 py-4">
      {sectionConfig.title && (
        <Text variant="small" weight="bold" className="mb-4 leading-[0.625rem] text-[#849099]">
          {sectionConfig.title}
        </Text>
      )}
      <div className="flex flex-col gap-4">
        {sectionConfig.description}
        {sectionConfig.permissionGroups.map((groupKey) => (
          <PermissionGroupConfigurator
            key={groupKey}
            tabKey={tabKey}
            sectionKey={sectionKey}
            permissionGroupKey={groupKey}
          />
        ))}
      </div>
    </div>
  );
};

export default PermissionsSection;
