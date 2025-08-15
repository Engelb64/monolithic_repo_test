import styled from "styled-components";

import DashboardTile from "../DashboardTile";

const DashboardTileStyled = styled(DashboardTile)`
  .ant-card-body {
    min-height: 426px !important;
    padding: 0 !important;
  }

  canvas {
    padding: 24px 0 16px !important;
  }
`;

export default DashboardTileStyled;
