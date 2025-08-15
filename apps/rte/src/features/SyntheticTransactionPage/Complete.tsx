import { useCallback } from "react";
import { useHistory } from "react-router-dom";
import styled from "styled-components";

import { Button, Heading } from "@core/ui-legacy";

import TransactionSuccess from "../../assets/imgs/transaction-success-icon.svg?react";
import { EXPENSE_HUB, SANDBOX_TOOLS } from "../../utils/routes";
import { OrderSummary } from "./OrderSummary";
import type { Merchant } from "./types";

const Text = styled.p`
  font-size: 1rem;
  line-height: 1.5rem;
  margin-bottom: 0;
`;

const Buttons = styled.div`
  display: flex;
  column-gap: 0.5rem;
  justify-content: center;
`;

const Header = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
`;

const StyledHeading = styled(Heading)`
  line-height: 1.5rem;
  padding-top: 13px;
`;

type CompleteProps = {
  amount: number;
  merchant: Merchant;
};
export const Complete = ({ merchant, amount }: CompleteProps) => {
  const history = useHistory();

  const goToSandboxTools = useCallback(() => {
    history.push(SANDBOX_TOOLS);
  }, [history]);

  const goToExpenseHub = useCallback(() => {
    history.push(EXPENSE_HUB);
  }, [history]);

  return (
    <div>
      <OrderSummary isLarge merchant={merchant} amount={amount}>
        <Header>
          <TransactionSuccess />
          <StyledHeading as="h3">Thank you for your purchase!</StyledHeading>
          <Text>Your order was placed successfully</Text>
        </Header>
      </OrderSummary>
      <Buttons>
        <Button size="large" type="primary" onClick={goToExpenseHub}>
          Go to Expense Hub
        </Button>
        <Button size="large" type="quaternary" onClick={goToSandboxTools}>
          Back to Sandbox Tools
        </Button>
      </Buttons>
    </div>
  );
};
