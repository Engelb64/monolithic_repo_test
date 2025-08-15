import styled from "styled-components";
import media from "styled-media-query";

import { Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const DashboardTable = styled(Table)`
  .ant-table-thead > tr > th {
    border-bottom: 1px solid ${Colors.lunar_gray} !important;
    background-color: transparent !important;

    .ant-table-column-sorter .ant-table-column-sorter-inner-full {
      margin-top: -0.55em;
    }

    /* Remove hover states on table header rows */
    .ant-table-header-column .ant-table-column-sorters {
      &::before {
        position: relative !important;
      }
    }

    /* Remove pointer cursor from empty space below tile title */
    + .ant-table-column-has-sorters {
      cursor: default !important;
    }

    .ant-table-header-column {
      cursor: pointer;
    }
  }

  .ant-table-header {
    background: transparent;
    overflow-y: hidden !important;

    ${media.lessThan("medium")`
      padding: 0.5rem;
    `};
  }

  .ant-table-body {
    overflow-y: auto !important;

    ${media.lessThan("medium")`
      padding: 0.5rem;
    `};
  }

  .ant-table-tbody > tr > td.ant-table-column-sort {
    background: transparent !important;
  }

  .ant-table-row-level-0:hover td {
    background-color: transparent !important;
  }

  .ant-table-footer {
    font-weight: 500;
    text-align: right;
    padding: 8px 12px;

    &::before {
      background: ${Colors.white};
    }
  }
`;

export default DashboardTable;
