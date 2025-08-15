import moment from "moment";
import PropTypes from "prop-types";
import styled from "styled-components";

import { DatePicker, Form } from "@core/ui-legacy";

import { DEFAULT_INDEX } from "../../utils/constants";

const { Field } = Form;

const DivStyled = styled.div`
  margin-right: 0.75rem;
`;

const DepartureDateField = ({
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
  const arrivalID = `fields.travel.booking.airfare[${flightLegBookingIndex}].flightLegs[${flightLegIndex}].arrivalDate${flightLegBookingIndex}${flightLegIndex}`;
  const id = property + flightLegBookingIndex + flightLegIndex;
  const initialValue = flightLeg?.departureDate && moment(flightLeg?.departureDate, "YYYY-MM-DD");
  const isCorrectDate = (value) => {
    const arrivalDate = form.getFieldValue(arrivalID);

    if (!arrivalDate || !value) {
      return true;
    }

    return new Date(value).getTime() <= new Date(arrivalDate).getTime();
  };
  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    scrollableAreaId: parentContainerId,
    placeholder: "Add departure date",
    "data-testid": property,
    format: "MM/DD/YYYY",
    onChange: (e) => {
      const value = e?.format("YYYY-MM-DD");
      if (value && value !== flightLeg?.departureDate && isCorrectDate(e)) {
        onChange(
          [
            {
              op: "add",
              path: `/airfare/${flightLeg.bookingIndex}/flightLegs/${flightLeg.index}/departureDate`,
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
              message: "Please fill the departure date",
            },
            {
              validator: (rule, value, callback) => {
                if (isCorrectDate(value)) {
                  callback();
                } else {
                  callback("The departure date more than arrival date, please reselect date");
                }
              },
            },
          ],
          initialValue,
        }}
        item={{
          label: "Departure date",
          form,
        }}
        element={element}
      />
    </DivStyled>
  );
};

DepartureDateField.defaultProps = {
  isDisabled: false,
};

DepartureDateField.propTypes = {
  form: PropTypes.object,
  onChange: PropTypes.func,
  property: PropTypes.string,
  flightLeg: PropTypes.object,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  parentContainerId: PropTypes.string,
};

export default DepartureDateField;
