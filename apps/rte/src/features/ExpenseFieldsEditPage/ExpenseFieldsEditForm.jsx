import { forEach, isEmpty } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { Button } from "@core/ui";
import { Form, Notifier } from "@core/ui-legacy";

import ExpenseFieldsForm from "../../components/ExpenseFields/ExpenseFieldsForm";
import {
  UPDATE_DEFAULT_VALUE_EXPENSE_FIELD,
  UPDATE_EXPENSE_FIELD,
} from "../../services/graphql/mutations";
import { GET_EXPENSE_FIELD } from "../../services/graphql/queries";
import { useIsUserEntitledTo } from "../../utils/entitlements";

const SpanStyled = styled.span`
  display: block;
  margin-top: 1rem;
`;

const ExpenseFieldsEditForm = ({
  form,
  onCancel,
  onSaveError,
  onSaveComplete,
  onDeactivate,
  onUnblockNavigation,
  expenseField,
  fieldHasChanges,
  expenseFieldRefetch,
}) => {
  const { ID, isDeleted } = expenseField || {};

  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.fields.admin],
  });

  const [updateExpenseField, { loading }] = useMutation(UPDATE_EXPENSE_FIELD, {
    refetchQueries: [
      {
        query: GET_EXPENSE_FIELD,
        variables: { id: ID, injectusers: true, insertlistitems: false },
      },
    ],
  });

  const [saveDefaultValue] = useMutation(UPDATE_DEFAULT_VALUE_EXPENSE_FIELD, {
    refetchQueries: [
      {
        query: GET_EXPENSE_FIELD,
        variables: { id: ID, injectusers: true, insertlistitems: false },
      },
    ],
  });

  const handleDeactivateExpenseField = () => {
    if (onDeactivate) onDeactivate();
  };

  const handleActivateExpenseField = () => {
    updateExpenseField({
      variables: {
        id: ID,
        input: { isDeleted: !isDeleted },
      },
    }).catch(() => {
      handleSaveError();
    });
  };

  const handleEditExpenseField = (input, saveRedirect = true) => {
    if (!saveRedirect) {
      onUnblockNavigation();
    }

    delete input.uiType;
    updateExpenseField({
      variables: {
        id: ID,
        input,
      },
    })
      .then(() => {
        if (saveRedirect && onSaveComplete) onSaveComplete();
      })
      .catch(() => {
        if (onSaveError) onSaveError();
      });
  };

  const handleSaveError = () => {
    Notifier.notification({
      type: "error",
      message: "Activate expense field",
      description: "Failed to activate expense field. Please try again.",
    });
  };

  const handleCancel = () => {
    if (onCancel) onCancel();
  };

  const handleChangeDefaultValue = (value) => {
    saveDefaultValue({
      variables: {
        id: ID,
        input: { defaultValue: value },
      },
    }).catch(() => {
      Notifier.notification({
        type: "error",
        message: "Set default value",
        description: "Failed to set default value. Please try again.",
      });
    });
  };

  const getActions = () => {
    const actions = [
      <Button
        id="edit-expense-field-cancel-btn"
        data-testid="edit-expense-field-cancel-btn"
        key="edit-expense-field-cancel-btn"
        variant="secondary"
        text="Cancel"
        size="large"
        onClick={handleCancel}
        disabled={!hasAdminAccess}
        type="button"
      />,
      <Button
        id="edit-expense-field-btn"
        data-testid="edit-expense-field-btn"
        key="edit-expense-field-btn"
        variant="primary"
        text="Save"
        size="large"
        loading={loading}
        disabled={!hasAdminAccess}
        type="submit"
      />,
    ];
    if (!isDeleted) {
      actions.push(
        <Button
          id="deactivate-expense-field-btn"
          data-testid="deactivate-expense-field-btn"
          key="deactivate-expense-field-btn"
          variant="destructive"
          text="Deactivate expense field"
          size="large"
          onClick={handleDeactivateExpenseField}
          disabled={!hasAdminAccess}
          type="button"
        />,
      );
    }

    return actions;
  };

  const getActivateAction = () => {
    const fieldStatusText = <SpanStyled>This field is currently deactivated.</SpanStyled>;
    const reactivateButton = (
      <div className="my-3">
        <Button
          id="reactivate-expense-field-btn"
          data-testid="reactivate-expense-field-btn"
          key="reactivate-expense-field-btn"
          variant="primary"
          text="Activate Field"
          onClick={handleActivateExpenseField}
          loading={loading}
          disabled={!hasAdminAccess}
          type="button"
        />
      </div>
    );

    return (
      <>
        {fieldStatusText}
        {reactivateButton}
      </>
    );
  };

  return (
    <ExpenseFieldsForm
      form={form}
      onDeactivate={handleDeactivateExpenseField}
      onSave={handleEditExpenseField}
      onChangeDefaultValue={handleChangeDefaultValue}
      onCancel={handleCancel}
      actions={getActions()}
      activateAction={getActivateAction()}
      expenseField={expenseField}
      fieldHasChanges={fieldHasChanges}
      expenseFieldRefetch={expenseFieldRefetch}
      mode="edit"
      disabled={!hasAdminAccess}
    />
  );
};

ExpenseFieldsEditForm.propTypes = {
  form: PropTypes.object,
  onCancel: PropTypes.func,
  onSaveError: PropTypes.func,
  onSaveComplete: PropTypes.func,
  onDeactivate: PropTypes.func,
  onUnblockNavigation: PropTypes.func,
  expenseField: PropTypes.shape({
    ID: PropTypes.string,
    name: PropTypes.string,
    property: PropTypes.string,
    description: PropTypes.string,
    isDeleted: PropTypes.bool,
    uiType: PropTypes.string,
  }),
  // eslint-disable-next-line react/no-unused-prop-types
  onFieldChanges: PropTypes.func,
  fieldHasChanges: PropTypes.bool,
  expenseFieldRefetch: PropTypes.func,
};

export default Form.create({
  onFieldsChange: ({ expenseField, onFieldChanges }, { name, description }) => {
    const fields = {};
    const fieldChanges = {};
    if (name) {
      fields.name = name;
    }
    if (description) {
      fields.description = description;
    }
    forEach(fields, (value, key) => {
      const { validating, errors, value: newValue } = value;
      const initialValue = expenseField[key];
      if (!validating && isEmpty(errors)) {
        fieldChanges[key] =
          newValue === initialValue || newValue === "" ? null : { value: newValue };
        onFieldChanges(fieldChanges);
      }
    });
  },
})(ExpenseFieldsEditForm);
