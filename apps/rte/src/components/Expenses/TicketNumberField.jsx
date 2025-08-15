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

const TicketNumberField = ({
  form,
  property,
  isRequired,
  onChange,
  isDisabled,
  bookingDetails,
}) => {
  const id = property + bookingDetails.index;
  const initialValue = bookingDetails?.ticketNumber;

  const validateTicketNumber = (rule, value, callback) => {
    if (!value) {
      callback("Please fill the ticket number");
    } else if (/^[\w\d][\w\d-]*$/.test(value)) {
      callback();
    } else {
      callback("Ticket number can contain only digits, letters or -");
    }
  };

  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    placeholder: "Enter ticket number",
    "data-testid": property,
    onBlur: (e) => {
      const value = e?.target?.value;
      if (value && value !== bookingDetails?.ticketNumber) {
        onChange(
          [
            {
              op: "add",
              path: `/airfare/${bookingDetails.index}/ticketNumber`,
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
              validator: validateTicketNumber,
            },
          ],
          initialValue,
          validateTrigger: "onChange",
        }}
        item={{
          label: "Ticket number",
          form,
        }}
        element={element}
      />
    </DivStyled>
  );
};

TicketNumberField.defaultProps = {
  isDisabled: false,
};

TicketNumberField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  bookingDetails: PropTypes.object,
};

export default TicketNumberField;
