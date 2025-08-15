import PropTypes from "prop-types";
import styled from "styled-components";

import { Form, Input } from "@core/ui-legacy";

const { Field } = Form;

const DivStyled = styled.div`
  display: inline-block;
  position: relative;
  margin-right: 0.25em;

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

const RentalAgreementNumberField = ({
  form,
  property,
  isRequired,
  onChange,
  isDisabled,
  bookingDetails,
}) => {
  const initialValue = bookingDetails?.rentalAgreementNumber;
  const id = property + bookingDetails?.index;

  const validateRentalAgreementNumber = (rule, value, callback) => {
    if (!value) {
      callback("Please fill the rental number");
    } else if (/^[\w\d]*$/.test(value)) {
      callback();
    } else {
      callback("Rental number can contain only digits or letters");
    }
  };

  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    placeholder: "Enter rental number",
    "data-testid": property,
    onBlur: (e) => {
      const value = e?.target?.value?.toString();
      if (value && value !== initialValue) {
        onChange(
          [
            {
              op: "add",
              path: `/vehicleRental/${bookingDetails?.index}/rentalAgreementNumber`,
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
              validator: validateRentalAgreementNumber,
            },
          ],
          initialValue,
          validateTrigger: "onChange",
        }}
        item={{
          label: "Rental agreement number",
          form,
        }}
        element={element}
      />
    </DivStyled>
  );
};

RentalAgreementNumberField.defaultProps = {
  isDisabled: false,
};

RentalAgreementNumberField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  bookingDetails: PropTypes.object,
};

export default RentalAgreementNumberField;
