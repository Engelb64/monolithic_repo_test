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

const PassengerNameField = ({
  form,
  property,
  onChange,
  isDisabled,
  isRequired,
  bookingDetails,
}) => {
  const id = property + bookingDetails.index;
  const initialValue = bookingDetails?.passengerName;
  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    placeholder: "Enter passenger name",
    "data-testid": property,
    onBlur: (e) => {
      const value = e?.target?.value;
      if (value && value !== bookingDetails?.passengerName) {
        onChange(
          [
            {
              op: "add",
              path: `/airfare/${bookingDetails.index}/passengerName`,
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
              message: "Please fill the passenger name",
            },
          ],
          initialValue,
        }}
        item={{
          label: "Passenger name",
          form,
        }}
        element={element}
      />
    </DivStyled>
  );
};

PassengerNameField.defaultProps = {
  isDisabled: false,
};

PassengerNameField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  isDisabled: PropTypes.bool,
  isRequired: PropTypes.bool,
  bookingDetails: PropTypes.object,
};

export default PassengerNameField;
