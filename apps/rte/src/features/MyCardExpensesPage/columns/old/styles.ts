import styled from "styled-components";

import { Tag } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import MyExpenseStatus from "../../../../components/Expenses/MyExpenseStatus";

export const Flag = styled.div<{ background: string; color: string }>`
  font-size: 0.5rem;
  font-weight: 500;
  display: inline-block;
  padding: 0.125rem 0.25rem;
  border-radius: 2px;
  background-color: ${({ background }) => background};
  color: ${({ color }) => color};
  letter-spacing: 0;
  text-transform: uppercase;
`;

export const GrayCell = styled.span`
  color: ${Colors.monumental};
`;

export const SentBackTag = styled(Tag)`
  && {
    border: 1px solid ${Colors.danger_red};
    border-radius: 4px;
    color: ${Colors.danger_red};
    font-size: 0.5rem;
    font-weight: 500;
    line-height: 14px;
    letter-spacing: 0;
    margin-right: 0;
    margin-bottom: 0;
    padding: 0.25rem 0.375rem;
    text-transform: uppercase;
  }
`;

export const MyExpenseStatusStyled = styled(MyExpenseStatus)`
  margin: 0 !important;
`;
