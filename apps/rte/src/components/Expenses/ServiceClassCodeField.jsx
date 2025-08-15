import PropTypes from "prop-types";
import styled from "styled-components";

import { Form } from "@core/ui-legacy";

import DataSelector from "../DataSelector";

const { Field } = Form;

const DivStyled = styled.div`
  .ant-form-item {
    width: 18.75rem !important;
  }
`;

const ServiceClassCodeField = ({
  form,
  property,
  isRequired,
  onChange,
  isDisabled,
  flightLeg,
  _values,
}) => {
  const id = property + flightLeg?.bookingIndex + flightLeg?.index;
  const initialValue = flightLeg?.serviceClassCode;
  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    placeholder: "Add cabin class",
    children: _values,
    "data-testid": property,
    onChange: (value) => {
      if (value && value !== initialValue) {
        onChange(
          [
            {
              op: "add",
              path: `/airfare/${flightLeg.bookingIndex}/flightLegs/${flightLeg.index}/serviceClassCode`,
              value,
            },
          ],
          id,
          initialValue,
        );
      }
    },
  };

  return (
    <DivStyled>
      <Field
        as={DataSelector}
        options={{
          id,
          rules: [
            {
              required: isRequired,
              message: "Please fill the cabin class",
            },
          ],
          initialValue,
        }}
        item={{
          label: "Cabin class",
          form,
        }}
        element={element}
      />
    </DivStyled>
  );
};

ServiceClassCodeField.defaultProps = {
  isDisabled: false,
};

ServiceClassCodeField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  flightLeg: PropTypes.object,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  _values: PropTypes.array,
};

export default ServiceClassCodeField;
