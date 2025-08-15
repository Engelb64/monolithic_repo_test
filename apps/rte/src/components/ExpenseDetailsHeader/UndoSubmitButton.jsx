import PropTypes from "prop-types";

import { Notifier } from "@core/ui-legacy";

import { ExpenseStatuses } from "../../utils/expense";
import UpdateStatusButton from "./UpdateStatusButton";

const UndoSubmitButton = ({ expenseID, disabled, onCompleted }) => {
  const handleError = () =>
    Notifier.notification({
      type: "error",
      message: "Failed to Undo Submit",
      description:
        "You cannot undo submit at this time. Expense has settled and been submitted for approval.",
    });

  return (
    <UpdateStatusButton
      id="undo-submit-btn"
      expenseID={expenseID}
      expenseStatus={ExpenseStatuses.Unsubmitted}
      validateFormOnClick={false}
      disabled={disabled}
      onCompleted={onCompleted}
      onError={handleError}
      type="quaternary"
      size="large"
      awaitRefetch
    >
      Undo Submit
    </UpdateStatusButton>
  );
};

UndoSubmitButton.propTypes = {
  expenseID: PropTypes.string.isRequired,
  disabled: PropTypes.bool,
  onCompleted: PropTypes.func,
};

export default UndoSubmitButton;
