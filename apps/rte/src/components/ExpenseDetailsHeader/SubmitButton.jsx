import PropTypes from "prop-types";

import { Button, Notifier } from "@core/ui-legacy";

import { ExpenseStatuses } from "../../utils/expense";
import UpdateStatusButton from "./UpdateStatusButton";

const SUBMIT_BUTTON_ID = "submit-expense-btn";

const SubmitButton = ({
  expenseID,
  disabled,
  onCompleted,
  onClick,
  loading,
  receiptAffidavit,
  afterClick,
  refetchExpense,
}) => {
  if (onClick) {
    return (
      <Button id={SUBMIT_BUTTON_ID} loading={loading} onClick={onClick} type="primary" size="large">
        Submit expense
      </Button>
    );
  }

  const handleError = () => {
    refetchExpense();
    Notifier.notification({
      type: "error",
      message: "Submit Expense",
      description: "Failed to submit the expense. Please try again.",
    });
  };

  return (
    <UpdateStatusButton
      id={SUBMIT_BUTTON_ID}
      expenseID={expenseID}
      expenseStatus={ExpenseStatuses.Submitted}
      validateFormOnClick
      onClick={afterClick}
      receiptAffidavit={receiptAffidavit}
      loading={loading}
      disabled={disabled}
      onCompleted={onCompleted}
      onError={handleError}
      type="primary"
      size="large"
    >
      Submit expense
    </UpdateStatusButton>
  );
};

SubmitButton.defaultProps = {
  receiptAffidavit: false,
};

SubmitButton.propTypes = {
  expenseID: PropTypes.string.isRequired,
  disabled: PropTypes.bool,
  onCompleted: PropTypes.func,
  onClick: PropTypes.func,
  afterClick: PropTypes.func,
  loading: PropTypes.bool,
  receiptAffidavit: PropTypes.bool,
  refetchExpense: PropTypes.func,
};

export default SubmitButton;
