import { useContext } from "react";
import PropTypes from "prop-types";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { ExpenseStatuses } from "../../utils/expense";
import UpdateStatusButton from "./UpdateStatusButton";

const ApproveButton = ({ expenseID, disabled, onCompleted, onClick }) => {
  const { prioritizeRole } = useContext(ExpenseDetailsContext);

  const handleError = () =>
    Notifier.notification({
      type: "error",
      message: "Approve Expense",
      description: "Failed to approve the expense. Please try again.",
    });

  return (
    <UpdateStatusButton
      id="approve-expense-btn"
      expenseID={expenseID}
      expenseStatus={ExpenseStatuses.Approved}
      validateFormOnClick={prioritizeRole !== RoleCode.FM}
      disabled={disabled}
      onCompleted={onCompleted}
      onError={handleError}
      type="primary"
      size="large"
      onClick={onClick}
    >
      Approve expense
    </UpdateStatusButton>
  );
};

ApproveButton.propTypes = {
  expenseID: PropTypes.string.isRequired,
  disabled: PropTypes.bool,
  onCompleted: PropTypes.func,
  onClick: PropTypes.func,
};

export default ApproveButton;
