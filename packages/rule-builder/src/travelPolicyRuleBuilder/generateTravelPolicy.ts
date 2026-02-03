import type { IConditionInput } from "../types";
import { TravelPolicyBuilder } from "./TravelPolicyBuilder";
import type { ITravelGeneratorInput, ITravelPolicy } from "./types";

const buildConditions = (ruleBuilder: TravelPolicyBuilder, conditions: IConditionInput[]): void => {
  conditions.forEach(({ field, fieldLabel, operator, value, valueLabel, isExclusion }) => {
    ruleBuilder.addCondition({
      property: { value: field, description: fieldLabel },
      operator,
      value: { value, description: valueLabel },
      isExclusion,
    });
  });
};

export const generateTravelPolicy = ({
  conditions,
  type,
}: ITravelGeneratorInput): ITravelPolicy => {
  const ruleBuilder = new TravelPolicyBuilder(type);
  buildConditions(ruleBuilder, conditions);

  return ruleBuilder.getRule();
};
