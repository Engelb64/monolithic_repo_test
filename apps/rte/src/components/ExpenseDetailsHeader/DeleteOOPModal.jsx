import { memo, useContext } from "react";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Alert, Modal } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { DELETE_OUT_OF_POCKET_EXPENSE } from "../../services/graphql/mutations";
import { GET_MY_EXPENSES } from "../../services/graphql/queries";
import { getStatusGroups } from "../../utils/expense";

const DeleteOOPModal = ({ expenseID, onClose, onComplete }) => {
  const { delegateOf } = useContext(ExpenseDetailsContext);

  const [deleteExpenseObject, { loading, error }] = useMutation(DELETE_OUT_OF_POCKET_EXPENSE, {
    variables: { id: expenseID, delegateOf },
    update: (proxy) => {
      try {
        const result = proxy.readQuery({
          query: GET_MY_EXPENSES,
          variables: {
            status: getStatusGroups("unsubmitted"),
            delegateOf,
          },
        });
        const newResult = result.myExpenses.items.filter((expense) => expense.ID !== expenseID);
        result.myExpenses.items = newResult;
        proxy.writeQuery({
          query: GET_MY_EXPENSES,
          variables: {
            status: getStatusGroups("unsubmitted"),
            delegateOf,
          },
          data: result,
        });
      } catch (err) {
        console.error(err);
      }
    },
  });

  const deleteExpense = () => {
    deleteExpenseObject().then(() => {
      onComplete();
    });
  };
  return (
    <Modal
      visible
      centered
      title="Are you sure you want to delete this expense?"
      okText="Delete expense"
      onOk={deleteExpense}
      onCancel={onClose}
      okButtonProps={{ type: "danger", loading }}
      cancelButtonProps={{ type: "cancel" }}
    >
      <p>The expense and all details will be permanently deleted.</p>
      {error && (
        <Alert showIcon type="error" message="Oops! Something went wrong. Please try again." />
      )}
    </Modal>
  );
};

DeleteOOPModal.propTypes = {
  onComplete: PropTypes.func,
  onClose: PropTypes.func,
  expenseID: PropTypes.string,
};

export default memo(DeleteOOPModal);
