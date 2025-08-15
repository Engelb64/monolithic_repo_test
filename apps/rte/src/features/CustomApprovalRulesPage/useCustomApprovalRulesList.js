import { useState } from "react";
import gql from "graphql-tag";
import { get, isArray, isEmpty, keyBy } from "lodash";
import { useLazyQuery } from "react-apollo";

import { ApprovalRuleType as RuleType } from "@core/rule-builder";

import useConditionBuilderContext from "../../common/useConditionBuilderContext";
import { getValidationNotesForRule } from "../../components/FieldBuilder";
import { EXPENSE_FIELD_FRAGMENT, POLICY_RULES } from "../../services/graphql/fragments";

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

const useCustomApprovalList = () => {
  const [customApprovalRules, setCustomApprovalRules] = useState(null);
  const [autoApprovalRules, setAutoApprovalRules] = useState(null);
  const [getPageContext, { data, loading: pageContextLoading, error, refetch, called }] =
    useLazyQuery(GET_PAGE_CONTEXT, {
      fetchPolicy: "network-only",
      notifyOnNetworkStatusChange: true,
      onCompleted: () => {
        const orderedRules = orderRules(data);
        const expenseFields = get(data, "expenseFields", []);
        const mappingFields = expenseFields.filter(({ useMultiSetMap }) => useMultiSetMap);
        const deletedFields = expenseFields.filter(({ isDeleted }) => isDeleted);

        const rulesWithReferencesWarnings = checkRulesReferences(
          orderedRules,
          mappingFields,
          deletedFields,
        );
        setAutoApprovalRules(data.autoApprovalRules);
        setCustomApprovalRules(rulesWithReferencesWarnings);
      },
    });

  const { loading: ruleBuilderContextLoading } = useConditionBuilderContext(
    "approvalRule",
    null,
    true,
  );

  const isLoading = pageContextLoading || ruleBuilderContextLoading;

  if (!ruleBuilderContextLoading && !called) {
    getPageContext();
  }

  const orderRules = (data) => {
    const rules = get(data, "customApprovalRules");
    const ruleOrder = get(data, "customApprovalRulesOrder.ruleIDs");
    const ruleMap = keyBy(rules, "ID");

    if (!ruleOrder || !rules) {
      return null;
    }

    return ruleOrder.map((ID) => ruleMap[ID]);
  };

  const checkRulesReferences = (rules, mappingFields, inactiveField) => {
    if (!isArray(rules) || isEmpty(rules)) {
      return rules;
    }
    // make groupping for deleted and mapping fields
    const mappingFieldsMap = keyBy(mappingFields, "property");
    const inactiveFieldsMap = keyBy(inactiveField, "property");
    return rules.map((rule) => {
      if (typeof rule.evaluation !== "object") {
        rule.evaluation = JSON.parse(get(rule, "evaluation", null));
      }
      rule.notes = getValidationNotesForRule(
        rule,
        mappingFieldsMap,
        inactiveFieldsMap,
        ({ evaluation }) => evaluation?.conditions,
      );

      return rule;
    });
  };

  return {
    isLoading,
    error,
    customApprovalRules,
    autoApprovalRules,
    setCustomApprovalRules,
    setAutoApprovalRules,
    refetch,
  };
};

export default useCustomApprovalList;
