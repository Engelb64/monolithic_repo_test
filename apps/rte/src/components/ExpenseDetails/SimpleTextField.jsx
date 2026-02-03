import { useContext, useEffect, useMemo } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";

import { Form, Input } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import ReadOnlyField from "./ReadOnlyField";

const SimpleTextField = ({ expense, field, isFieldUpdating }) => {
  const { defaultValue, isRequired, name, property } = field;

  const initialValue = useMemo(() => {
    const initValue = _get(expense, property, defaultValue ?? null);
    return initValue;
  }, [defaultValue, expense, property]);

  const { form, canEdit, updateExpense } = useContext(ExpenseDetailsContext);
  const { isASplit, ID: expenseID } = expense;

  const fieldID = useMemo(() => {
    return `${expenseID}_${property}`;
  }, [expenseID, property]);

  useEffect(
    () => {
      if (initialValue !== form.getFieldValue(fieldID)) {
        form.setFieldsValue({ [fieldID]: initialValue });
      }
    }, // eslint-disable-next-line react-hooks/exhaustive-deps
    [initialValue, fieldID],
  );

  if (!canEdit) {
    return (
      <ReadOnlyField
        {...{
          expense,
          field,
        }}
      />
    );
  }

  return (
    <Form.Field
      as={Input}
      options={{
        id: fieldID,
        initialValue,
        rules: [
          {
            required: isRequired,
            message: "Required field",
          },
        ],
      }}
      item={{
        label: name,
        showError: !isASplit,
        form,
      }}
      element={{
        id: fieldID,
        "data-lpignore": true,
        size: "large",
        placeholder: `Add ${name.toLowerCase()}`,
        onBlur: (e) => {
          if (form.isFieldTouched(fieldID) && e.target.value !== initialValue && !isFieldUpdating) {
            updateExpense(field, expense.ID, {
              [property]: e.target.value,
            });
          }
        },
        onPressEnter: (e) => {
          if (form.isFieldTouched(fieldID) && e.target.value !== initialValue && !isFieldUpdating) {
            updateExpense(field, expense.ID, {
              [property]: e.target.value,
            });
          }
        },
      }}
    />
  );
};

SimpleTextField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
  isFieldUpdating: PropTypes.bool,
};

export default SimpleTextField;
