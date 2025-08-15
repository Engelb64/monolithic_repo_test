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

const CheckOutField = ({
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
    bookingDetails?.checkOutDate && moment(bookingDetails?.checkOutDate, "YYYY-MM-DD");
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
        value !== bookingDetails?.checkOutDate &&
        (!bookingDetails.checkInDate || value > bookingDetails.checkInDate)
      ) {
        onChange(
          [
            {
              op: "add",
              path: `/hotel/${bookingDetails?.index}/checkOutDate`,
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
              message: "Please fill the check-out date",
            },
            {
              validator: (rule, value, callback) => {
                const checkInDate = form
                  .getFieldValue(
                    `fields.travel.booking.hotel[0].checkInDate${bookingDetails?.index}`,
                  )
                  ?.format("YYYY-MM-DD");

                if (value?.format("YYYY-MM-DD") <= checkInDate) {
                  callback("Check out date should not be before Check in date");
                } else {
                  callback();
                }
              },
            },
          ],
          initialValue,
        }}
        item={{
          label: "Check-out",
          form,
        }}
        element={element}
      />
    </DivStyled>
  );
};

CheckOutField.defaultProps = {
  isDisabled: false,
};

CheckOutField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  bookingDetails: PropTypes.object,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  parentContainerId: PropTypes.string,
};

export default CheckOutField;
