import type { ReactNode } from "react";
import moment from "moment-timezone";
import styled from "styled-components";

import { Card, Heading } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import MerchantIcon from "../../assets/imgs/store-icon.svg?react";
import type { Merchant } from "./types";

const DetailsCard = styled(Card)<{ isLarge?: boolean }>`
  height: 100%;

  > div.ant-card-body {
    height: 100%;
    padding: ${(props) => (props.isLarge ? "19px 40px 28px 40px" : "1rem")};
    display: flex;
    flex-direction: column;
    row-gap: 0.625rem;

    ::after {
      content: none;
    }

    ::before {
      content: none;
    }
  }

  background-color: ${Colors.bg_gray};
  border-radius: 0.5rem;
  border-color: ${Colors.lunar_gray};
  margin-bottom: 1rem;
`;

const StyledHeading = styled(Heading)`
  line-height: 1.5rem;
`;

const Text = styled.p`
  color: ${Colors.monumental};
  font-size: 1rem;
  line-height: 1;
  margin-bottom: 0;
  font-weight: 350;
`;

const SubText = styled.p`
  margin: 0;
  font-size: 0.75rem;
`;

const SummaryTopRow = styled.div`
  box-shadow: inset 0 -1px 0 ${Colors.fog_gray};
  padding: 0.5rem 0;
  display: grid;
  grid-template-columns: auto 1fr auto;
  column-gap: 0.5rem;
`;

const LineItems = styled.div`
  row-gap: 0.625rem;
  display: flex;
  flex-direction: column;
  height: 100%;

  > div:first-of-type {
    padding: 0.5rem 0;
  }
`;

const LineItem = styled.div<{ isLabel?: boolean }>`
  > p {
    :not(:first-child) {
      text-align: right;
    }

    font-size: ${(props) => (props.isLabel ? "0.75rem" : "1rem")};
    text-overflow: ellipsis;
    white-space: nowrap;
    overflow: hidden;
    line-height: ${(props) => (props.isLabel ? "1rem" : "1.5rem")};
    color: ${Colors.midnight};
  }

  :last-of-type {
    height: 100%;

    > p {
      align-self: flex-end;
    }
  }

  display: grid;
  column-gap: 1rem;
  grid-template-columns: 3fr 1fr 1fr;
`;

type OrderSummaryProps = {
  amount: number;
  merchant: Merchant;
  children?: ReactNode;
  isLarge?: boolean;
};
export const OrderSummary = ({ children, amount, merchant, isLarge }: OrderSummaryProps) => {
  const currencyFormatter = new Intl.NumberFormat(undefined, {
    currency: "USD",
    style: "currency",
  }).format;

  return (
    <DetailsCard isLarge={isLarge}>
      {children}
      <StyledHeading as="h3">Order Summary</StyledHeading>
      <SummaryTopRow>
        <MerchantIcon />
        <div>
          <Heading as="h5">{merchant.name}</Heading>
          <SubText>{moment().format("LL")}</SubText>
        </div>
        <Heading as="h3">{currencyFormatter(amount)}</Heading>
      </SummaryTopRow>
      <LineItems>
        <LineItem isLabel>
          <Text>DESCRIPTION</Text>
          <Text>QUANTITY</Text>
          <Text>AMOUNT</Text>
        </LineItem>
        <LineItem>
          <Text>Items bought at {merchant.name}</Text>
          <Text>1</Text>
          <Text>{currencyFormatter(amount)}</Text>
        </LineItem>
        <LineItem>
          <Text>Tax</Text>
          <div />
          <Text>{currencyFormatter(0)}</Text>
        </LineItem>
        <LineItem>
          <div />
          <Text>Total</Text>
          <Text>{currencyFormatter(amount)}</Text>
        </LineItem>
      </LineItems>
    </DetailsCard>
  );
};
