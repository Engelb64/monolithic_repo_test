import { useMemo } from "react";
import gql from "graphql-tag";
import { get, includes, isArray, isFunction, isObject, keyBy } from "lodash";
import { useApolloClient, useMutation, useQuery } from "react-apollo";

import { EXPENSE_FIELD_FRAGMENT } from "../services/graphql/fragments";
import { FIELD_CAN_BE_USED_ON_VALUES } from "../utils/constants";
import { GET_RULE_ITEMS } from "./useFieldMappingRuleItems";

export const GET_RULE_CONTEXT = gql`
  query fieldMappingRuleContext($ruleID: ID!) {
    expenseFields {
      ...expenseField
      operators @client
      valuesQuery @client
    }
    policyRule(id: $ruleID) {
      ID
      evaluation
      isDeleted
      status
      type
    }
  }
  ${EXPENSE_FIELD_FRAGMENT}
`;

export const UPDATE_MAPPING_RULE = gql`
  mutation updatePolicyRule($id: ID!, $input: PolicyRuleInput!) {
    updatePolicyRule(id: $id, input: $input) {
      ID
    }
  }
`;

export const SAVE_RULE = gql`
  mutation saveRule($id: ID!, $input: PolicyRuleInput!) {
    validatePolicyRuleItems(id: $id) {
      ID
      hasInvalidRuleItems
    }
    updatePolicyRule(id: $id, input: $input) {
      ID
    }
  }
`;

const MAPPING_RULE_TYPE = "expenses.mapping.mappingConfiguration";

