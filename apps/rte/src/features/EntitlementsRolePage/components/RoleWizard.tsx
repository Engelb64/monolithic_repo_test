import { useCallback, useState } from "react";

import { Tabs } from "@core/ui-legacy";

import { useConstraintsPrefetch, useTabsConfig } from "../hooks";
import PermissionsSection from "./PermissionsSection";

const RoleWizard = () => {
  const tabs = useTabsConfig();
  const [tab, setTab] = useState(() => {
    const [firstTab] = tabs;
    if (!firstTab) {
      throw new Error("No tabs found");
    }

    return firstTab;
  });

  useConstraintsPrefetch();

  const handleTabKeyChange = useCallback(
    (newTabKey: string) => {
      const newTab = tabs.find(({ tabKey }) => tabKey === newTabKey);
      if (!newTab) {
        throw new Error(`Tab not found: ${newTabKey}`);
      }

      setTab(newTab);
    },
    [tabs],
  );

  return (
    <div>
      <Tabs
        className="[&_.ant-tabs-bar.ant-tabs-top-bar]:!mb-4 [&_.ant-tabs-bar]:border-0 [&_.ant-tabs-tab]:text-neutrals-400"
        animated
        destroyInactiveTabPane
        defaultActiveKey={tab.tabKey}
        onChange={handleTabKeyChange}
      >
        {tabs.map(({ tabKey, title }) => (
          <Tabs.TabPane key={tabKey} tab={title} />
        ))}
      </Tabs>
      <div className="flex flex-col gap-4">
        {tab.sectionKeys.map((sectionKey) => (
          <PermissionsSection key={sectionKey} tabKey={tab.tabKey} sectionKey={sectionKey} />
        ))}
      </div>
    </div>
  );
};

export default RoleWizard;
