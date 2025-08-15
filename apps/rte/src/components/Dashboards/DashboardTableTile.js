import styled from "styled-components";
import media from "styled-media-query";

import DashboardTile from "./DashboardTile";

const DashboardTableTile = styled(DashboardTile)`
  min-height: 28.125rem;

  .ant-card-head {
    padding-bottom: 0 !important;
    border-bottom: 0 !important;

    .ant-card-head-wrapper {
      display: "flex" !important;
    }

    .ant-card-extra {
      max-width: 16rem !important;
      padding-top: 0.5rem !important;
      z-index: 1;
    }

    .ant-card-head-title {
      font-weight: "500" !important;

      ${media.lessThan("medium")`
        margin-bottom: '-2rem';
      `};
    }
  }

  .ant-card-body {
    height: 20rem;
    margin-top: 0;
    padding-top: 0 !important;
  }
`;

export default DashboardTableTile;
