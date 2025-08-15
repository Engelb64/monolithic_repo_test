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

const GuestNameField = ({ form, property, isRequired, onChange, isDisabled, bookingDetails }) => {
  const id = property + bookingDetails?.index;
  const initialValue = bookingDetails?.renterName;
  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    placeholder: "Enter guest name",
    "data-testid": property,
    onBlur: (e) => {
      const value = e?.target?.value;
      if (value && value !== initialValue) {
        onChange(
          [
            {
              op: "add",
              path: `/hotel/${bookingDetails?.index}/renterName`,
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
              message: "Please fill the guest name",
            },
          ],
          initialValue,
        }}
        item={{
          label: "Guest name",
          form,
        }}
        element={element}
      />
    </DivStyled>
  );
};

GuestNameField.defaultProps = {
  isDisabled: false,
};

GuestNameField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  bookingDetails: PropTypes.object,
};

export default GuestNameField;
