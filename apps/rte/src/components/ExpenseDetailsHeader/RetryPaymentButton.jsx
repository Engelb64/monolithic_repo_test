import { useEffect, useState } from "react";
import { DateTime } from "luxon";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";

import { Button, Popover } from "@core/ui-legacy";

import { GET_TRANSFER_BY_EXPENSE } from "../../services/graphql/queries";

const StyledButton = styled(Button)`
  margin-left: 0.5rem;
`;

const basePopOverlayStyles = {
  overflowWrap: "break-word",
  wordWrap: "break-word",
  width: "21.875rem",
  fontSize: ".75rem",
};

const RetryPaymentButton = ({
  onClick,
  expenseID,
  hasOrgBankAccount,
  hasSpenderBankAccount,
  disabled,
  refetchTransferByExpense: [shouldRefetchTransferByExpense, setShouldRefetchTransferByExpense],
}) => {
  const [shouldDisable, setShouldDisable] = useState(true);
  const missingBankAccount = !(hasOrgBankAccount && hasSpenderBankAccount);
  const missingBankAccountMessage = hasOrgBankAccount
    ? "This user does not have a verified bank account connected to Center."
    : "No verified bank account. Please connect a new bank account to Center.";

  const { data, refetch: refetchTransferByExpense } = useQuery(GET_TRANSFER_BY_EXPENSE, {
    variables: { expenseID },
    fetchPolicy: "network-only",
    notifyOnNetworkStatusChange: true,
    onCompleted: () => {
      const retryCount = data?.dwollaTransferByExpense[0]?.retryOf?.retryCount;
      const createdDateTime = data?.dwollaTransferByExpense[0]?.retryOf?.createdDateTime;
      if (missingBankAccount) {
        setShouldDisable(true);
      } else if (!retryCount || retryCount < 2) {
        setShouldDisable(false);
      } else {
        const end = DateTime.now();
        const start = DateTime.fromISO(createdDateTime);
        const diffInDays = end.diff(start, "days");
        setShouldDisable(diffInDays?.toObject().days < 30);
      }
    },
  });

  // this is to ensure we are using data from the latest transfer associated with the expense
  useEffect(() => {
    if (shouldRefetchTransferByExpense) {
      refetchTransferByExpense();
      setShouldRefetchTransferByExpense(false); // reset after refetch
    }
  }, [shouldRefetchTransferByExpense, refetchTransferByExpense, setShouldRefetchTransferByExpense]);

  const retryButtonPopOverlayStyle = {
    ...basePopOverlayStyles,
    display: shouldDisable ? "" : "none",
  };

  return (
    <Popover
      id="retry-payment-popover"
      content={
        missingBankAccount
          ? missingBankAccountMessage
          : "You can only retry payment twice within a 30 day period."
      }
      arrowPointAtCenter
      placement="topLeft"
      overlayStyle={retryButtonPopOverlayStyle}
    >
      <StyledButton
        id="retry-payment-btn"
        type="primary"
        size="large"
        onClick={onClick}
        disabled={shouldDisable || disabled}
      >
        Retry payment
      </StyledButton>
    </Popover>
  );
};

RetryPaymentButton.propTypes = {
  onClick: PropTypes.func,
  expenseID: PropTypes.string,
  hasOrgBankAccount: PropTypes.bool,
  hasSpenderBankAccount: PropTypes.bool,
  disabled: PropTypes.bool,
};

export default RetryPaymentButton;
