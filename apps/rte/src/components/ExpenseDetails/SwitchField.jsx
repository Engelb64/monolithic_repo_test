import { useContext } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Form, Switch } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import ReadOnlyField from "./ReadOnlyField";

const Label = styled.span`
  display: inline-block;
  line-height: 1.375rem;
  margin-left: 0.44rem;
`;

const { Field } = Form;

export const RoundSwitch = ({ value, label, onChange, disabled = false }) => (
  <div>
    <Switch checked={value} onChange={onChange} disabled={disabled} />
    <Label>{label}</Label>
  </div>
);

const SwitchField = ({ field, expense }) => {
  const { form, canEdit, updateExpense, loadingFieldsRef } = useContext(ExpenseDetailsContext);

  const { property, isRequired, name: label, isEnabled } = field;

  if (!canEdit || !isEnabled) {
    return <ReadOnlyField expense={expense} field={field} />;
  }

  return (
    <Field
      as={RoundSwitch}
      options={{
        id: property,
        rules: [
          {
            required: isRequired,
            message: "Required field",
          },
        ],
        initialValue: expense.fields?.mileage?.isRoundTrip,
        onChange: (checked) => {
          updateExpense(field, expense.ID, { [property]: checked });
        },
      }}
      item={{
        label,
        form,
      }}
      element={{
        label,
        disabled: loadingFieldsRef.current.includes("fields.mileage.route"),
      }}
    />
  );
};

RoundSwitch.propTypes = {
  value: PropTypes.bool.isRequired,
  label: PropTypes.string,
  onChange: PropTypes.func,
};

SwitchField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
};

export default SwitchField;
