import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Button, Form, Modal, Notifier } from "@core/ui-legacy";

import FormFieldRuleForm from "../FormFieldRuleForm";

export const ADD_FORM_FIELD_RULE = gql`
  mutation addFormFieldRule(
    $id: ID!
    $fieldID: ID!
    $createdDateTime: AWSDateTime!
    $injectusers: Boolean
    $input: FormFieldRuleInput!
  ) {
    addFormFieldRule(
      id: $id
      fieldID: $fieldID
      createdDateTime: $createdDateTime
      injectusers: $injectusers
      input: $input
    ) {
      ID
      createdDateTime
      fields {
        ID
        rules
      }
    }
  }
`;

const FormFieldRuleCreateModal = ({
  form,
  currencyCode,
  formID,
  fieldID,
  expenseFields,
  context,
  createdDateTime,
  description,
  property,
  onSaveComplete,
  onCancel,
}) => {
  const [addRule, { loading: isSaving }] = useMutation(ADD_FORM_FIELD_RULE);

  expenseFields.forEach((item) => {
    item.field = item.property;
  });

  const handleSaveData = async (newRule) => {
    try {
      await addRule({
        variables: {
          id: formID,
          fieldID,
          createdDateTime,
          injectusers: true,
          input: {
            ...newRule,
            conditions: newRule?.conditions?.map(JSON.stringify) ?? [],
          },
        },
      });

      onSaveComplete();
    } catch {
      Notifier.notification({
        type: "error",
        message: `Add field rule`,
        description: `Failed to add field rule. Please try again.`,
      });
    }
  };

  const getActions = () => [
    <Button
      id="cancel-rule-btn"
      key="cancel-rule-btn"
      type="cancel"
      size="large"
      onClick={onCancel}
    >
      Cancel
    </Button>,
    <Button
      id="save-rule-btn"
      key="save-rule-btn"
      data-testid="save-rule-btn"
      type="primary"
      size="large"
      loading={isSaving}
      htmlType="submit"
    >
      Add
    </Button>,
  ];

  return (
    <Modal width="940px" visible title={`New ${description} field rule`} footer={null}>
      <FormFieldRuleForm
        form={form}
        actionButtons={getActions()}
        currencyCode={currencyCode}
        fieldName={description}
        property={property}
        isSaving={isSaving}
        expenseFields={expenseFields}
        context={context}
        onSave={handleSaveData}
      />
    </Modal>
  );
};

FormFieldRuleCreateModal.propTypes = {
  form: PropTypes.object,
  currencyCode: PropTypes.string,
  formID: PropTypes.string,
  fieldID: PropTypes.string,
  createdDateTime: PropTypes.string,
  expenseFields: PropTypes.array,
  context: PropTypes.object,
  description: PropTypes.string,
  property: PropTypes.string,
  onSaveComplete: PropTypes.func,
  onCancel: PropTypes.func,
};

export default Form.create({})(FormFieldRuleCreateModal);
