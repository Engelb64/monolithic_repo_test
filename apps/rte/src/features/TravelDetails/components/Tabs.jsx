import { memo } from "react";
import PropTypes from "prop-types";

import { arePropsEqual } from "../../../utils/arePropsEqual";
import { TabsWrapper } from "./styledComponents";

const Tabs = ({ tabs, selectedTab, onChange }) => (
  <TabsWrapper>
    {tabs.map((tab) => (
      <TabsWrapper.tab
        isSelected={selectedTab === tab.name}
        key={tab.ID}
        onClick={() => onChange(tab.name)}
      >
        {tab.name}
      </TabsWrapper.tab>
    ))}
  </TabsWrapper>
);

Tabs.propTypes = {
  selectedTab: PropTypes.string,
  tabs: PropTypes.array.isRequired,
  onChange: PropTypes.func.isRequired,
};

export default memo(Tabs, arePropsEqual);
