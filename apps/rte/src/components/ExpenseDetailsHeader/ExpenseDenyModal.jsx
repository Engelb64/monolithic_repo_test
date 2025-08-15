import { useContext } from "react";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Alert, Form, Input, Modal } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { ADD_COMMENT_TO_EXPENSE, UPDATE_EXPENSE_STATUS } from "../../services/graphql/mutations";
import { GET_EXPENSE } from "../../services/graphql/queries";
import { ExpenseStatuses } from "../../utils/expense";

const { TextArea } = Input;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const FormStyled = styled(Form)`
  .ant-form-item-label {
    label {
      font-weight: 700 !important;
    }
  }
`;

const ExpenseDenyModal = ({ expenseID, onClose, onCompleted, needRefetchQuery, form }) => {
  const { prioritizeRole } = useContext(ExpenseDetailsContext);

  const [updateExpenseStatus, { loading: updateStatusLoading, error: updateStatusError }] =
    useMutation(UPDATE_EXPENSE_STATUS, {
      variables: {
        id: expenseID,
        status: ExpenseStatuses.Rejected,
        prioritizeRole,
      },
    });

  const [addMessage, { loading: addMessageLoading, error: addMessageError }] = useMutation(
    ADD_COMMENT_TO_EXPENSE,
    {
      variables: { id: expenseID },
      refetchQueries: needRefetchQuery
        ? [{ query: GET_EXPENSE, variables: { id: expenseID } }]
        : [],
    },
  );

  const hasError = updateStatusError || addMessageError;
  const isLoading = updateStatusLoading || addMessageLoading;

  const handleExpenseDeny = (e) => {
    e.preventDefault();
    form.validateFields(async (err, values) => {
      if (err) {
        console.error(err);
        return;
      }
      const { comment } = values;

      try {
        await updateExpenseStatus();
        await addMessage({ variables: { comment } });
        if (onCompleted) onCompleted();
      } catch {
        if (onClose) onClose();
      }
    });
  };

  return (
    <Modal
      visible
      centered
      title="Are you sure you want to deny this expense?"
      okText="Deny expense"
      onOk={handleExpenseDeny}
      okButtonProps={{ type: "danger", loading: isLoading }}
      onCancel={onClose}
      cancelButtonProps={{ type: "cancel" }}
    >
      <>
        {hasError && (
          <AlertStyled
            message="Oops! Something went wrong. Please try again."
            type="error"
            showIcon
          />
        )}
        <p>The employee will be notified.</p>
        <FormStyled>
          <Form.Field
            as={TextArea}
            options={{
              id: "comment",
              rules: [
                {
                  required: true,
                  message: "Enter a message to deny expense.",
                },
                {
                  whitespace: true,
                  message: "Must enter a valid comment.",
                },
              ],
            }}
            item={{
              label: "Add a message",
              form,
            }}
            element={{
              size: "large",
              autoFocus: true,
              autoSize: { minRows: 3 },
              placeholder: "Add a message to explain why you are denying this expense.",
            }}
          />
        </FormStyled>
      </>
    </Modal>
  );
};

ExpenseDenyModal.defaultProps = {
  needRefetchQuery: true,
};

ExpenseDenyModal.propTypes = {
  expenseID: PropTypes.string.isRequired,
  onClose: PropTypes.func,
  onCompleted: PropTypes.func,
  needRefetchQuery: PropTypes.bool,
  form: PropTypes.object.isRequired,
};

export default Form.create({})(ExpenseDenyModal);
