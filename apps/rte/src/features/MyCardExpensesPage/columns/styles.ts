import styled from "styled-components";

import { Ellipsis } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const GrayCell = styled.span`
  color: ${Colors.monumental};
`;

export const EllipsisStyled = styled(Ellipsis)<{ isDim: boolean }>`
  color: ${({ isDim }) => (isDim ? Colors.monumental : "inherit")};
`;

export const FlagsContainer = styled.div`
  display: flex;
  gap: 0.25rem;
`;

export const Flag = styled.div<{ background: string; color: string }>`
  font-size: 0.625rem;
  font-weight: 600;
  display: inline-block;
  padding: 0.125rem 0.625rem;
  border-radius: 6.25rem;
  background-color: ${({ background }) => background};
  color: ${({ color }) => color};
  letter-spacing: 0;
  text-transform: uppercase;
`;

export const ExpenseStatusTag = styled.div<{ color: string }>`
  font-size: 0.625rem;
  line-height: 0.625rem;
  font-weight: 600;
  display: inline-block;
  padding: 0.3125rem 0.5rem;
  border-radius: 1.5rem;
  background-color: ${Colors.lunar_gray};
  color: ${({ color }) => color};
  letter-spacing: 0;
  text-transform: uppercase;
`;

export const AmountColumnContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.25rem;
`;

export const TransactionColumnContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 1rem;
`;

export const TransactionDetailsContainer = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: space-between;
`;

export const TransactionTitle = styled.div<{ isDim: boolean }>`
  color: ${({ isDim }) => (isDim ? Colors.monumental : "inherit")};
  line-height: 1.5rem;
  font-weight: 600;
`;

export const TransactionDate = styled.div<{ isDim: boolean }>`
  color: ${({ isDim }) => (isDim ? Colors.placeholder_gray : Colors.dark_gray)};
  font-size: 0.75rem;
  font-weight: 600;
`;

export const CardInfoContainer = styled.div`
  display: flex;
  flex-direction: column;
`;

export const CardName = styled.div<{ isDim: boolean }>`
  color: ${({ isDim }) => (isDim ? Colors.monumental : "inherit")};
  text-transform: capitalize;
`;

export const CardNameSubtitle = styled.div<{ isDim: boolean }>`
  color: ${({ isDim }) => (isDim ? Colors.placeholder_gray : Colors.dark_gray)};
  font-size: 0.75rem;
  font-weight: 600;
`;
