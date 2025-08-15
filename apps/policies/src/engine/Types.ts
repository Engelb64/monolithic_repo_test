import type { IBatchEvent, IExpense } from "@core/center-sdk";
import type { IContext } from "@core/common";
import { type IAction as IActionDescription, type IEvaluation } from "@core/rule-builder";

export enum ActionExecutionStatus {
  acted,
  alreadySet,
  notActed,
}

export type IActionHandler = {
  ID: string;
  execute: ({
    orgID,
    entity,
    action,
    changes,
    ctx,
    rule,
    basicListItemsMap,
    executedAutoApprovalRule,
  }: {
    action: IActionDescription | null;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
    basicListItemsMap?: object | null;
    executedAutoApprovalRule?: boolean;
    rule?: { evaluation: IEvaluation; ID?: string };
  }) => Promise<ActionExecutionStatus> | ActionExecutionStatus;
  getText: (action) => string;
  text: string;
};
