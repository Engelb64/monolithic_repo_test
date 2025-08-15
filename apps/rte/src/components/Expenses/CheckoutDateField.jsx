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

const CheckoutDateField = ({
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
    bookingDetails?.checkoutDate && moment(bookingDetails?.checkoutDate, "YYYY-MM-DD");
  const checkoutDate = `fields.travel.booking.vehicleRental[0].checkoutDate${bookingDetails?.index}`;
  const returnDate = `fields.travel.booking.vehicleRental[0].returnDate${bookingDetails?.index}`;
  const datesPresent = !!form.getFieldValue(checkoutDate) && !!form.getFieldValue(returnDate);
  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    scrollableAreaId: parentContainerId,
    placeholder: "Enter pickup date",
    "data-testid": property,
    format: "MM/DD/YYYY",
    onChange: (e) => {
      const value = e?.format("YYYY-MM-DD");
      if (value && value !== bookingDetails?.checkoutDate) {
        onChange(
          [
            {
              op: "add",
              path: `/vehicleRental/${bookingDetails?.index}/checkoutDate`,
              value,
            },
          ],
          id,
          initialValue,
        );
      }
    },
    onBlur: () => {
      form.validateFields([returnDate]);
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
              message: "Please fill the pickup date",
            },
            {
              validator: (rule, value, callback) => {
                if (
                  datesPresent &&
                  new Date(value).getTime() > new Date(form.getFieldValue(returnDate)).getTime()
                ) {
                  callback("The pickup date later than return date");
                } else {
                  callback();
                }
              },
            },
          ],
          initialValue,
        }}
        item={{
          label: "Pickup date",
          form,
        }}
        element={element}
        style={{ width: "9.875rem" }}
      />
    </DivStyled>
  );
};

CheckoutDateField.defaultProps = {
  isDisabled: false,
};

CheckoutDateField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  bookingDetails: PropTypes.object,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  parentContainerId: PropTypes.string,
};

export default CheckoutDateField;
