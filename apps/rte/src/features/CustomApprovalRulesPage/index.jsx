import { useCallback, useState } from "react";
import gql from "graphql-tag";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { ApprovalRuleType as RuleType } from "@core/rule-builder";
import { Button } from "@core/ui";
import { Divider, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ComponentError from "../../components/ComponentError";
import CustomApprovalRulesCreateModal from "../../components/CustomApprovalRulesCreateModal";
import CustomApprovalRulesEditModal from "../../components/CustomApprovalRulesEditModal";
import InsufficientPermissionLevelTooltip from "../../components/InsufficientPermissionLevelTooltip";
import Link from "../../components/Link";
import PageTitle from "../../components/PageTitle";
import Section from "../../components/Section";
import { EXPENSE_FIELD_FRAGMENT, POLICY_RULES } from "../../services/graphql/fragments";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import { USERS } from "../../utils/routes";
import CustomApprovalRulesList from "./CustomApprovalRulesList";
import DeleteRuleModal from "./DeleteRuleModal";
import useCustomApprovalList from "./useCustomApprovalRulesList";

const InfoWrapper = styled.div`
  max-width: 40.625rem;
`;

const InfoContent = styled.p`
  color: ${Colors.monumental};
`;

const InfoEmphasis = styled.b`
  color: ${Colors.midnight};
`;

const DividerStyled = styled(Divider)`
  margin-top: 1rem !important;
`;

export const GET_PAGE_CONTEXT = gql`
  query getPageContext {
    customApprovalRulesOrder: policyRuleOrder(type: "${RuleType.Custom}") {
      ruleIDs
    }
    customApprovalRules: policyRules(type: "${RuleType.Custom}", injectusers: true) {
      ...CustomApprovalRulesListFragment
    }
    autoApprovalRules: policyRules(type: "${RuleType.AutoApprove}", injectusers: true) {
        ...CustomApprovalRulesListFragment
    }
    expenseFields {
      ...expenseField
    }
  }
  ${POLICY_RULES}
  ${EXPENSE_FIELD_FRAGMENT}
`;

const CustomApprovalRulesPage = () => {
  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.rules.admin],
  });

  const canViewUsers = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.users.read],
  });

  const [editableRule, setEditableRule] = useState(null);
  const [deletableRule, setDeletableRule] = useState(null);
  const [isCreateApprovalRule, setIsCreateApprovalRule] = useState(false);

  const {
    isLoading,
    error,
    refetch,
    customApprovalRules,
    autoApprovalRules,
    setCustomApprovalRules,
    setAutoApprovalRules,
  } = useCustomApprovalList();

  const removeRuleFromCache = useCallback(
    (cache, ruleID) => {
      const result = cache.readQuery({
        query: GET_PAGE_CONTEXT,
      });
      const updatedData = {};
      if (deletableRule.type === RuleType.AutoApprove) {
        updatedData.autoApprovalRules = result.autoApprovalRules.filter(({ ID }) => ID !== ruleID);
        setAutoApprovalRules((prev) => prev.filter(({ ID }) => ID !== ruleID));
      } else {
        updatedData.customApprovalRules = result.customApprovalRules.filter(
          ({ ID }) => ID !== ruleID,
        );
        updatedData.customApprovalRulesOrder = {
          ruleIDs: result.customApprovalRulesOrder.ruleIDs.filter((ID) => ID !== ruleID),
          __typename: "RuleOrder",
        };

        setCustomApprovalRules((prev) => prev.filter(({ ID }) => ID !== ruleID));
      }

      cache.writeQuery({
        query: GET_PAGE_CONTEXT,
        data: {
          ...result,
          ...updatedData,
        },
      });
      setDeletableRule(null);
      setEditableRule(null);
    },
    [deletableRule, setCustomApprovalRules, setAutoApprovalRules],
  );

  const handleEditRule = useCallback((ID, type) => setEditableRule({ ID, type }), []);

  const handleRuleUpdateComplete = async () => {
    await refetch();
    setEditableRule(null);
  };

  const handleRemoveRule = useCallback((ID, type) => setDeletableRule({ ID, type }), []);

  const handleAddRule = async () => {
    await refetch();
    setIsCreateApprovalRule(false);
  };

  const getActions = useCallback(() => {
    const actions = [];
    const createCustomApprovalRuleBtn = (
      <InsufficientPermissionLevelTooltip omit={hasAdminAccess}>
        <Button
          id="create-custom-approval-rule-btn"
          key="create-custom-approval-rule-btn"
          text="New approval rule"
          iconName="Plus"
          iconPosition="left"
          size="large"
          disabled={!hasAdminAccess}
          onClick={() => setIsCreateApprovalRule(true)}
          type="button"
        />
      </InsufficientPermissionLevelTooltip>
    );

    actions.push(createCustomApprovalRuleBtn);
    return actions;
  }, [hasAdminAccess]);

  const renderCustomApprovalFooter = () => (
    <>
      If an expense does not trigger any of the above rules, it will be routed to the Default
      Approver
      {canViewUsers && (
        <span>
          {" "}
          set on the <Link to={USERS}>Users</Link> page
        </span>
      )}
      .
      <DividerStyled />
    </>
  );

  const renderInfo = () => (
    <InfoWrapper>
      <InfoContent>
        Create and edit custom approval rules to tell Center how to route expenses for approval.{" "}
        <InfoEmphasis>Only one rule can be applied per expense.</InfoEmphasis> Reorder your custom
        approval routing rules to change priority. The rule with the highest priority will always be
        evaluated first.
        <br />
        Auto-approval rules will take higher priority than custom approval routing rules.
      </InfoContent>
      <InfoContent>
        If an expense does not trigger a custom rule, it will be routed to the Default Approver
        {canViewUsers && (
          <span>
            {" "}
            set on the <Link to={USERS}>Users</Link> page
          </span>
        )}
        .
      </InfoContent>
    </InfoWrapper>
  );

  const renderDeleteModal = () =>
    deletableRule !== null && (
      <DeleteRuleModal
        ruleID={deletableRule.ID}
        onClose={() => setDeletableRule(null)}
        onRemoveRule={removeRuleFromCache}
      />
    );

  const renderPageContent = () => {
    if (error) return <ComponentError size="large" />;
    return (
      <Spin spinning={isLoading} bordered>
        {!isLoading && autoApprovalRules?.length > 0 && (
          <CustomApprovalRulesList
            title="Auto-approvals"
            type={RuleType.AutoApprove}
            data={autoApprovalRules}
            refetch={refetch}
            onRemoveRule={handleRemoveRule}
            onEditRule={handleEditRule}
          />
        )}

        <CustomApprovalRulesList
          title="Custom approvals routing"
          type={RuleType.Custom}
          emptyDataMsg="No custom approval rules yet"
          data={customApprovalRules}
          footerContent={renderCustomApprovalFooter()}
          refetch={refetch}
          onRemoveRule={handleRemoveRule}
          onReorderRule={setCustomApprovalRules}
          onEditRule={handleEditRule}
        />
      </Spin>
    );
  };

  const renderCreateRuleDialog = () =>
    isCreateApprovalRule && (
      <CustomApprovalRulesCreateModal
        onCancel={() => setIsCreateApprovalRule(false)}
        onSaveComplete={handleAddRule}
      />
    );

  const renderEditRuleDialog = () =>
    editableRule && (
      <CustomApprovalRulesEditModal
        id={editableRule.ID}
        type={editableRule.type}
        onSaveComplete={handleRuleUpdateComplete}
        onRemoveRule={handleRemoveRule}
        onCancel={() => setEditableRule(null)}
      />
    );

  return (
    <>
      <PageTitle actions={getActions()}>Approval Rules</PageTitle>
      <Section>{renderInfo()}</Section>
      {renderPageContent()}
      {renderDeleteModal()}
      {renderCreateRuleDialog()}
      {renderEditRuleDialog()}
    </>
  );
};

export default CustomApprovalRulesPage;
