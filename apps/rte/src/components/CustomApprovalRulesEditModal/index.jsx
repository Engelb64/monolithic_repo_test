import gql from "graphql-tag";
import { get } from "lodash";
import PropTypes from "prop-types";
import { useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Button, Modal, Notifier, Skeleton } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import useConditionBuilderContext from "../../common/useConditionBuilderContext";
import API from "../../services/rest/api";
import ComponentError from "../ComponentError";
import CustomApprovalRuleForm from "../CustomApprovalRuleForm";
import skeletonProps from "../CustomApprovalRuleForm/skeleton";

export const GET_APPROVAL_RULE = gql`
  query ($ID: ID!, $injectusers: Boolean) {
    policyRule(id: $ID, injectusers: $injectusers) {
      ID
      createdDateTime
      creator
      description
      effectiveDateTime
      endDateTime
      evaluation
      isDeleted
      orgID
      status
      type
      uiRepresenation
      updatedDateTime
    }
  }
`;

export const UPDATE_POLICY_RULE = gql`
  mutation updatePolicyRule($id: ID!, $input: PolicyRuleInput!) {
    updatePolicyRule(id: $id, input: $input) {
      ID
    }
  }
`;

const SkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

const DeleteButton = styled(Button)`
  float: left;
`;

const CustomApprovalRulesEditModal = ({
  id,
  type,
  authUser,
  onSaveComplete,
  onRemoveRule,
  onCancel,
}) => {
  const currencyCode = get(authUser, "organization.currencyCode");
  const [updatePolicyRule, { loading: isSaving }] = useMutation(UPDATE_POLICY_RULE, {
    onCompleted: (res) => {
      Notifier.notification({
        type: "success",
        message: "Edit approval rule",
        description: "Approval rule edited successfully.",
      });
      if (onSaveComplete) onSaveComplete(res);
    },
    onError: (err) => {
      Notifier.notification({
        type: "error",
        message: "Edit approval rule",
        description: "Failed to save approval rule. Please try again.",
      });
      API.logError(API.LogLevel.error, {
        message: "Error: updatePolicyRule() failed to save approval rule.",
        details: { error: err },
      });
    },
  });
  const { data, loading, error } = useQuery(GET_APPROVAL_RULE, {
    variables: {
      ID: id,
      injectusers: true,
    },
    fetchPolicy: "network-only",
  });

  const {
    expenseFields: filteredExpenseFields,
    loading: pageCtxLoading,
    context = {},
  } = useConditionBuilderContext("approvalRule", null, true);

  const { policyRule = {} } = data || {};

  if (typeof policyRule.evaluation !== "object") {
    policyRule.evaluation = JSON.parse(get(policyRule, "evaluation", null));
  }

  const handleEdit = (rule) => {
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
      updatePolicyRule({
        variables: { id, input },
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
      onClick={() => onRemoveRule(id, type)}
    >
      Delete rule
    </DeleteButton>,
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
      Update
    </Button>,
  ];

  if (error) {
    return <ComponentError size="large" />;
  }

  return (
    <Modal width="940px" visible title="Edit approval rule" footer={null}>
      {loading || pageCtxLoading ? (
        <SkeletonStyled loading={loading || pageCtxLoading} active paragraph={skeletonProps} />
      ) : (
        <CustomApprovalRuleForm
          currencyCode={currencyCode}
          data={{
            policyFields: filteredExpenseFields,
            context,
          }}
          loading={loading || pageCtxLoading}
          ruleData={policyRule}
          onSave={handleEdit}
          isSaving={isSaving}
          onCancel={onCancel}
          getActions={getActions}
        />
      )}
    </Modal>
  );
};

CustomApprovalRulesEditModal.propTypes = {
  id: PropTypes.string,
  type: PropTypes.string,
  authUser: PropTypes.object,
  onSaveComplete: PropTypes.func,
  onRemoveRule: PropTypes.func,
  onCancel: PropTypes.func,
};

export default withAuthUser(CustomApprovalRulesEditModal);
