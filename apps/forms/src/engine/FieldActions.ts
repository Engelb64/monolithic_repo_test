import _ from "lodash";

import type { IContext } from "@core/common";

import type { IEvaluatedFormField, IExpense } from "../Types";

const allActions: IFieldAction[] = [];

export type IFieldAction = {
  ID: string;
  execute: ({
    entity,
    actions,
    ctx,
    expense,
  }: {
    actions: any[];
    ctx: IContext;
    entity: IEvaluatedFormField;
    expense?: IExpense;
  }) => void;
  getText: (action: any) => string;
  text: string;
};

export class FieldActions {
  static execute({
    entity,
    actions,
    ctx,
    expense,
  }: {
    actions: any[];
    ctx: IContext;
    entity: IEvaluatedFormField;
    expense?: IExpense;
  }) {
    for (const action of actions) {
      const fn: IFieldAction | undefined = FieldActions.getMatchingAction(action);

      if (fn) {
        expense
          ? fn.execute({ entity, actions: action, ctx, expense })
          : fn.execute({ entity, actions: action, ctx });
      } else throw new Error(`"${action.ID}" is an invalid action ID.`);
    }
  }

  // static getAll(): Array<IFieldAction> {
  // 	let results = [];
  // 	allActions.forEach(action => { results.push({ ID: action.ID, label: action.text }); });
  // 	return results;
  // }

  static getMatchingAction(actionMetadata): IFieldAction | undefined {
    return _.find(allActions, (item) => {
      return item.ID === actionMetadata.operator;
    });
  }

  static register(action: IFieldAction) {
    const match = _.find(allActions, (item) => {
      return item.ID === action.ID;
    });
    if (!match) allActions.push(action);
  }
}

const setField: IFieldAction = {
  ID: "set",
  text: "set",
  execute: function ({
    entity,
    actions,
    ctx,
    expense,
  }: {
    actions: any;
    ctx: IContext;
    entity: IEvaluatedFormField;
    expense?: IExpense;
  }) {
    const currentValue = _.get(entity, actions.property);
    const expenseValue = _.get(expense, actions.value);

    // There is no point in setting the property to the same value,
    // also preventing looping events
    if (currentValue !== actions.value) {
      if (expenseValue) {
        ctx.logger.verbose(
          `Setting field ${actions.property} for ${entity?.property} to ${expenseValue} ...`,
        );
        _.set(entity, actions.property, expenseValue);
      } else {
        ctx.logger.verbose(
          `Setting field ${actions.property} for ${entity?.property} to ${actions.value} ...`,
        );
        _.set(entity, actions.property, actions.value);
      }
    }
  },
  getText: function (action) {
    return `Set ${action.property} to ${action.value}`;
  },
};
FieldActions.register(setField);
