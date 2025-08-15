import styled from "styled-components";

import { PaginationCss } from "../../../../common/styles";
import type { CardType } from "../../../../common/types";
import Table from "../../../../components/Table";

type TableInterface = {
  dataSource?: CardType[];
};

export const TableStyled = styled(Table)<TableInterface>`
  margin-top: ${({ dataSource }) => (dataSource?.length ? "" : "1rem")};
  ${PaginationCss}

  .clickable-cell:not(th) {
    cursor: pointer;
  }

  tbody > tr > td {
    padding: 0 !important;
  }

  tbody > tr > td > div > button {
    cursor: pointer;
  }

  thead > tr > th {
    padding-left: 0 !important;
    padding-right: 0 !important;
  }

  td.cell-align-items-right {
    text-align: right !important;
  }

  .ant-spin-container {
    overflow: visible !important;
  }
`;
