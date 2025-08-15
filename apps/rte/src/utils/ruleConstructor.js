import { generateRandomString } from "@core/ui-legacy/utils";

export const extendEntityById = (entity, prefixID = "") => {
  const ID = entity.ID || generateRandomString(prefixID);

  return {
    ID,
    ...entity,
  };
};

export const constructCondition = (condition = {}) => {
  const extendedCondition = extendEntityById(condition, "visibilityRule");
  return {
    operator: null,
    value: null,
    ...extendedCondition,
  };
};

export const constructAction = (action = {}) => extendEntityById(action, "ruleAction");
