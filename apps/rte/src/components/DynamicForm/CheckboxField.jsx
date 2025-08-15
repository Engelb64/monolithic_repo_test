import { useContext } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";

import { Checkbox, Form } from "@core/ui-legacy";

import DynamicFormContext from "../../common/DynamicFormContext";

const CheckboxField = ({ entity, field }) => {
  const { form, canEdit, onChange } = useContext(DynamicFormContext);
  const { defaultValue, property, name, readonly, isEnabled } = field;

  const initialValue = _get(entity, property, defaultValue ?? false);

  return (
    <Form.Field
      {...{
        as: Checkbox,
        options: {
          id: property,
          initialValue,
          valuePropName: "checked",
          onChange: (e) => onChange(field, { [property]: e.target.checked }),
        },
        item: {
          form,
        },
        element: {
          disabled: !canEdit || !isEnabled || readonly,
          children: name,
        },
      }}
    />
  );
};

CheckboxField.propTypes = {
  entity: PropTypes.object,
  field: PropTypes.object,
};

export default CheckboxField;
