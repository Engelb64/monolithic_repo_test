import { cloneDeep, find, get, isArray, isObject } from "lodash";

import { LogicalOperator } from "@core/rule-builder";
import { convertToDollars, formatNumber } from "@core/ui-legacy/utils";

import { getSelectedItemByProps } from "./defaultFormFieldRule";
import { constructAction, constructCondition } from "./ruleConstructor";
import { isReceiptField, RECEIPT_VALUES } from "./rules";

export const updateUsersConditions = (rule, conditions) => {
  let clonedCondition = cloneDeep(conditions);
  if (clonedCondition.some((item) => item?.field === "userID")) {
    clonedCondition = clonedCondition.map((cond) => {
      const condition = cond;

      if (condition?.field !== "userID") {
        return condition;
      }

      if (condition?.value?.name) {
        condition.value = condition?.value?.ID;
        condition.valueLabel = condition?.valueLabel?.name || condition?.valueLabel?.fullName;
      }
      if (
        condition?.value?.length &&
        (condition?.value?.[0]?.name || condition?.value?.[0]?.fullName)
      ) {
        const usersIDs = [];
        const usersNames = [];
        condition?.value?.forEach((user) => {
          usersIDs.push(user.ID);
        });
        condition?.valueLabel?.forEach((user) => {
          usersNames.push(user.name || user.fullName);
        });
        condition.value = usersIDs;
        condition.valueLabel = usersNames;
      } else if (
        condition?.value?.length &&
        Array.isArray(condition?.value) &&
        condition?.valueLabel &&
        !condition?.value?.[0]?.name &&
        !condition?.value?.[0]?.fullName
      ) {
        const initRuleCondition = rule?.conditions?.find((el) => el.field === "userID");

        if (initRuleCondition) {
          const values = [];
          const valueLabels = [];
          const ruleValueLabels = Array.isArray(condition?.valueLabel)
            ? condition?.valueLabel
            : condition?.valueLabel?.split(",").map((lab) => lab.trim());
          const initValueLabels = Array.isArray(initRuleCondition?.valueLabel)
            ? initRuleCondition?.valueLabel
            : initRuleCondition?.valueLabel?.split(",").map((lab) => lab.trim()) || [];
          condition.value.forEach((item, idx) => {
            const foundCondValueIdx = initValueLabels.indexOf(item);

            if (foundCondValueIdx >= 0) {
              values.push(initRuleCondition?.value[foundCondValueIdx]);
              valueLabels.push(item);
            } else {
              values.push(item);
              valueLabels.push(ruleValueLabels[idx]);
            }
          });
          condition.value = values;
          condition.valueLabel = valueLabels;
        }
      }

      return condition;
    });
  }
  return clonedCondition;
};

export const processFieldRule = (rule, metaData) => {
  const fields = get(metaData, "fields", []);
  const context = get(metaData, "context", null);
  const transformActions = get(metaData, "transformActions", null);

  const getValueWithLabel = (property, value, valuesQuery) => {
    const isAmount = property === "amount";
    if (isAmount) {
      return {
        value,
        valueLabel: formatNumber({
          currencyCode: metaData.currencyCode,
          style: "currency",
          value: convertToDollars(value),
        }),
      };
    }

    if (property === "userID") {
      const isArrayValue = isArray(value);
      const isArrayOfObjects = isArrayValue && value.every((item) => isObject(item));

      if (isArrayOfObjects) {
        return {
          value: value.map((item) => item?.ID),
          valueLabel: value.map((item) => item?.fullName || item?.name),
        };
      }
      if (isObject(value)) {
        return {
          value: value?.ID,
          valueLabel: value?.fullName || value?.name,
        };
      }
    }

    if (isReceiptField(property)) {
      const receiptOpt = RECEIPT_VALUES.find((v) => v.ID === property);
      return {
        value: receiptOpt.ID,
        valueLabel: receiptOpt.name,
      };
    }

    if (!valuesQuery || !context || !value) {
      return {
        value,
        valueLabel: value,
      };
    }

    const updateValuesQuery = cloneDeep(valuesQuery);
    if (property === "expenseTypeID") {
      updateValuesQuery.queryDataField = "expenseTypes";
    }

    if (property === "costCenterID") {
      updateValuesQuery.queryDataField = "costCenters";
    }

    const { queryDataField, optionKey, optionValue } = updateValuesQuery;

    const list = get(context, queryDataField);
    const source = isArray(list) ? list : list?.items;

    if (!source) {
      return {
        value,
        valueLabel: value,
      };
    }

    const validValues = (isArray(value) ? value : [value])
      .map((v) => source.find((item) => item[optionKey] === v))
      .filter(Boolean);

    const validValue = validValues?.map((v) => v[optionKey]);

    return {
      value: isArray(value) ? validValue : validValue[0],
      valueLabel: validValues?.map((v) => v[optionValue]).join(", ") || "...",
    };
  };

  const conditions = [];
  const actions = [];
  const logicalOperator = rule?.if ? rule.if : LogicalOperator.All;

  const getDefaultTransformActions = (innerActions) => {
    if (!innerActions || innerActions.length === 0) return [];
    const onVisiblePropAction = innerActions.find((item) => item.property === "isVisible");
    const onRequiredPropAction = innerActions.find((item) => item.property === "isRequired");
    const selectedAction = getSelectedItemByProps(
      onVisiblePropAction?.value,
      onRequiredPropAction?.value,
    );

    const defaultTransformActions = [];

    if (onVisiblePropAction) {
      defaultTransformActions.push({
        field: onVisiblePropAction.property,
        value: onVisiblePropAction.value,
        valueLabel: selectedAction.properties[onVisiblePropAction.property].valueLabel,
      });
    }

    if (onRequiredPropAction) {
      defaultTransformActions.push({
        field: onRequiredPropAction.property,
        value: onRequiredPropAction.value,
        valueLabel: selectedAction.properties[onRequiredPropAction.property].valueLabel,
      });
    }

    return defaultTransformActions;
  };

  if (rule?.ID) {
    const transformedActions =
      typeof transformActions === "function"
        ? transformActions(rule.actions)
        : getDefaultTransformActions(rule.actions);
    transformedActions.forEach((item) => {
      actions.push(constructAction(item));
    });

    const allowableFields = new Set(fields.map(({ property }) => property));
    rule.conditions
      .filter(({ property }) => isReceiptField(property) || allowableFields.has(property))
      .forEach((cond) => {
        const { property, value } = cond;
        const resolvedProperty = isReceiptField(property) ? "receipt" : property;
        const { name, valuesQuery } = find(fields, {
          property: resolvedProperty,
        });
        const valueWithLabel = getValueWithLabel(property, value, valuesQuery);
        const field = constructCondition({
          field: resolvedProperty,
          fieldLabel: name,
          operator: cond.operator,
          ...valueWithLabel,
        });
        conditions.push(field);
      });
  }
  return {
    conditions,
    actions,
    logicalOperator,
  };
};
