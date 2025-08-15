import { useCallback, useMemo } from "react";
import { cloneDeep, get } from "lodash";

import { DescriptionFormat, generateFieldRule } from "@core/rule-builder";
import { generateRandomString } from "@core/ui-legacy/utils";

import { processFieldRule, updateUsersConditions } from "../utils/fieldRules";
import useRuleState from "./useRuleState";

const useFieldRuleConstructor = (
  rule,
  metaData,
  fieldName,
  descriptionFormat = DescriptionFormat.ConditionBeforeAction,
) => {
  const transformActions = get(metaData, "transformActions", null);

  const constructCondition = useCallback((condition = {}) => {
    const ID = condition.ID || generateRandomString("visibilityRule");
    const newCondition = {
      ID,
      operator: null,
      value: null,
      ...condition,
    };
    return newCondition;
  }, []);

  const constructAction = useCallback((action = {}) => {
    const ID = action.ID || generateRandomString("ruleAction");
    return { ID, ...action };
  }, []);

  // rule only needs to get processed when initialized
  const processedRule = useMemo(() => processFieldRule(rule, metaData), [rule, metaData]);
  const ruleState = useRuleState(processedRule, constructCondition, constructAction);

  const constructRule = () => {
    let clonedCondition = cloneDeep(ruleState.conditions);
    const receiptCond = clonedCondition.find((cond) => cond?.field === "receipt");
    if (receiptCond) {
      receiptCond.field = receiptCond.value;
      receiptCond.value = true;
    }
    clonedCondition = updateUsersConditions(processedRule, clonedCondition);
    return generateFieldRule({
      actions: transformActions ? transformActions(ruleState.actions) : ruleState.actions,
      conditions: clonedCondition,
      logicalOperator: ruleState.logicalOperator,
      fieldName,
      descriptionFormat,
    });
  };

  return {
    ...ruleState,
    conditions: updateUsersConditions(processedRule, ruleState.conditions),
    constructedRule: constructRule(),
  };
};

export default useFieldRuleConstructor;
