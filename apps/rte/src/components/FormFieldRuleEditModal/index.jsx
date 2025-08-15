import { useState } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Button, Form, Modal, Notifier } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import FormFieldRuleForm from "../FormFieldRuleForm";

const DeleteButton = styled(Button)`
  float: left;
`;

export const UPDATE_FORM_FIELD_RULE = gql`
  mutation updateFormFieldRule(
    $formID: ID!
    $fieldID: ID!
    $ruleID: ID!
    $createdDateTime: AWSDateTime!
    $injectusers: Boolean
    $input: FormFieldRuleInput!
  ) {
    updateFormFieldRule(
      formID: $formID
      fieldID: $fieldID
      ruleID: $ruleID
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

export const DELETE_FORM_FIELD_RULE = gql`
  mutation deleteFormFieldRule(
    $formID: ID!
    $fieldID: ID!
    $ruleID: ID!
    $createdDateTime: AWSDateTime!
    $injectusers: Boolean
  ) {
    deleteFormFieldRule(
      formID: $formID
      fieldID: $fieldID
      ruleID: $ruleID
      createdDateTime: $createdDateTime
      injectusers: $injectusers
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

const FormFieldRuleEditModal = ({
  form,
  rule,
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
  const [updateRule, { loading: isSaving }] = useMutation(UPDATE_FORM_FIELD_RULE);

  const [deleteRule, { loading: isDeleting }] = useMutation(DELETE_FORM_FIELD_RULE);

  const [isShowingConfirmDialog, setShowingConfirmDialog] = useState(false);

  expenseFields.forEach((item) => {
    item.field = item.property;
  });

  const handleSaveRule = async (updatedRule) => {
    try {
      await updateRule({
        variables: {
          formID,
          fieldID,
          ruleID: rule.ID,
          createdDateTime,
          injectusers: true,
          input: {
            ...updatedRule,
            conditions: updatedRule?.conditions?.map(JSON.stringify) ?? [],
          },
        },
      });

      onSaveComplete();
    } catch {
      Notifier.notification({
        type: "error",
        message: `Edit field rule`,
        description: `Failed to update field rule. Please try again.`,
      });
    }
  };

  const handleDeleteRule = async () => {
    try {
      await deleteRule({
        variables: {
          formID,
          fieldID,
          ruleID: rule.ID,
          createdDateTime,
          injectusers: true,
        },
      });

      onSaveComplete();
    } catch {
      Notifier.notification({
        type: "error",
        message: `Delete field rule`,
        description: `Failed to delete field rule. Please try again.`,
      });
    }
  };

  const getActions = () => [
    <DeleteButton
      id="delete-rule-btn"
      key="delete-rule-btn"
      type="danger"
      size="large"
      ghost
      onClick={() => setShowingConfirmDialog(true)}
    >
      Delete rule
    </DeleteButton>,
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
      Update
    </Button>,
  ];

  return (
    <>
      <Modal width="940px" visible title={`Edit ${description} field rule`} footer={null}>
        <FormFieldRuleForm
          form={form}
          ruleData={rule}
          actionButtons={getActions()}
          currencyCode={currencyCode}
          fieldName={description}
          property={property}
          isSaving={isSaving}
          expenseFields={expenseFields}
          context={context}
          onSave={handleSaveRule}
        />
      </Modal>
      <Modal
        visible={isShowingConfirmDialog}
        title="Delete rule?"
        okText="Delete rule"
        onOk={() => handleDeleteRule()}
        okButtonProps={{
          type: "danger",
          loading: isDeleting,
          "data-testid": "confirm-delete-rule-btn",
        }}
        onCancel={() => setShowingConfirmDialog(false)}
        cancelButtonProps={{ type: "cancel" }}
      >
        Deleting a rule may change how fields are shown the expense form. Are you sure you want to
        delete this rule?
      </Modal>
    </>
  );
};

FormFieldRuleEditModal.propTypes = {
  form: PropTypes.object,
  rule: PropTypes.object,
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

export default withAuthUser(Form.create({})(FormFieldRuleEditModal));
