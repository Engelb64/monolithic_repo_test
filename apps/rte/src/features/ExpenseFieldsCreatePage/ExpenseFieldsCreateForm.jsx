import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Button, Form } from "@core/ui-legacy";

import ExpenseFieldsForm from "../../components/ExpenseFields/ExpenseFieldsForm";
import { CREATE_EXPENSE_FIELD } from "../../services/graphql/mutations";
import { GET_EXPENSE_FIELDS } from "../../services/graphql/queries";

const ExpenseFieldsCreateForm = ({ form, onCancel, onSaveError, onSaveComplete }) => {
  const [createExpenseField, { loading }] = useMutation(CREATE_EXPENSE_FIELD);

  const handleCreateExpenseField = (input) => {
    const name = input.name.trim();
    const description = input.description?.trim();
    const mutationParams = {
      variables: { input: { ...input, name, description } },
      refetchQueries: [
        {
          query: GET_EXPENSE_FIELDS,
        },
      ],
    };
    createExpenseField(mutationParams)
      .then(() => {
        if (onSaveComplete) onSaveComplete();
      })
      .catch(() => {
        if (onSaveError) onSaveError();
      });
  };

  const handleCancel = () => {
    if (onCancel) onCancel();
  };

  const getActions = () => [
    <Button
      id="create-expense-field-cancel-btn"
      data-testid="create-expense-field-cancel-btn"
      key="create-expense-field-cancel-btn"
      type="cancel"
      size="large"
      onClick={handleCancel}
    >
      Cancel
    </Button>,
    <Button
      id="create-expense-field-btn"
      data-testid="create-expense-field-btn"
      key="create-expense-field-btn"
      type="primary"
      size="large"
      loading={loading}
      htmlType="submit"
    >
      Create
    </Button>,
  ];

  return (
    <ExpenseFieldsForm
      form={form}
      onSave={handleCreateExpenseField}
      actions={getActions()}
      mode="create"
    />
  );
};

ExpenseFieldsCreateForm.propTypes = {
  form: PropTypes.object,
  onCancel: PropTypes.func,
  onSaveError: PropTypes.func,
  onSaveComplete: PropTypes.func,
};

export default Form.create({})(ExpenseFieldsCreateForm);
