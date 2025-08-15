import moment from "moment";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Form, TimePicker } from "@core/ui-legacy";

const { Field } = Form;

const DivStyled = styled.div`
  .ant-time-picker-input {
    width: 8.75rem;
  }
`;

let selectedTime = null;

const DepartureTimeField = ({
  form,
  property,
  onChange,
  flightLeg,
  isRequired,
  isDisabled,
  parentContainerId,
}) => {
  const id = property + flightLeg?.bookingIndex + flightLeg?.index;
  const initialValue = flightLeg?.departureTime && moment(flightLeg?.departureTime, "HH:mm");
  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    scrollableAreaId: parentContainerId,
    placeholder: "Add time",
    "data-testid": property,
    format: "HH:mm",
    onOpenChange: (isOpen) => {
      if (isOpen || selectedTime === flightLeg?.departureTime) {
        return;
      }

      onChange(
        [
          {
            op: "add",
            path: `/airfare/${flightLeg.bookingIndex}/flightLegs/${flightLeg.index}/departureTime`,
            value: selectedTime,
          },
        ],
        id,
        initialValue,
      );
    },
    onChange: (e, t) => {
      selectedTime = t;
    },
  };

  return (
    <DivStyled>
      <Field
        as={TimePicker}
        options={{
          id,
          rules: [
            {
              required: isRequired,
              message: "Please fill the departure time",
            },
          ],
          initialValue,
        }}
        item={{
          label: "Departure time",
          form,
        }}
        element={element}
      />
    </DivStyled>
  );
};

DepartureTimeField.defaultProps = {
  isDisabled: false,
};

DepartureTimeField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  flightLeg: PropTypes.object,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  parentContainerId: PropTypes.string,
};

export default DepartureTimeField;
