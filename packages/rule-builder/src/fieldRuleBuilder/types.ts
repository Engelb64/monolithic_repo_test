import type {
  Action,
  DescriptionFormat,
  IActionInputBase,
  IConditionInput,
  LogicalOperator,
} from "../types";

export type IFieldRuleInputAction = Partial<IActionInputBase<Action>>;

export type IFieldRuleGeneratorInput = {
  actions: IFieldRuleInputAction[];
  conditions: IConditionInput[];
  descriptionFormat: DescriptionFormat;
  fieldName: string;
  logicalOperator?: LogicalOperator;
};
