import { useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Alert, Form, Input, Modal, Notifier } from "@core/ui-legacy";

import API from "../../services/rest/api";
import { EMAIL_REMINDER_TYPES } from "../../utils/constants";

const { TextArea } = Input;

const { delinquent, pendingApproval, unsubmitted } = EMAIL_REMINDER_TYPES;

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

const EmailReminderModal = ({ form, onClose, reminderType, searchBarFilter }) => {
  const [loading, setLoading] = useState(false);
  const [hasError, setHasError] = useState(false);

  const title = "Send reminders";
  let instructions = null;
  let placeholder = null;
  let successMessage = null;

  switch (reminderType) {
    case unsubmitted:
      instructions = "Send reminder emails to all users with unsubmitted expenses.";
      successMessage = "Email reminders will be sent to all users with unsubmitted expenses.";
      placeholder =
        "Add a message to encourage users to submit their expenses and help you close the books.";
      break;
    case delinquent:
      instructions = "Send reminder emails to all users with delinquent unsubmitted expenses.";
      successMessage =
        "Email reminders will be sent to all users with delinquent unsubmitted expenses.";
      placeholder =
        "Add a message to encourage users to submit their expenses and help you close the books.";
      break;
    case pendingApproval:
      instructions = "Send reminder emails to all reviewers with un-reviewed expenses.";
      successMessage = "Email reminders will be sent to all reviewers with un-reviewed expenses.";
      placeholder = "Add a message for the reviewers.";
      break;
    default:
      break;
  }

  const handleSubmitEmailReminder = (e) => {
    e.preventDefault();
    form.validateFields(async (err, values) => {
      if (!err) {
        const { customMessage } = values;
        setHasError(false);
        setLoading(true);
        API.sendReminderEmails(reminderType, customMessage, searchBarFilter)
          .then(() => {
            Notifier.notification({
              type: "success",
              message: "Reminders sending",
              description: successMessage,
            });
            onClose();
          })
          .catch(() => {
            setHasError(true);
          })
          .finally(() => {
            setLoading(false);
          });
      }
    });
  };

  return (
    <Modal
      visible
      title={title}
      okText="Send reminders"
      onOk={handleSubmitEmailReminder}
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
        <p>{instructions}</p>
        <FormStyled hideRequiredMark>
          <Form.Field
            as={TextArea}
            options={{
              id: "customMessage",
              rules: [
                {
                  required: true,
                  message: "Enter a message to send email reminders.",
                },
              ],
            }}
            item={{
              label: "Add a Message",
              form,
            }}
            element={{
              size: "large",
              autoSize: true,
              autoFocus: true,
              placeholder,
            }}
          />
        </FormStyled>
      </>
    </Modal>
  );
};

EmailReminderModal.propTypes = {
  form: PropTypes.object.isRequired,
  onClose: PropTypes.func,
  reminderType: PropTypes.string.isRequired,
  searchBarFilter: PropTypes.string,
};

export default Form.create({})(EmailReminderModal);
