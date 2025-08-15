import PropTypes from "prop-types";

import { Form } from "@core/ui-legacy";

import DataSelector from "../DataSelector";

const { Field } = Form;

const RentalClassNameField = ({
  form,
  property,
  isRequired,
  onChange,
  isDisabled,
  bookingDetails,
  _values,
}) => {
  const id = property + bookingDetails?.index;
  const initialValue = _values?.some((item) => item?.ID === bookingDetails?.rentalClassID)
    ? bookingDetails?.rentalClassID
    : bookingDetails?.rentalClassName;

  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    placeholder: "Enter class name",
    "data-testid": property,
    children: _values,
    onSelect: (value) => {
      if (value && value !== initialValue) {
        onChange(
          [
            {
              op: "add",
              path: `/vehicleRental/${bookingDetails?.index}/rentalClassID`,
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
    <div>
      <Field
        as={DataSelector}
        options={{
          id,
          rules: [
            {
              required: isRequired,
              message: "Please fill the class name",
            },
          ],
          initialValue,
        }}
        item={{
          label: "Car class",
          form,
        }}
        element={element}
      />
    </div>
  );
};

RentalClassNameField.defaultProps = {
  isDisabled: false,
};

RentalClassNameField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  bookingDetails: PropTypes.object,
  _values: PropTypes.array,
};

export default RentalClassNameField;
