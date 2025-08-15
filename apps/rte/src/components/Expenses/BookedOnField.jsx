import moment from "moment";
import PropTypes from "prop-types";
import styled from "styled-components";

import { DatePicker, Form } from "@core/ui-legacy";

const { Field } = Form;

const DivStyled = styled.div`
  display: inline-block;
  position: relative;
  margin-right: 0.25em;
  width: 21.875rem;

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

const BookedOnField = ({
  form,
  property,
  onChange,
  isDisabled,
  isRequired,
  bookingDetails,
  parentContainerId,
}) => {
  const id = property + bookingDetails.index;
  const initialValue = bookingDetails.issueDate && moment(bookingDetails.issueDate, "YYYY-MM-DD");
  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    scrollableAreaId: parentContainerId,
    placeholder: "Add date",
    "data-testid": property,
    format: "MM/DD/YYYY",
    onChange: (e) => {
      const value = e?.format("YYYY-MM-DD");
      if (value && value !== bookingDetails.issueDate) {
        onChange(
          [
            {
              op: "add",
              path: `/airfare/${bookingDetails.index}/issueDate`,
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
              message: "Please fill the booked on date",
            },
          ],
          initialValue,
        }}
        item={{
          label: "Booked on",
          form,
        }}
        element={element}
      />
    </DivStyled>
  );
};

BookedOnField.defaultProps = {
  isDisabled: false,
};

BookedOnField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  bookingDetails: PropTypes.object,
  parentContainerId: PropTypes.string,
};

export default BookedOnField;
