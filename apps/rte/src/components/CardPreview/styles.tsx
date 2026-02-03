import styled from "styled-components";

import { FormattedNumber, Spin, Tag } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import CardTemplate from "../../assets/imgs/card-request-card-template.svg";
import CardTemplateVirtual from "../../assets/imgs/card-request-virtual-card-template.svg";

export const PreviewContainer = styled.div<{ isVirtual: boolean }>`
  width: 18.188rem;
  height: 11.25rem;
  min-width: 18.188rem;
  background: ${({ isVirtual }) =>
    isVirtual
      ? `url(${JSON.stringify(CardTemplateVirtual)})`
      : `url(${JSON.stringify(CardTemplate)})`};
`;

export const Content = styled.div<{ isVirtual: boolean }>`
  height: 100%;
  padding: 0.75rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  color: ${({ isVirtual }) => (isVirtual ? Colors.midnight : Colors.white)};
`;

export const Header = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
`;

export const CardName = styled.div`
  font-size: 1rem;
  line-height: 1.25rem;
  font-weight: 600;
  text-transform: initial;
  max-width: 162px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
`;

export const CardType = styled.div<{ isVirtual: boolean }>`
  color: ${({ isVirtual }) => (isVirtual ? Colors.dark_gray : "unset")};
  text-transform: capitalize;
  flex-basis: 100%;
  font-size: 0.75em;
  line-height: 1rem;
  justify-content: space-between;
  width: 100%;
`;

export const Status = styled(Tag)`
  border: none;
  border-radius: 24px;
  font-size: 0.65em;
  line-height: 10px;
  font-weight: 600;
  padding: 4px 8px;
  margin: 0;
  height: 18px;
  align-self: center;

  &:hover {
    opacity: 1;
  }
`;

export const AmountContainer = styled.div`
  text-align: end;
  line-height: 1;
`;

export const Amount = styled(FormattedNumber)`
  font-size: 1.75em;
`;

export const AmountDescription = styled.div<{ isVirtual: boolean }>`
  font-size: 0.75em;
  margin-top: 0.5em;
  color: ${({ isVirtual }) => (isVirtual ? Colors.dark_gray : "unset")};
`;

export const CardDetails = styled.div`
  font-size: 1.375rem;
  display: flex;
  gap: 0 4rem;
`;

export const CardDetailsItem = styled.div`
  display: flex;
  flex-direction: column;
`;

export const CardDetailsLabel = styled.div<{ isVirtual: boolean }>`
  font-size: 0.75rem;
  line-height: 1.25rem;
  opacity: 0.9;
  color: ${({ isVirtual }) => (isVirtual ? Colors.dark_gray : Colors.cool_gray)};
`;

export const CardNumberWrapper = styled.div`
  font-size: 1.375rem;
  display: flex;
  align-items: center;
`;

export const GroupCardNumberContainer = styled.div`
  display: flex;
  justify-content: space-between;
  width: 100%;
`;

export const SpinStyled = styled(Spin)`
  background-color: transparent !important;
`;
