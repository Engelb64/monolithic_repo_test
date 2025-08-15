import { ConditionOperator } from "@core/rule-builder";

export const includesFlagCondition = (flag: string) => {
  return {
    operator: ConditionOperator.INCLUDES,
    property: "toggles",
    value: flag,
  };
};

export const notIncludesFlagCondition = (flag: string) => {
  return {
    operator: ConditionOperator.NOTINCLUDES,
    property: "toggles",
    value: flag,
  };
};
