import styled from "styled-components";

import { Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const TableStyled = styled(Table)`
  td,
  th {
    padding-right: 0 !important;
    padding-left: 0 !important;
  }

  tr {
    td {
      cursor: ${({ $clickable }) => ($clickable ? "pointer;" : "default;")};

      label {
        cursor: ${({ $clickable }) => ($clickable ? "pointer;" : "default;")};
      }
    }
  }

  .ant-table-tbody > tr > td > div > div > span {
    cursor: default;
  }

  .ant-table-row {
    height: 4.75em;
    background-color: ${Colors.white};
  }

  .grayed-out-card-request {
    color: ${Colors.monumental} !important;
    background-color: #fafcff !important;

    .ant-avatar {
      color: ${Colors.cool_gray} !important;
      border-color: ${Colors.cool_gray} !important;
    }
  }

  th.p-right-24 {
    padding-right: 1.5rem !important;
  }

  td.p-right-24 {
    padding-right: 1.5rem !important;
  }

  th.p-right-8 {
    padding-right: 0.5rem !important;
  }

  td.p-right-8 {
    padding-right: 0.5rem !important;
  }

  th.p-left-8 {
    padding-left: 0.5rem !important;
  }

  td.p-left-8 {
    padding-left: 0.5rem !important;
  }

  th.fs-10 > .ant-table-header-column > div > .ant-table-column-title {
    font-size: 0.625rem !important;
  }

  td.purpose-column {
    background-color: inherit;
  }
`;
