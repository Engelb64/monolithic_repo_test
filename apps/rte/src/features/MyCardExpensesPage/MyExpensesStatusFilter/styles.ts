import styled from "styled-components";

import { Tabs } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const TabsStyled = styled(Tabs)`
  .ant-tabs-bar {
    border: none;
  }

  .ant-tabs-nav {
    color: ${Colors.placeholder_gray};
  }
`;

export const Container = styled.div`
  position: absolute;
`;
