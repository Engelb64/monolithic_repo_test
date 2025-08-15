import { useContext } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Form } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import Attendees from "./Attendees";

const { Field } = Form;

const Wrapper = styled.span`
  .overline-label {
    margin-bottom: 0 !important;
  }
`;

const AttendeesField = ({ expense, field, isFieldUpdating }) => {
  const { defaultValue, isRequired = false, property } = field ?? {};
  const initialValue = _get(expense, property, defaultValue ?? null);

  const { form, canEdit, updateExpense } = useContext(ExpenseDetailsContext);

  return (
    <Wrapper>
      <Field
        as={Attendees}
        options={{
          id: property,
          initialValue,
          onChange: (newValue) => updateExpense(field, expense.ID, { [property]: newValue }),
          rules: [
            {
              required: isRequired,
              message: "Required field",
            },
          ],
        }}
        item={{
          form,
        }}
        element={{
          canEdit,
          expense,
          isFieldUpdating,
          isRequired,
        }}
      />
    </Wrapper>
  );
};

AttendeesField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
  isFieldUpdating: PropTypes.bool,
};

export default AttendeesField;
