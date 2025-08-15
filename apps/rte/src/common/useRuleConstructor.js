import { useMemo, useState } from "react";
import { cloneDeep, get } from "lodash";
import { useQuery } from "react-apollo";

import { generateApprovalRule as generateRule } from "@core/rule-builder";

import { GET_COST_CENTERS_WITH_PREFIX } from "../services/graphql/queries";
import { updateUsersConditions } from "../utils/fieldRules";
import { constructAction, constructCondition, flipOperator, processRule } from "../utils/rules";
import { GET_EXPENSE_TYPE_FIELD_VALUES } from "./useExpenseTypes";
import useRuleState from "./useRuleState";

const useRuleConstructor = (rule, metaData) => {
  const omitProperties = get(metaData, "omitProperties", []);
  const transformActions = get(metaData, "transformActions", null);

  const expenseTypeField = useMemo(
    () => metaData.fields?.find((item) => item.field === "expenseTypeID"),
    [metaData.fields],
  );

  const { data: expenseTypesData } = useQuery(GET_EXPENSE_TYPE_FIELD_VALUES, {
    variables: {
      fieldID: expenseTypeField?.ID,
      showDeleted: false,
    },
    fetchPolicy: "cache-and-network",
  });

  const { data: costCentersData } = useQuery(GET_COST_CENTERS_WITH_PREFIX, {
    variables: { limit: -1 },
    fetchPolicy: "cache-and-network",
  });

  // rule only needs to get processed when initialized
  const processedRule = useMemo(
    () => processRule(rule, metaData, constructCondition, constructAction),
    [rule, metaData],
  );

  const ruleState = useRuleState(processedRule, constructCondition, constructAction);

  const [startDateTime, setStartDateTime] = useState(processedRule.startDateTime);
  const [endDateTime, setEndDateTime] = useState(processedRule.endDateTime);

  const constructRule = () => {
    let clonedCondition = cloneDeep(ruleState.conditions);
    if (expenseTypesData) {
      clonedCondition.forEach((cond) => {
        if (cond.field === "expenseTypeID" && cond.value) {
          const expenseTypeFieldValues = expenseTypesData.expenseFieldValues.items.find(
            (item) => item.ID === cond.value,
          );
          if (expenseTypeFieldValues) {
            cond.valueLabel = expenseTypeFieldValues.name;
          }
        }
      });
    }
    if (costCentersData) {
      clonedCondition = clonedCondition.map((cond) => {
        if (cond.field === "costCenterID" && cond.value) {
          const values = costCentersData.items?.find((item) => item.ID === cond.value);
          if (values) {
            return { ...cond, valueLabel: values.name };
          }
        }
        return cond;
      });
    }

    const receiptCond = clonedCondition.find((cond) => cond.field === "receipt");

    if (receiptCond) {
      receiptCond.field = receiptCond.value;
      receiptCond.value = true;
    }

    const resConditions = updateUsersConditions(processedRule, [
      ...clonedCondition,
      ...ruleState.exclusions.map((cond) => flipOperator(cond)),
    ]);

    const generatedRule = generateRule({
      type: ruleState.type,
      actions: transformActions ? transformActions(ruleState.actions) : ruleState.actions,
      conditions: resConditions,
      logicalOperator: ruleState.logicalOperator,
      effectiveDateTime: startDateTime ? startDateTime.format() : null,
      endDateTime: endDateTime ? endDateTime.format() : null,
    });

    if (Array.isArray(omitProperties)) {
      omitProperties.forEach((p) => delete generatedRule[p]);
    }

    return generatedRule;
  };

  return {
    ...ruleState,
    conditions: updateUsersConditions(rule, ruleState.conditions),
    startDateTime,
    endDateTime,
    constructedRule: constructRule(),
    onSetStartDateTime: setStartDateTime,
    onSetEndDateTime: setEndDateTime,
  };
};

export default useRuleConstructor;
