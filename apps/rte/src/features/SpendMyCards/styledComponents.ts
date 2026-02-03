import styled from "styled-components";

import { Button, FormattedNumber, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import PhysicalCardTemplate from "../../assets/imgs/card_spender_physical.svg";
import VirtualCardTemplate from "../../assets/imgs/card_spender_virtual.svg";
import ActivateCardLogo from "../../assets/imgs/exclamation-circle-blue.svg?react";
import { PaginationCss } from "../../common/styles";
import type { CardType } from "../../common/types";
import SearchBox from "../../components/SearchBox";
import Table from "../../components/Table";
import { CARD_TYPE } from "../../utils/constants";

type CellStyledInterface = {
  isCardCell?: boolean;
};

type StatusInterface = {
  color?: string;
};

type TableInterface = {
  dataSource?: CardType[];
};

type CardFormatInterface = {
  cardFormat?: string;
};

type CurrencyStyledInterface = {
  value: number;
  $isBalance?: boolean;
  $isCardProvisioning?: boolean;
};

export const StyledSpin = styled(Spin)`
  margin-top: 1rem;
`;

export const CellStyled = styled.div<CellStyledInterface>`
  border-right: ${({ isCardCell }) => (isCardCell ? `1px ${Colors.fog_gray} solid` : "")};
  margin-right: ${({ isCardCell }) => (isCardCell ? `3.75rem` : "")};
  color: inherit;
  padding: 0.5rem 0;
`;

export const Status = styled.div<StatusInterface>`
  border: none;
  border-radius: 1.5rem;
  font-size: 0.625rem;
  line-height: 0.625rem;
  font-weight: 600;
  padding: 0.25rem 0.625rem;
  margin: 0;
  height: 1.125rem;
  align-self: center;
  display: inline-block;
  text-transform: uppercase;
  background-color: ${Colors.lunar_gray};
  color: ${({ color }) => color};
`;

export const PreviewContainer = styled.div<CardFormatInterface>`
  width: 10.125rem;
  height: 6.25rem;
  background-image: ${({ cardFormat }) =>
    cardFormat === CARD_TYPE.VIRTUAL
      ? `url(${JSON.stringify(VirtualCardTemplate)})`
      : `url(${JSON.stringify(PhysicalCardTemplate)})`};
`;

export const CurrencyStyled = styled(FormattedNumber)<CurrencyStyledInterface>`
  display: block;
  width: 100%;
  font-weight: ${({ $isBalance }) => ($isBalance ? 700 : "unset")};
  font-size: ${({ $isBalance }) => ($isBalance ? 1.125 : 1)}rem;
  color: ${({ value, $isBalance, $isCardProvisioning }) => {
    if ($isCardProvisioning) {
      return Colors.dark_gray;
    }

    return $isBalance && value <= 1 ? Colors.danger_red : Colors.midnight;
  }};
`;

export const TitleStyled = styled.span`
  display: block;
  width: 100%;
  font-weight: 400;
  font-size: 1rem;
  color: ${Colors.dark_gray};
`;

export const CardNameText = styled.div<CardFormatInterface>`
  padding: 0.35rem 0.67rem;
  color: ${({ cardFormat }) => (cardFormat === CARD_TYPE.VIRTUAL ? Colors.midnight : Colors.white)};
  font-size: 0.75rem;
  line-height: 1.25rem;
  font-weight: 600;
  vertical-align: bottom;
  text-transform: initial;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
`;

export const CardDetailsStyled = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
`;

export const CardNumberStyled = styled.span<{ $isCardProvisioning: boolean }>`
  font-size: 1rem;
  font-weight: 600;
  height: 1.5625rem;
  color: ${({ $isCardProvisioning }) => ($isCardProvisioning ? Colors.dark_gray : "inherit")};
`;

export const ExpiresDateStyled = styled.span`
  font-size: 0.75rem;
  font-weight: 600;
  color: ${Colors.dark_gray};
`;

export const CardCell = styled.div<{ "data-testid": string }>`
  display: flex;
  flex-direction: row;
  min-width: 25rem;
`;

export const TextButtonStyled = styled(Button)`
  height: 1.5rem;
  font-size: 1rem;
  line-height: 1.5rem;
  padding: 0;
  margin-top: auto;
  margin-right: auto;

  &::after {
    display: none;
  }

  &[disabled] {
    color: ${Colors.sky_blue} !important;
    opacity: 0.4 !important;
    background-color: unset !important;
    border: none !important;
  }
`;

export const GoToCardViewStyled = styled.img`
  cursor: pointer;
  width: 0.56rem;
  height: 0.94rem;
`;

export const SearchBoxStyled = styled(SearchBox)`
  width: 100%;
  max-width: 17.875rem;

  .ant-input-lg {
    border-radius: 2.75rem;
    padding: 0.375rem 1rem;
  }
`;

export const TableStyled = styled(Table)<TableInterface>`
  margin-top: ${({ dataSource }) => (dataSource?.length ? "" : "1rem")};
  ${PaginationCss}

  .clickable-cell:not(th) {
    cursor: pointer;
  }
`;

export const TransparentSpin = styled(Spin)`
  background-color: transparent !important;
`;

export const ActivateCardLogoStyled = styled(ActivateCardLogo)`
  height: 1rem;
  width: 1rem;
  position: relative;
  top: -0.1rem;
  margin-right: 0.25rem;
`;

export const CardInfoColumnContainer = styled.div`
  display: flex;
  gap: 1.5rem;
`;

export const ProvisioningPlaceholder = styled.div`
  margin-top: 0.25rem;
  width: 2.75rem;
  height: 1rem;
  background-color: ${Colors.lunar_gray};
  border-radius: 0.125rem;
`;
