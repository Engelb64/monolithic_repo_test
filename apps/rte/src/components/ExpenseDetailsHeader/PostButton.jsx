import { useContext } from "react";
import PropTypes from "prop-types";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { ExpenseStatuses } from "../../utils/expense";
import UpdateStatusButton from "./UpdateStatusButton";

const PostButton = ({ expenseID, disabled, onCompleted }) => {
  const { prioritizeRole } = useContext(ExpenseDetailsContext);

  const handleError = () =>
    Notifier.notification({
      type: "error",
      message: "Archive expense",
      description: "Failed to archive the expense. Please try again.",
    });

  return (
    <UpdateStatusButton
      id="post-expense-btn"
      expenseID={expenseID}
      expenseStatus={ExpenseStatuses.ReadyToPost}
      validateFormOnClick={prioritizeRole !== RoleCode.FM}
      disabled={disabled}
      onCompleted={onCompleted}
      onError={handleError}
      type="primary"
      size="large"
    >
      Archive expense
    </UpdateStatusButton>
  );
};

PostButton.propTypes = {
  expenseID: PropTypes.string.isRequired,
  disabled: PropTypes.bool,
  onCompleted: PropTypes.func,
};

export default PostButton;
