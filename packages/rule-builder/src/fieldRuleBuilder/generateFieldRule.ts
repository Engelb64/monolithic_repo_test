import { DescriptionFormat, type IBaseRule, type IConditionInput } from "../types";
import { FieldRuleBuilder } from "./FieldRuleBuilder";
import type { IFieldRuleGeneratorInput, IFieldRuleInputAction } from "./types";

const buildConditions = (ruleBuilder: FieldRuleBuilder, conditions: IConditionInput[]): void => {
  conditions.forEach(({ field, fieldLabel, operator, value, valueLabel }) => {
    ruleBuilder.addCondition({
      property: { value: field, description: fieldLabel },
      operator,
      value: {
        value,
        description: valueLabel,
      },
    });
  });
};

const buildActions = (
  ruleBuilder: FieldRuleBuilder,
  actions: IFieldRuleInputAction[] = [],
): void => {
  ruleBuilder.addFieldRuleActions(actions);
};

export const generateFieldRule = ({
  actions,
  conditions,
  logicalOperator,
  fieldName,
  descriptionFormat = DescriptionFormat.ConditionBeforeAction,
}: IFieldRuleGeneratorInput): IBaseRule<null> => {
  const ruleBuilder = new FieldRuleBuilder();
  if (logicalOperator) {
    ruleBuilder.setLogicalOperator(logicalOperator);
  }
  ruleBuilder.setFieldName(fieldName);
  buildConditions(ruleBuilder, conditions);
  buildActions(ruleBuilder, actions);

  return ruleBuilder.getRule(descriptionFormat);
};
