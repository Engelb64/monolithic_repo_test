import { useCallback, useState } from "react";
import styled from "styled-components";

import { Button, Notifier } from "@core/ui-legacy";

import PageTitle from "../../components/PageTitle";
import { clearExpenseData } from "../../services/rest/api";
import { SANDBOX_TOOLS_CARDS, SANDBOX_TOOLS_TRANSACTION } from "../../utils/routes";
import { ConfirmClear } from "./ConfirmClearModal";
import ToolCard from "./ToolCard";

const TOOLS = [
  {
    title: "Transaction",
    description: "Create a synthetic transaction by simulating an e-commerce purchase",
    icon: "dollar",
    path: SANDBOX_TOOLS_TRANSACTION,
  },
  {
    title: "Cards",
    description: "Manage Cards",
    icon: "credit-card",
    path: SANDBOX_TOOLS_CARDS,
  },
  {
    title: "Users",
    description: "Create users in Center's demo environment",
    icon: "user",
    disabled: true,
    path: "users",
  },
  {
    title: "Expenses",
    description: "Generate sample expenses for testing purposes in Center's demo environment",
    icon: "file",
    path: "expenses",
    disabled: true,
  },
];

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;

  & > div {
    width: 100%;
    max-width: 1600px;
  }
`;

const ToolCards = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1rem;
`;

const HeadingWrapper = styled.div`
  display: flex;
  justify-content: space-between;
`;

const SandboxToolsPage = () => {
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const handleClear = useCallback(() => {
    setShowConfirm(true);
  }, []);

  const handleClose = useCallback(() => {
    setShowConfirm(false);
  }, []);

  const handleComplete = useCallback(async () => {
    setIsLoading(true);
    try {
      await clearExpenseData();
      Notifier.notification({
        type: "success",
        message: "Expense data cleared",
        description:
          "All expense and transaction data have been cleared and restored to system defaults.",
      });
    } catch (e) {
      console.error(e);

      Notifier.notification({
        type: "error",
        message: "Failed to clear data",
        description: "Failed to clear expense and transaction data. Please try again.",
      });
    } finally {
      setIsLoading(false);
      handleClose();
    }
  }, [handleClose]);

  return (
    <Wrapper>
      <ConfirmClear
        isLoading={isLoading}
        isVisible={showConfirm}
        onComplete={handleComplete}
        onClose={handleClose}
      />
      <HeadingWrapper>
        <PageTitle>Sandbox Tools</PageTitle>
        <Button type="quaternary" onClick={handleClear}>
          Reset expense data
        </Button>
      </HeadingWrapper>
      <ToolCards>
        {TOOLS.map((card) => (
          <ToolCard
            key={card.path}
            path={card.path}
            title={card.title}
            description={card.description}
            disabled={card.disabled}
            icon={card.icon}
          />
        ))}
      </ToolCards>
    </Wrapper>
  );
};

export default SandboxToolsPage;
