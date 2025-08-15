import moment from "moment";
import PropTypes from "prop-types";
import styled from "styled-components";

import { DatePicker, Form } from "@core/ui-legacy";

import { DEFAULT_INDEX } from "../../utils/constants";

const { Field } = Form;

const DivStyled = styled.div`
  margin-right: 0.75rem;
`;

const ArrivalDateField = ({
  form,
  property,
  onChange,
  flightLeg,
  isRequired,
  isDisabled,
  parentContainerId,
}) => {
  const flightLegBookingIndex = flightLeg?.bookingIndex || DEFAULT_INDEX;
  const flightLegIndex = flightLeg?.index || DEFAULT_INDEX;
  const departureID = `fields.travel.booking.airfare[${flightLegBookingIndex}].flightLegs[${flightLegIndex}].departureDate${flightLegBookingIndex}${flightLegIndex}`;
  const id = property + flightLegBookingIndex + flightLegIndex;
  const initialValue = flightLeg?.arrivalDate && moment(flightLeg?.arrivalDate, "YYYY-MM-DD");
  const isCorrectDate = (value) => {
    const departureDate = form.getFieldValue(departureID);

    if (!departureDate || !value) {
      return true;
    }

    return new Date(value).getTime() >= new Date(departureDate).getTime();
  };
  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    scrollableAreaId: parentContainerId,
    placeholder: "Add arrival date",
    "data-testid": property,
    format: "MM/DD/YYYY",
    onChange: (e) => {
      const value = e?.format("YYYY-MM-DD");
      if (value && value !== flightLeg?.arrivalDate && isCorrectDate(e)) {
        onChange(
          [
            {
              op: "add",
              path: `/airfare/${flightLeg.bookingIndex}/flightLegs/${flightLeg.index}/arrivalDate`,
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
        as={DatePicker}
        options={{
          id,
          rules: [
            {
              required: isRequired,
              message: "Please fill the arrival date",
            },
            {
              validator: (rule, value, callback) => {
                if (isCorrectDate(value)) {
                  callback();
                } else {
                  callback("The arrival date less than departure date, please reselect date");
                }
              },
            },
          ],
          initialValue,
        }}
        item={{
          label: "Arrival date",
          form,
        }}
        element={element}
      />
    </DivStyled>
  );
};

ArrivalDateField.defaultProps = {
  isDisabled: false,
};

ArrivalDateField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  flightLeg: PropTypes.object,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  parentContainerId: PropTypes.string,
};

export default ArrivalDateField;