const useFieldMappingRule = (field, handlers) => {
  const { mappingRuleID } = field;

  const client = useApolloClient();

  const {
    data: mappingData = {},
    loading,
    networkStatus,
    error,
    refetch: refetchRuleCtx,
  } = useQuery(GET_RULE_CONTEXT, {
    skip: !mappingRuleID,
    variables: { ruleID: mappingRuleID },
    fetchPolicy: "cache-and-network",
    notifyOnNetworkStatusChange: true,
  });

  const [updateMappingRuleMutation, { loading: ruleUpdating }] = useMutation(UPDATE_MAPPING_RULE);

  const [saveRuleMutation, { loading: savingRule }] = useMutation(SAVE_RULE, {
    onCompleted: ({ validatePolicyRuleItems }) => {
      if (handlers?.handleSaveData) {
        handlers.handleSaveData(validatePolicyRuleItems.hasInvalidRuleItems);
      }
    },
  });

  const mappingRule = useMemo(() => {
    const { policyRule = {} } = mappingData || {};
    if (typeof policyRule?.evaluation !== "object") {
      policyRule.evaluation = JSON.parse(get(policyRule, "evaluation", null));
    }
    return policyRule;
  }, [mappingData]);

  const mappingRuleDefaultValue = useMemo(() => {
    const multiSetElasticAction = mappingRule?.evaluation?.actions?.find(
      (action) => action?.operator === "multiSetElastic",
    );
    return multiSetElasticAction?.defaultValue;
  }, [mappingRule]);

  const expenseFieldsForMapping = useMemo(
    () =>
      mappingData?.expenseFields?.filter(
        (item) =>
          !item.isDeleted &&
          !item.useMultiSetMap &&
          isArray(item.canBeUsedOn) &&
          includes(item.canBeUsedOn, FIELD_CAN_BE_USED_ON_VALUES.MappingConfiguration),
      ) ?? [],
    [mappingData],
  );

  const expenseFieldsMap = useMemo(
    () => keyBy(expenseFieldsForMapping, "property"),
    [expenseFieldsForMapping],
  );

  const columnExpenseFields = useMemo(() => {
    const actionWithColumns = mappingRule?.evaluation?.actions.find(
      (action) => action?.operator === "multiSetElastic",
    );
    return (
      actionWithColumns?.andSetValuesFrom
        ?.map((fieldProperty) => expenseFieldsMap[fieldProperty])
        ?.filter((column) => column) ?? null
    );
  }, [mappingRule, expenseFieldsMap]);

  const unusedExpenseFields = useMemo(
    () =>
      expenseFieldsForMapping?.filter(
        ({ property }) => !columnExpenseFields?.some((used) => used.property === property),
      ),
    [expenseFieldsForMapping, columnExpenseFields],
  );

  const updateMappingRuleEvaluation = async (evaluationUpdates) => {
    await updateMappingRuleMutation({
      variables: {
        id: mappingRuleID,
        input: {
          evaluation: {
            ...evaluationUpdates,
            actions: evaluationUpdates.actions.map(JSON.stringify),
            conditions: evaluationUpdates.conditions.map(JSON.stringify),
          },
          type: MAPPING_RULE_TYPE,
        },
      },
      refetchQueries: [
        {
          query: GET_RULE_ITEMS,
          variables: { ruleID: mappingRuleID },
        },
      ],
    });
    updateRuleContextCache((context) => {
      const policyRule = get(context, "policyRule", {});
      return {
        policyRule: {
          ...policyRule,
          evaluation: JSON.stringify(evaluationUpdates),
        },
      };
    });
  };

  const updateRuleContextCache = (getUpdatesFunc) => {
    if (isFunction(getUpdatesFunc)) {
      const cachedRuleContext = client.readQuery({
        query: GET_RULE_CONTEXT,
        variables: { ruleID: mappingRuleID },
      });
      const updates = getUpdatesFunc(cachedRuleContext);
      if (isObject(updates)) {
        client.writeQuery({
          query: GET_RULE_CONTEXT,
          variables: { ruleID: mappingRuleID },
          data: {
            ...cachedRuleContext,
            ...updates,
          },
        });
      }
    } else {
      throw new Error("getUpdatesFunc must be a function.");
    }
  };

  const getUpdatesDefaultValue = (value) => {
    const updatedEvaluation = { ...mappingRule.evaluation };
    const actionToUpdate = updatedEvaluation.actions?.find(
      (action) => action?.operator === "multiSetElastic",
    );
    if (actionToUpdate) {
      actionToUpdate.defaultValue = value;
    }
    return {
      evaluation: {
        ...updatedEvaluation,
        actions: updatedEvaluation.actions.map(JSON.stringify),
        conditions: updatedEvaluation.conditions.map(JSON.stringify),
      },
      type: MAPPING_RULE_TYPE,
    };
  };

  const changeColumnField = async (index, fieldProperty) => {
    const updatedEvaluation = { ...mappingRule.evaluation };
    const actionToUpdate = updatedEvaluation.actions?.find(
      (action) => action?.operator === "multiSetElastic",
    );
    if (actionToUpdate) {
      if (!isArray(actionToUpdate.andSetValuesFrom)) {
        actionToUpdate.andSetValuesFrom = [];
      }
      actionToUpdate.andSetValuesFrom[index] = fieldProperty;
    }
    await updateMappingRuleEvaluation(updatedEvaluation);
  };

  const deleteColumnField = async (index) => {
    const updatedEvaluation = { ...mappingRule.evaluation };
    const actionToUpdate = updatedEvaluation.actions?.find(
      (action) => action?.operator === "multiSetElastic",
    );
    if (
      actionToUpdate &&
      isArray(actionToUpdate.andSetValuesFrom) &&
      Number.isInteger(index) &&
      index >= 0 &&
      index < actionToUpdate.andSetValuesFrom.length
    ) {
      actionToUpdate.andSetValuesFrom.splice(index, 1);
    }
    await updateMappingRuleEvaluation(updatedEvaluation);
  };

  const saveRule = async (formValues) => {
    const { defaultValue } = formValues;
    const updates = getUpdatesDefaultValue(defaultValue);
    await saveRuleMutation({
      variables: {
        id: mappingRuleID,
        input: updates,
      },
      refetchQueries: [
        {
          query: GET_RULE_ITEMS,
          variables: { ruleID: mappingRuleID },
        },
      ],
      awaitRefetchQueries: true,
    });
  };

  return {
    loading,
    updating: savingRule || ruleUpdating || networkStatus === 3 || networkStatus === 4, // fetchMore = 3, refetch = 4,
    error,
    mappingRule,
    mappingRuleDefaultValue,
    expenseFieldsMap,
    columnExpenseFields,
    unusedExpenseFields,
    changeColumnField,
    deleteColumnField,
    saveRule,
    refetchRuleCtx,
  };
};

export default useFieldMappingRule;
