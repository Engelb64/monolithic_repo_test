import { useCallback, useContext, useState } from "react";
import styled from "styled-components";

import { Button, Card, Heading } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import CreditCardIcon from "../../assets/imgs/credit-card-icon.svg?react";
import ExclamationCircleIcon from "../../assets/imgs/exclamation-circle.svg?react";
import AuthUserContext from "../../common/contexts/AuthUserContext";
import { postSyntheticTransaction } from "../../services/rest/api";
import { OrderSummary } from "./OrderSummary";
import type { CardHolder, Merchant } from "./types";

const DetailsCard = styled(Card)`
  height: 100%;

  > div.ant-card-body {
    height: 100%;
    display: flex;
    flex-direction: column;
    row-gap: 1rem;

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

const StyledSubHeading = styled(Heading)`
  line-height: 1.5rem;
  font-size: 1rem;
`;

const CheckoutWrapper = styled.div`
  display: grid;
  grid-template-columns: 2fr 1fr;
  column-gap: 1.5rem;
`;

const ErrorBox = styled.div`
  margin-bottom: -0.5rem;
  display: flex;
  flex-direction: column;

  > div {
    display: flex;
    column-gap: 0.625rem;
    align-items: center;
  }

  padding: 1rem 1.5rem;
  border-radius: 0.5rem;
  border: 1px solid ${Colors.danger_red};
  background: ${Colors.danger_red}19;
`;

const CardWrapper = styled.div`
  border: 1.5px solid ${Colors.link_blue};
  border-radius: 0.25rem;
  background: ${Colors.sky};
  display: flex;
  justify-content: space-between;
  flex-direction: column;
  padding: 1rem 0.75rem;
  width: 332px;
  height: 104px;
`;

const ButtonsWrapper = styled.div`
  row-gap: 0.5rem;
  padding-bottom: 1rem;
  display: flex;
  flex-direction: column;
`;
const CardDetails = styled.p`
  margin: 0;
  font-size: 1rem;
  line-height: 1.5rem;
`;

const ErrorText = styled.p`
  margin: 0;
`;

const SubText = styled.p`
  line-height: 1.25rem;
  margin: 0;
  font-size: 0.75rem;
`;

const OrderSummaryWrapper = styled.div`
  padding-bottom: 1rem;
  height: 100%;
  display: grid;
  grid-template-rows: 1fr auto;
  row-gap: 1rem;

  .ant-spin-container {
    height: 100%;
  }
`;
type CheckoutProps = {
  amount: number;
  cardHolder: CardHolder;
  goBack: () => void;
  merchant: Merchant;
  nextStep: () => void;
};
export const Checkout = ({ cardHolder, amount, merchant, nextStep, goBack }: CheckoutProps) => {
  const [hasError, setHasError] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const card = cardHolder.cardItems.find(({ statusCode }) => statusCode === "Open");
  const authUser = useContext<{ organization: { ID: string } }>(AuthUserContext);
  const { ID, name } = merchant;
  const handleComplete = useCallback(async () => {
    if (!card) return;
    setIsLoading(true);
    try {
      await postSyntheticTransaction({
        merchantID: ID,
        merchantName: name,
        orgID: authUser.organization.ID,
        cardToken: card.cardReferenceID,
        postedAmount: amount,
        transactionType: "POST",
      });
      nextStep();
    } catch (e) {
      console.log(e);
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  }, [nextStep, authUser, card, amount, ID, name]);

  return (
    <>
      {hasError && (
        <ErrorBox>
          <div>
            <ExclamationCircleIcon />
            <StyledHeading as="h3">Payment failed</StyledHeading>
          </div>
          <ErrorText>
            There was an error processing your payment. Transaction was declined.
          </ErrorText>
        </ErrorBox>
      )}
      <CheckoutWrapper>
        <DetailsCard>
          <StyledHeading as="h3">Payment</StyledHeading>
          <Heading as="h5">Payment type</Heading>
          <CardWrapper>
            <CreditCardIcon width="24" height="18" />
            <StyledSubHeading as="h5">Credit Card</StyledSubHeading>
            <SubText>Card ending in ...{card?.last4}</SubText>
          </CardWrapper>
          <StyledSubHeading as="h5">Payment details</StyledSubHeading>
          <div>
            <StyledSubHeading as="h5">Name on card</StyledSubHeading>
            <CardDetails>{cardHolder.fullName}</CardDetails>
          </div>
          <div>
            <StyledSubHeading as="h5">Address</StyledSubHeading>
            <CardDetails>{cardHolder.billingAddress.address}</CardDetails>
            {cardHolder.billingAddress.address2 && (
              <CardDetails>{cardHolder.billingAddress.address2}</CardDetails>
            )}
            <CardDetails>
              {cardHolder.billingAddress.city},&nbsp;
              {cardHolder.billingAddress.state}&nbsp;
              {cardHolder.billingAddress.postalCode}
            </CardDetails>
          </div>
        </DetailsCard>
        <OrderSummaryWrapper>
          <OrderSummary merchant={merchant} amount={amount} />
          <ButtonsWrapper>
            <Button size="large" type="primary" onClick={handleComplete} loading={isLoading}>
              Complete purchase
            </Button>
            <Button size="large" type="quaternary" onClick={goBack}>
              Cancel purchase
            </Button>
          </ButtonsWrapper>
        </OrderSummaryWrapper>
      </CheckoutWrapper>
    </>
  );
};
