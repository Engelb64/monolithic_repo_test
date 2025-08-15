import { useState } from "react";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Alert, Form, Input, Modal } from "@core/ui-legacy";

import { SEND_BACK_EXPENSE } from "../../services/graphql/mutations";
import ReadOnlyField from "../ReadOnlyField";

const { TextArea } = Input;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const FormStyled = styled(Form)`
  .ant-form-item-label {
    label {
      font-weight: 700 !important;
    }
  }
`;

const ExpenseSendBackModal = ({ expenseID, spenderFullName, onClose, onCompleted, form }) => {
  const [hasError, setError] = useState(false);
  const [sendBackExpense, { loading }] = useMutation(SEND_BACK_EXPENSE);

  const handleExpenseSendBack = (e) => {
    e.preventDefault();
    if (hasError) setError(false);
    form.validateFields(async (err, values) => {
      if (err) return;
      const { comment } = values;
      try {
        await sendBackExpense({ variables: { id: expenseID, comment } });
        if (onCompleted) onCompleted();
      } catch {
        setError(true);
      }
    });
  };

  return (
    <Modal
      visible
      title="Send back"
      okText="Send back"
      onOk={handleExpenseSendBack}
      okButtonProps={{ type: "primary", loading }}
      onCancel={onClose}
      cancelButtonProps={{ type: "cancel" }}
    >
      <>
        {hasError && (
          <AlertStyled
            message="Oops! Something went wrong. Please try again."
            type="error"
            showIcon
          />
        )}
        <p>Send expense back up the approval chain for more info.</p>
        <FormStyled onSubmit={handleExpenseSendBack}>
          <ReadOnlyField label="Recipient" text={spenderFullName} />
          <Form.Field
            as={TextArea}
            options={{
              id: "comment",
              rules: [
                {
                  required: true,
                  message: "Enter a comment to send back expense.",
                },
                {
                  whitespace: true,
                  message: "Must enter a valid comment.",
                },
              ],
            }}
            item={{
              label: "Comment",
              form,
            }}
            element={{
              size: "large",
              autoSize: true,
              autoFocus: true,
              placeholder: "Include a note explaining why you are sending this expense back.",
            }}
          />
        </FormStyled>
      </>
    </Modal>
  );
};

ExpenseSendBackModal.propTypes = {
  expenseID: PropTypes.string.isRequired,
  spenderFullName: PropTypes.string,
  onClose: PropTypes.func,
  onCompleted: PropTypes.func,
  form: PropTypes.object.isRequired,
};

export default Form.create({})(ExpenseSendBackModal);
