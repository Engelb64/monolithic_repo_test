import styled, { css } from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import { PaginationCss } from "../../common/styles";
import Table from "../../components/Table";

export const DefaultApproverLabel = styled.span<{ hasApprover: boolean }>`
  color: ${({ hasApprover }) => (hasApprover ? "unset" : Colors.monumental)};
`;

export const TableStyled = styled(Table)<{
  hasVirtualMultiCardsFlag: boolean;
}>`
  ${({ hasVirtualMultiCardsFlag }) =>
    hasVirtualMultiCardsFlag &&
    css`
      .ant-table-thead > tr > th,
      .ant-table-tbody > tr > td {
        border-bottom: 1px solid #e5e5e5 !important;
      }

      .ant-table-column-title {
        color: ${Colors.dark_gray} !important;
      }

      ${PaginationCss}
    `}

  .clickable-cell:not(th) {
    cursor: pointer;
  }
`;
