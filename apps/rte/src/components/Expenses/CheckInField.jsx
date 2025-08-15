import moment from "moment";
import PropTypes from "prop-types";
import styled from "styled-components";

import { DatePicker, Form } from "@core/ui-legacy";

const { Field } = Form;

const DivStyled = styled.div`
  display: inline-block;
  position: relative;
  margin-right: 0.75em;

  .ant-calendar-picker-input {
    width: 9.875rem !important;
  }

  .ant-select-selection {
    height: 3.5rem;
  }

  .ant-select-selection__rendered {
    display: flex;
    justify-content: center;
    padding: 0.5rem;
  }

  .ant-select-search {
    padding-bottom: 1rem !important;
  }
`;

const CheckInField = ({
  form,
  property,
  onChange,
  bookingDetails,
  isRequired,
  isDisabled,
  parentContainerId,
}) => {
  const id = property + bookingDetails?.index;
  const initialValue =
    bookingDetails?.checkInDate && moment(bookingDetails?.checkInDate, "YYYY-MM-DD");
  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    scrollableAreaId: parentContainerId,
    placeholder: "Enter date",
    "data-testid": property,
    format: "MM/DD/YYYY",
    onChange: (e) => {
      const value = e?.format("YYYY-MM-DD");
      if (
        value &&
        value !== bookingDetails?.checkInDate &&
        (!bookingDetails.checkOutDate || value < bookingDetails.checkOutDate)
      ) {
        onChange(
          [
            {
              op: "add",
              path: `/hotel/${bookingDetails?.index}/checkInDate`,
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
              message: "Please fill the check-in date",
            },
            {
              validator: (rule, value, callback) => {
                const checkOutDate = form
                  .getFieldValue(
                    `fields.travel.booking.hotel[0].checkOutDate${bookingDetails?.index}`,
                  )
                  ?.format("YYYY-MM-DD");

                if (value?.format("YYYY-MM-DD") >= checkOutDate) {
                  callback("Check in date should not be after Check out date");
                } else {
                  callback();
                }
              },
            },
          ],
          initialValue,
        }}
        item={{
          label: "Check-in",
          form,
        }}
        element={element}
      />
    </DivStyled>
  );
};

CheckInField.defaultProps = {
  isDisabled: false,
};

CheckInField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  bookingDetails: PropTypes.object,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  parentContainerId: PropTypes.string,
};

export default CheckInField;
