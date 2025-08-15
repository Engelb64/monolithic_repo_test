import styled from "styled-components";

import { Card } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const DashboardTile = styled(Card)`
  border-color: ${({ bordered }) => (bordered ? `${Colors.lunar_gray} !important` : "none")};
  box-shadow: ${({ bordered }) => (bordered ? `0 0 8px 0 rgb(0 0 0 / 8%) !important` : "none")};

  .ant-card-head {
    padding-bottom: 24px;
    border-bottom: 1px solid ${Colors.lunar_gray} !important;
  }

  .ant-empty {
    position: absolute !important;
    top: 50% !important;
    left: 50% !important;
    transform: translate(-50%, -50%) !important;
  }

  .ant-card-extra {
    .ant-calendar-picker-input {
      background-color: ${Colors.white} !important;
      border-color: ${Colors.lunar_gray} !important;
    }
  }
`;

export default DashboardTile;
