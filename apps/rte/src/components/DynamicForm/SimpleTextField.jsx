import { useContext } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";

import { useFlag } from "@core/feature-flags/clients";
import { Form, Input } from "@core/ui-legacy";

import DynamicFormContext from "../../common/DynamicFormContext";
import ReadOnlyField from "./ReadOnlyField";

const SimpleTextField = ({ entity, field }) => {
  const shouldAllowEmail = useFlag("release-email-change");
  const { form, canEdit, onChange, filedRulesNormalizer } = useContext(DynamicFormContext);
  const {
    defaultValue,
    isRequired,
    isEnabled,
    readOnly: _readOnly,
    name,
    property,
    options,
    validationRules: rules = [],
  } = field;
  const initialValue = _get(entity, property, defaultValue ?? null);

  const isNewUser = entity.formType === "create";
  const emailReadOnly = !isNewUser && property === "emailAddress" && !shouldAllowEmail;
  const readOnly = emailReadOnly || _readOnly;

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
        as: Input,
        options: {
          id: property,
          initialValue,
          rules: filedRulesNormalizer(rules, isRequired),
        },
        item: {
          label: name,
          form,
        },
        element: {
          ...options,
          "data-lpignore": true,
          size: "large",
          disabled: !isEnabled,
          onBlur: (e) => {
            onChange(field, { [property]: e.target.value });
          },
          onPressEnter: (e) => {
            onChange(field, { [property]: e.target.value });
          },
        },
      }}
    />
  );
};

SimpleTextField.propTypes = {
  entity: PropTypes.object,
  field: PropTypes.object,
  isFieldUpdating: PropTypes.bool,
};

export default SimpleTextField;
