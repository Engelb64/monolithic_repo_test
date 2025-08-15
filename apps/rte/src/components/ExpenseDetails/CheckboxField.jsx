import { useContext } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";

import { Checkbox } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";

const CheckboxField = ({ expense, field }) => {
  const { ID: expenseId } = expense;
  const { defaultValue, name: label, property } = field;
  const { canEdit, updateExpense } = useContext(ExpenseDetailsContext);
  let value = _get(expense, property, defaultValue ?? null);
  let onChange = (e) => {
    e.preventDefault();
    const { checked } = e.target;
    updateExpense(field, expenseId, {
      [property]: checked,
    });
  };
  // Alternative `value` and `onChange` needed to invert the value we store for `isReimbursable` and the checkbox
  const isInvertedCheckbox =
    property === "fields.reimbursement.isReimbursable" &&
    expense?.fields?.reimbursement?.isReimbursable !== undefined;

  if (isInvertedCheckbox) {
    value = !expense?.fields?.reimbursement?.isReimbursable;
    onChange = (e) => {
      e.preventDefault();
      const checked = !e.target.checked;
      updateExpense(field, expenseId, {
        [property]: checked,
      });
    };
  }
  return (
    <Checkbox id={property} checked={value} onChange={onChange} disabled={!canEdit}>
      {label}
    </Checkbox>
  );
};

CheckboxField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
};

export default CheckboxField;
