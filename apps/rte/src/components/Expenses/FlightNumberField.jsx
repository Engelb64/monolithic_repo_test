import PropTypes from "prop-types";
import styled from "styled-components";

import { Form, Input } from "@core/ui-legacy";

const { Field } = Form;

const DivStyled = styled.div`
  .ant-input {
    width: 11.063rem;
  }
`;

const FlightNumberField = ({ form, property, onChange, flightLeg, isRequired, isDisabled }) => {
  const id = property + flightLeg?.bookingIndex + flightLeg?.index;
  const initialValue = flightLeg?.flightNumber;

  const validateFlightNumber = (rule, value, callback) => {
    if (!value) {
      callback("Please fill the flight number");
    } else if (/^[\w\d][\w\d-]*$/.test(value)) {
      callback();
    } else {
      callback("Flight number can contain only digits, letters or -");
    }
  };

  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    placeholder: "Add flight number",
    "data-testid": property,
    onBlur: (e) => {
      const value = e?.target?.value;
      if (value && value !== flightLeg?.flightNumber) {
        onChange(
          [
            {
              op: "add",
              path: `/airfare/${flightLeg.bookingIndex}/flightLegs/${flightLeg.index}/flightNumber`,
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
        as={Input}
        options={{
          id,
          rules: [
            {
              required: isRequired,
              validator: validateFlightNumber,
            },
          ],
          initialValue,
          validateTrigger: "onChange",
        }}
        item={{
          label: "Flight number",
          form,
        }}
        element={element}
      />
    </DivStyled>
  );
};

FlightNumberField.defaultProps = {
  isDisabled: false,
};

FlightNumberField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  flightLeg: PropTypes.object,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
};

export default FlightNumberField;
