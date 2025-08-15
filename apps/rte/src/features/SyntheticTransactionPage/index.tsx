import { useCallback, useState } from "react";
import { useApolloClient } from "react-apollo";
import { useHistory } from "react-router-dom";
import styled from "styled-components";

import { Notifier } from "@core/ui-legacy";

import PageTitle from "../../components/PageTitle";
import { getCardHolderFragment } from "../../services/graphql/resolvers";
import { getMerchant } from "../../services/rest/api";
import { SANDBOX_TOOLS } from "../../utils/routes";
import { Checkout } from "./Checkout";
import { Complete } from "./Complete";
import Details from "./Details";
import type { CardHolder, FormValues, Merchant } from "./types";

const Wrapper = styled.div`
  display: flex;
  justify-content: center;
`;

const Content = styled.div`
  padding-top: 1.5rem;
  display: flex;
  flex-direction: column;
  row-gap: 2rem;
  min-width: 58rem;

  > div:first-of-type {
    margin-bottom: 0;
  }
`;

const SyntheticTransactionPage = () => {
  const [loading, setLoading] = useState(false);
  const history = useHistory();
  const [step, setStep] = useState(0);
  const client = useApolloClient();
  const [cardHolder, setCardHolder] = useState<CardHolder>();
  const [merchant, setMerchant] = useState<Merchant>();
  const [amount, setAmount] = useState(0);
  const goBackToSandboxTools = useCallback(() => history.replace(SANDBOX_TOOLS), [history]);

  const handleGoBack = useCallback(() => {
    if (step === 1) {
      return setStep(0);
    }
    return goBackToSandboxTools();
  }, [step, goBackToSandboxTools]);

  const handleDetailsSubmit = async (values: FormValues) => {
    try {
      setLoading(true);
      const cacheUser = getCardHolderFragment(values.cardHolder, client);
      const merch = await getMerchant(String(values.merchant));
      setCardHolder(cacheUser);
      setMerchant(merch);
      setAmount(values.amount);
      setStep(1);
    } catch (e) {
      console.error(e);
      Notifier.notification({
        type: "error",
        message: "Something Went Wrong",
        description: "Something went wrong, please try again later.",
      });
    } finally {
      setLoading(false);
    }
  };

  const title = ["Create a synthetic card transaction", "Checkout", "Order Complete"][step];

  const goBackTile = step === 1 ? "Back to Create Transaction" : "Sandbox Tools";

  return (
    <Wrapper>
      <Content>
        <PageTitle goBack={handleGoBack} goBackTitle={goBackTile}>
          {title}
        </PageTitle>
        {step ? null : (
          <Details
            onSubmit={handleDetailsSubmit}
            cardHolder={cardHolder?.ID}
            merchant={merchant}
            loading={loading}
            amount={amount}
          />
        )}
        {cardHolder && merchant && step === 1 && (
          <Checkout
            goBack={goBackToSandboxTools}
            nextStep={() => setStep(2)}
            amount={amount}
            cardHolder={cardHolder}
            merchant={merchant}
          />
        )}
        {merchant && step === 2 && <Complete merchant={merchant} amount={amount} />}
      </Content>
    </Wrapper>
  );
};

export default SyntheticTransactionPage;
