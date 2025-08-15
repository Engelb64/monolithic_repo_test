import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import PageTitle from "../../components/PageTitle";

export const TransactionStyled = styled.div`
  display: flex;

  .receipt-icon {
    margin-right: 0.93rem;
  }
`;

export const GrayCell = styled.span`
  color: ${Colors.monumental};
  font-size: 0.75rem;
`;

export const FlexCellWrapper = styled.div`
  display: flex;
  flex-direction: column;
`;

export const SearchBarWrapper = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  width: 100%;
  align-items: center;
  padding-bottom: 0.8rem;
`;

export const SearchBarClearButton = styled.button`
  all: unset;
  color: ${Colors.monumental};
  cursor: pointer;
  padding-right: 0.8rem;
`;

export const PageTitleWithBorder = styled(PageTitle)`
  border-top: 1px solid ${Colors.fog_gray};
  padding-top: 1rem;
`;

export const OverviewBox = styled.div`
  border: 1px solid ${Colors.fog_gray};
  display: flex;
  flex-direction: column;
  width: fit-content;
  padding: 0.5rem 1rem;
  border-radius: 0.5rem;
  margin-bottom: 1rem;
`;

export const FlexColumn = styled.div`
  display: flex;
  flex-direction: column;
  padding: 0.5rem 0;
`;

export const FlexRow = styled.div`
  display: flex;
  flex-direction: row;

  div:nth-child(1) {
    margin-right: 1.5rem;
  }
`;
