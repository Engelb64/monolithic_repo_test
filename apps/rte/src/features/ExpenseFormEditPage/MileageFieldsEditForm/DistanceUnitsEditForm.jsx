import { useMemo } from "react";
import { get, isEmpty } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Form } from "@core/ui-legacy";

import DataSelector from "../../../components/DataSelector";

const FieldWrapper = styled.div`
  max-width: 250px;
  width: 100%;
`;

const DistanceUnitsEditForm = ({ form, field, disabled }) => {
  const initialValue = useMemo(() => field?.defaultValue, [field]);
  const distanceUnitsOptions = useMemo(() => field?.values ?? [], [field]);

  return (
    <Form>
      <FieldWrapper>
        <Form.Field
          as={DataSelector}
          options={{
            id: "distanceUnits",
            rules: [
              {
                required: true,
                message: "Please select distance units.",
              },
              {
                type: "enum",
                enum: distanceUnitsOptions.map((unit) => unit.name),
                message: "Please select correct unit from list.",
              },
            ],
            initialValue,
          }}
          item={{
            label: "Distance measured in",
            form,
          }}
          element={{
            size: "large",
            notFoundContent: "No Distance Units found",
            children: distanceUnitsOptions,
            optionKey: "name",
            disabled,
          }}
        />
      </FieldWrapper>
    </Form>
  );
};

DistanceUnitsEditForm.propTypes = {
  form: PropTypes.object.isRequired,
  field: PropTypes.object,
  // eslint-disable-next-line react/no-unused-prop-types
  onChangeValue: PropTypes.func,
  disabled: PropTypes.bool,
};

export default Form.create({
  onFieldsChange: ({ field, onChangeValue }, { distanceUnits }) => {
    if (distanceUnits) {
      const { validating, errors, value: newValue } = distanceUnits;
      if (!validating && isEmpty(errors)) {
        const initialValue = get(field, "defaultValue");
        if (newValue !== initialValue) {
          onChangeValue(field.ID, {
            defaultValue: newValue,
          });
        }
      }
    }
  },
})(DistanceUnitsEditForm);
