import gql from "graphql-tag";
import { get } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Button, Modal, Notifier } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import useConditionBuilderContext from "../../common/useConditionBuilderContext";
import API from "../../services/rest/api";
import ComponentError from "../ComponentError";
import CustomApprovalRuleForm from "../CustomApprovalRuleForm";

export const CREATE_POLICY_RULE = gql`
  mutation createPolicyRule($input: PolicyRuleInput) {
    createPolicyRule(input: $input) {
      ID
      description
      effectiveDateTime
      status
      type
    }
  }
`;

const CustomApprovalRulesCreateModal = ({ authUser, onSaveComplete, onCancel }) => {
  const {
    expenseFields: filteredExpenseFields,
    loading,
    error,
  } = useConditionBuilderContext("approvalRule");

  const currencyCode = get(authUser, "organization.currencyCode");

  const [createPolicyRule, { loading: isSaving }] = useMutation(CREATE_POLICY_RULE, {
    onCompleted: () => {
      Notifier.notification({
        type: "success",
        message: "New approval rule",
        description: "Approval rule created successfully.",
      });
      if (onSaveComplete) onSaveComplete();
    },
    onError: (err) => {
      Notifier.notification({
        type: "error",
        message: "New approval rule",
        description: "Failed to save approval rule. Please try again.",
      });
      API.logError(API.LogLevel.error, {
        message: "Error: createPolicyRule() failed to save approval rule.",
        details: { error: err },
      });
    },
  });

  const handleCreateRule = (rule) => {
    if (rule?.evaluation) {
      const {
        evaluation: { actions, conditions, ...evaluation },
      } = rule;
      const input = {
        ...rule,
        evaluation: {
          ...evaluation,
          actions: actions.map(JSON.stringify),
          conditions: conditions.map(JSON.stringify),
        },
      };
      createPolicyRule({ variables: { input } });
    }
  };

  const getActions = () => [
    <Button
      id="cancel-custom-approval-rule-btn"
      key="cancel-custom-approval-rule-btn"
      type="cancel"
      size="large"
      onClick={onCancel}
    >
      Cancel
    </Button>,
    <Button
      id="save-custom-approval-rule-btn"
      key="save-custom-approval-rule-btn"
      data-testid="save-custom-approval-rule-btn"
      type="primary"
      size="large"
      loading={isSaving}
      htmlType="submit"
    >
      Save
    </Button>,
  ];

  if (error) return <ComponentError size="large" />;

  return (
    <Modal width="940px" visible title="New approval rule" footer={null}>
      <CustomApprovalRuleForm
        currencyCode={currencyCode}
        data={{
          policyFields: filteredExpenseFields,
        }}
        loading={loading}
        onSave={handleCreateRule}
        onCancel={onCancel}
        getActions={getActions}
        isSaving={isSaving}
      />
    </Modal>
  );
};

CustomApprovalRulesCreateModal.propTypes = {
  authUser: PropTypes.object,
  onSaveComplete: PropTypes.func,
  onCancel: PropTypes.func,
};

export default withAuthUser(CustomApprovalRulesCreateModal);
