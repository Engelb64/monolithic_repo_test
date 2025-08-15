import { useState } from "react";
import { findIndex, remove } from "lodash";

const useRuleState = (processedRule, constructCondition, constructAction) => {
  const [conditions, setConditions] = useState(processedRule.conditions);
  const [exclusions, setExclusions] = useState(processedRule.exclusions);
  const [actions, setActions] = useState(processedRule.actions);
  const [type, setType] = useState(processedRule.type);
  const [logicalOperator, setLogicalOperator] = useState(processedRule.logicalOperator);

  const handleUpsert = (item, collection, cb) => {
    const idx = findIndex(collection, { ID: item.ID });
    if (idx < 0) {
      // Add item
      cb([...collection, item]);
    } else {
      // Update item
      const newCollection = [...collection];
      newCollection[idx] = item;
      cb(newCollection);
    }
  };

  const handleRemove = (ID, collection, cb) => {
    const newCollection = [...collection];
    remove(newCollection, { ID });
    cb(newCollection);
  };

  const handleUpsertCondition = (condition) => {
    handleUpsert(constructCondition(condition), conditions, setConditions);
  };

  const handleRemoveCondition = (ID) => {
    handleRemove(ID, conditions, setConditions);
  };

  const handleUpsertExclusion = (exclusion) => {
    handleUpsert(constructCondition(exclusion), exclusions, setExclusions);
  };

  const handleRemoveExclusion = (ID) => {
    handleRemove(ID, exclusions, setExclusions);
  };

  const handleUpsertAction = (action) => {
    handleUpsert(constructAction(action), actions, setActions);
  };

  const handleRemoveAction = (ID) => {
    handleRemove(ID, actions, setActions);
  };

  const handleChangeRuleType = (ruleType) => {
    setActions([]);
    setType(ruleType);
  };

  const handleSetActions = (values) => {
    setActions(values);
  };

  return {
    conditions,
    exclusions,
    actions,
    type,
    logicalOperator,
    onUpsertCondition: handleUpsertCondition,
    onRemoveCondition: handleRemoveCondition,
    onUpsertExclusion: handleUpsertExclusion,
    onRemoveExclusion: handleRemoveExclusion,
    onUpsertAction: handleUpsertAction,
    onRemoveAction: handleRemoveAction,
    onSetRuleType: handleChangeRuleType,
    onSetActions: handleSetActions,
    onSetLogicalOperator: setLogicalOperator,
  };
};

export default useRuleState;
