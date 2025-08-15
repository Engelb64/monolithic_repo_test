import { useContext } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Modal, Notifier } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { BUBBLE_FRAGMENT, EVALUATED_EXPENSE_FORM_FRAGMENT } from "../../services/graphql/fragments";
import { GET_EXPENSE_EVENTS } from "../../services/graphql/queries";

const DELETE_SPLIT = gql`
  mutation deleteSplit($expenseId: ID!, $id: ID!, $delegateOf: ID, $prioritizeRole: String) {
    deleteSplit(
      expenseId: $expenseId
      id: $id
      delegateOf: $delegateOf
      prioritizeRole: $prioritizeRole
    ) {
      ID
      hasSplits
      form {
        ...EvaluatedExpenseFormFragment
      }
      splits {
        ID
      }
      bubbles {
        ...BubbleFragment
      }
      status
    }
  }
  ${EVALUATED_EXPENSE_FORM_FRAGMENT}
  ${BUBBLE_FRAGMENT}
`;

const DeleteSplitModal = ({ expenseID, splitID, onClose, onCompleted }) => {
  const {
    setLoadingFields = () => {},
    delegateOf,
    prioritizeRole,
  } = useContext(ExpenseDetailsContext);

  const [deleteSplit, { loading }] = useMutation(DELETE_SPLIT, {
    awaitRefetchQueries: true,
    refetchQueries: [
      {
        query: GET_EXPENSE_EVENTS,
        variables: { id: expenseID, delegateOf },
      },
    ],
  });

  const handleDeleteSplit = () => {
    const payload = `splits.${splitID}`;
    setLoadingFields({ type: "add", payload });
    deleteSplit({
      variables: {
        expenseId: expenseID,
        id: splitID,
        delegateOf,
        prioritizeRole,
      },
    })
      .then(() => {
        setLoadingFields({ type: "remove", payload });
        onCompleted();
      })
      .catch(() => {
        Notifier.notification({
          type: "error",
          message: "Split expense",
          description: "Failed to delete split. Please try again.",
        });
        setLoadingFields({ type: "remove", payload });
        onClose();
      });
  };

  if (!splitID) return null;

  return (
    <Modal
      visible
      title="Remove split item?"
      okText="Remove split"
      onOk={handleDeleteSplit}
      okButtonProps={{
        id: "delete-split-confirm-button",
        type: "primary",
        loading,
      }}
      onCancel={onClose}
      cancelButtonProps={{ id: "delete-split-cancel-button", type: "cancel" }}
    >
      Are you sure you want to remove this split item? You will lose expense details attached to
      this split item.
    </Modal>
  );
};

DeleteSplitModal.propTypes = {
  expenseID: PropTypes.string.isRequired,
  splitID: PropTypes.string,
  onCompleted: PropTypes.func,
  onClose: PropTypes.func,
};

DeleteSplitModal.defaultProps = {
  onCompleted: () => {},
  onClose: () => {},
};

export default DeleteSplitModal;
