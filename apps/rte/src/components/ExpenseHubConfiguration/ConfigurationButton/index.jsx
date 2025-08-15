import { memo } from "react";
import styled from "styled-components";

import ConfigurationIcon from "../../../assets/imgs/configuration-icon.svg?react";
import { useExpenseHubConfiguration } from "../ConfigurationContext";

export const ConfigurationIconButton = styled(ConfigurationIcon)`
  cursor: pointer;
`;

export const CONFIG_BUTTON_CONTAINER_ID = "expense-hub-configuration-button";

const ConfigurationButton = () => {
  const { showPanel } = useExpenseHubConfiguration();

  return (
    <ConfigurationIconButton
      role="button"
      aria-label={CONFIG_BUTTON_CONTAINER_ID}
      {...{ onClick: showPanel }}
    />
  );
};

export default memo(ConfigurationButton);
