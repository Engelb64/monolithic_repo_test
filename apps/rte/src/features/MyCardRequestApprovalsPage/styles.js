import styled from "styled-components";

import { Tabs } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const { TabPane } = Tabs;

export const TabsStyled = styled(Tabs)`
  .ant-tabs-bar {
    border: none;
  }

  .ant-tabs-tab-active {
    color: ${({ virtualMultiCardsEnabled }) =>
      virtualMultiCardsEnabled ? Colors.sky_blue : Colors.midnight} !important;
  }

  .ant-tabs-ink-bar {
    background-color: ${({ virtualMultiCardsEnabled }) =>
      virtualMultiCardsEnabled ? Colors.sky_blue : Colors.midnight};
  }

  .ant-tabs-nav {
    color: ${Colors.placeholder_gray};
  }
`;

export const TabPaneStyled = TabPane;
