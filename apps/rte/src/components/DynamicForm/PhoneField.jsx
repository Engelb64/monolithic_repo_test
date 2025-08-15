import { memo, useContext } from "react";
import MaskedInput from "antd-mask-input";
import _ from "lodash";
import PropTypes from "prop-types";

import { Form } from "@core/ui-legacy";

import DynamicFormContext from "../../common/DynamicFormContext";
import ReadOnlyField from "./ReadOnlyField";

const PhoneInput = memo(({ onBlur, onChange, onPressEnter, ...options }) => (
  <MaskedInput
    {...{
      ...options,
      onChange: (e) => onChange(e.unmaskedValue),
      onBlur: (e) => onBlur(e.unmaskedValue),
      onPressEnter: (e) => {
        e.preventDefault();
        onPressEnter(e.unmaskedValue);
      },
    }}
  />
));

const PhoneField = ({ entity, field }) => {
  const { form, onChange } = useContext(DynamicFormContext);
  const { defaultValue, property, options, name, readOnly } = field;

  let initialValue = _.get(entity, property, defaultValue);

  if (readOnly) {
    if (initialValue) {
      const inputChars = initialValue.split("");
      const maskedChars = _.chain(options?.mask)
        .map((char) => (char === "0" ? inputChars.shift() : char))
        .value();
      initialValue = maskedChars?.join("");
    }
    return (
      <ReadOnlyField
        {...{
          entity,
          field,
          text: initialValue,
        }}
      />
    );
  }

  if (initialValue) {
    const parsedValue = initialValue.replace(/\D/g, "").match(/(\d{0,3})(\d{0,3})(\d{0,4})/);
    initialValue = parsedValue[2]
      ? `(${parsedValue[1]}) ${parsedValue[2]}${parsedValue[3] ? `-${parsedValue[3]}` : ""}`
      : parsedValue[1];
  }

  return (
    <Form.Field
      {...{
        as: PhoneInput,
        options: {
          id: property,
          initialValue,
        },
        item: {
          form,
          label: name,
        },
        element: {
          ...options,
          onBlur: (newValue) => onChange(field, { [property]: newValue }),
          onPressEnter: (newValue) => onChange(field, { [property]: newValue }),
        },
      }}
    />
  );
};

PhoneInput.propTypes = {
  onBlur: PropTypes.func,
  onChange: PropTypes.func,
  onPressEnter: PropTypes.func,
};

PhoneField.propTypes = {
  entity: PropTypes.object,
  field: PropTypes.object,
};

export default memo(PhoneField);
