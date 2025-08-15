import { useContext, useState } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";

import { Form, InputCurrencyNumber } from "@core/ui-legacy";
import { convertToDollars, convertToPennies } from "@core/ui-legacy/utils";

import DynamicFormContext from "../../common/DynamicFormContext";
import ReadOnlyField from "./ReadOnlyField";

const CurrencyField = ({ entity, field }) => {
  const { form, canEdit, onChange, filedRulesNormalizer } = useContext(DynamicFormContext);

  const {
    defaultValue,
    isEnabled,
    isRequired,
    readOnly,
    name,
    property,
    options,
    validationRules: rules = [],
  } = field;
  const initialValue = convertToDollars(_get(entity, property, defaultValue ?? null));
  const [amount, setAmount] = useState(initialValue);

  if (!canEdit || readOnly) {
    return (
      <ReadOnlyField
        {...{
          entity,
          field,
        }}
      />
    );
  }

  return (
    <Form.Field
      {...{
        as: InputCurrencyNumber,
        options: {
          id: property,
          initialValue,
          rules: filedRulesNormalizer(rules, isRequired),
          onChange: (value) => {
            setAmount(typeof value === "number" ? value : Number.parseFloat(value) || 0);
          },
        },
        item: {
          label: name,
          form,
        },
        element: {
          ...options,
          size: "large",
          disabled: !isEnabled,
          "data-lpignore": true,
          onBlur: () => {
            onChange(field, { [property]: convertToPennies(amount) });
          },
          onPressEnter: (e) => {
            e.preventDefault();
            onChange(field, { [property]: convertToPennies(amount) });
          },
        },
      }}
    />
  );
};

CurrencyField.propTypes = {
  entity: PropTypes.object,
  field: PropTypes.object,
  isFieldUpdating: PropTypes.bool,
};

export default CurrencyField;
