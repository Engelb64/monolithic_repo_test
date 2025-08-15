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

const ReturnDateField = ({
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
    bookingDetails?.returnDate && moment(bookingDetails?.returnDate, "YYYY-MM-DD");
  const checkoutDate = `fields.travel.booking.vehicleRental[0].checkoutDate${bookingDetails?.index}`;
  const returnDate = `fields.travel.booking.vehicleRental[0].returnDate${bookingDetails?.index}`;
  const datesPresent = !!form.getFieldValue(checkoutDate) && !!form.getFieldValue(returnDate);
  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    scrollableAreaId: parentContainerId,
    placeholder: "Enter return date",
    "data-testid": property,
    format: "MM/DD/YYYY",
    onChange: (e) => {
      const value = e?.format("YYYY-MM-DD");
      if (value && value !== bookingDetails?.returnDate) {
        onChange(
          [
            {
              op: "add",
              path: `/vehicleRental/${bookingDetails?.index}/returnDate`,
              value,
            },
          ],
          id,
          initialValue,
        );
      }
    },
    onBlur: () => {
      form.validateFields([checkoutDate]);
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
              message: "Please fill the return date",
            },
            {
              validator: (rule, value, callback) => {
                if (
                  datesPresent &&
                  new Date(value).getTime() < new Date(form.getFieldValue(checkoutDate)).getTime()
                ) {
                  callback("The return date before than pickup date");
                } else {
                  callback();
                }
              },
            },
          ],
          initialValue,
        }}
        item={{
          label: "Return date",
          form,
        }}
        element={element}
        style={{ width: "9.875rem" }}
      />
    </DivStyled>
  );
};

ReturnDateField.defaultProps = {
  isDisabled: false,
};

ReturnDateField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  bookingDetails: PropTypes.object,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  parentContainerId: PropTypes.string,
};

export default ReturnDateField;
