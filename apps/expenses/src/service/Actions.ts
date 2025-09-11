import _ from "lodash";

import { FlagSourceEnum, type IBatchEvent, type IExpense, type IFlag } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import type { IAction as IRuleAction } from "@core/rule-builder";
import { ensureFlagHasTitle } from "./utils/flagTitleFix";
import type { PolicyAction, PolicyActions } from "@core/tmcs";

import { sendToSlack } from "./actions/slack";
import { Expenses } from "./Expenses";
import type { IAction, RuleType } from "./Types";

const allActions: IAction[] = [];

// When adding a new action consider adding it to this list
const actionIDsAllowedOnSplits = new Set([
  "addNote",
  "set",
  "flagExpense",
  "unFlagExpense",
  "multiSet",
  "multiSetElastic",
]);

// As we move actions out of here, add them to this object.
// key: actionOperator, value: feature flag
const movedActionOperators = {
  setApproverToSpecificUser: true,
  multiSetElastic: true,
  multiSet: true,
};

export class Actions {
  static async execute(
    ctx: IContext,
    {
      orgID,
      entity,
      actions,
      changes,
    }: {
      actions: IRuleAction[] | PolicyAction[] | PolicyActions[];
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) {
    for (const action of actions) {
      const operator = (action as PolicyActions)?.operator;
      const shouldSkipParentOrSplitAction = actionIDsAllowedOnSplits.has(operator)
        ? !entity.isASplit && entity.areSplitsInDraft === false
        : entity.isASplit;
      if (shouldSkipParentOrSplitAction) {
        ctx.logger.verbose(
          `Rule skipped, will be evaluated only on ${
            entity.isASplit ? "parent expense" : "splits"
          }.`,
        );
        continue;
      }

      if (movedActionOperators[operator]) {
        ctx.logger.verbose("Rule skipped, was evaluated in Policies service.");
        continue;
      }

      ctx.logger.verbose("Executing action: ", { operator });
      const fn: IAction = Actions.getMatchingAction(action);

      if (fn) {
        await fn.execute(ctx, { orgID, entity, action, changes });
      } else throw new Error(`"${(action as IAction).ID}" is an invalid action ID.`);
    }
  }

  static async getChangesFromPoliciesService(
    ctx: IContext,
    {
      entity,
      needToClearCache,
      ruleTypesToExecute,
    }: {
      entity: IExpense;
      needToClearCache?: boolean;
      ruleTypesToExecute?: RuleType[];
    },
  ): Promise<IBatchEvent> {
    let changes: IBatchEvent;

    try {
      ctx.logger.verbose(`Making POST request to Policies service for ${entity.ID}.`);
      const request = Utils.getLambdaServiceRequest(
        "policies",
        3,
        0,
        "POST",
        "/v3.0/expense/workflow/execution",
        ctx,
      );
      request.timeout = 300000;
      // @ts-expect-error TS18048
      if (ctx.params.IsPolicyRun) {
        request.queryParams = {
          // @ts-expect-error TS18048
          ispolicyrun: ctx.params.IsPolicyRun,
        };
      }

      if (needToClearCache) {
        request.queryParams = request.queryParams || {};
        request.queryParams.clearcache = needToClearCache ? "true" : "false";
      }

      if (_.isArray(ruleTypesToExecute) && !_.isEmpty(ruleTypesToExecute)) {
        request.queryParams.ruletypes = ruleTypesToExecute.join(",");
      }
      request.body = entity;
      changes = await request.send();
    } catch (err) {
      ctx.logger.error("The endpoint could not be reached.", { error: err });
    }

    // @ts-expect-error TS2454
    return changes;
  }

  static getAll(): IAction[] {
    const results = [];
    allActions.forEach((action) => {
      // @ts-expect-error TS2345
      results.push({ ID: action.ID, label: action.text });
    });
    return results;
  }

  static getMatchingAction(actionMetadata): IAction {
    // @ts-expect-error TS2322
    return _.find(allActions, (item) => {
      return item.ID === actionMetadata.operator;
    });
  }

  static register(action: IAction) {
    const match = _.find(allActions, (item) => {
      return item.ID === action.ID;
    });
    if (!match) allActions.push(action);
  }
}

const addNote: IAction = {
  ID: "addNote",
  text: "add note",
  execute: (
    ctx: IContext,
    {
      entity,
      action,
    }: {
      action: any;
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) => {
    entity.notes = (entity.notes ? entity.notes + "\n" : "") + (action.value ?? "");
  },
  getText: () => "add note",
};
Actions.register(addNote);

const approve: IAction = {
  ID: "approve",
  text: "approve",
  execute: (
    ctx: IContext,
    {
      entity,
    }: {
      action: any;
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) => {
    entity.status = "approved";
  },
  getText: () => "approve",
};
Actions.register(approve);

const autoApprove: IAction = {
  ID: "autoApprove",
  text: "Automatically Approve",
  execute: (
    ctx: IContext,
    {
      entity,
      changes,
    }: {
      action: any;
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) => {
    if (entity.isTransactionSettled) {
      ctx.logger.verbose(`Auto approving expense ${entity.ID}...`);

      if (!entity.isASplit) {
        changes.approve = {
          ID: entity.ID,
          status: "approved",
          userID: ctx.user.ID,
          userFullName: `${ctx.user.firstName} ${ctx.user.lastName}`,
        };
      }

      entity.status = "approved";
    }
  },
  getText: () => "Automatically Approve",
};
Actions.register(autoApprove);

const reject: IAction = {
  ID: "reject",
  text: "reject",
  execute: (
    ctx: IContext,
    {
      entity,
    }: {
      action: any;
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) => {
    entity.status = "rejected";
  },
  getText: () => "reject",
};
Actions.register(reject);

const setField: IAction = {
  ID: "set",
  text: "set",
  execute: (
    ctx: IContext,
    {
      entity,
      action,
      changes,
    }: {
      action: any;
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) => {
    const currentValue = _.get(entity, action.property);
    // There is no point in setting the property to the same value,
    // also preventing looping events
    if (currentValue !== action.value) {
      _.set(entity, action.property, action.value);
      ctx.logger.verbose(`Setting field ${action.property} to ${action.value} ...`);

      // Don't create event if it's a split
      if (entity.isASplit === false) {
        if (!changes.update) {
          changes.update = {
            userID: ctx.user.ID,
            userFullName: `${ctx.user.firstName} ${ctx.user.lastName}`,
          };
        }
        _.set(changes.update, action.property, action.value);
      }

      _.set(entity, action.property, action.value);
    }
  },
  getText: function (action) {
    return `Set ${action.property} to ${action.value}`;
  },
};
Actions.register(setField);

const multiSetField: IAction = {
  ID: "multiSet",
  text: "multiSet",
  execute: function (
    ctx: IContext,
    {
      entity,
      action,
      changes,
    }: {
      action: any;
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) {
    const conditionalProperties: string[] = action.lookAtProperties;
    let fullPath = "andSetValuesFrom";
    let setObject = null;
    conditionalProperties.forEach((propertyName) => {
      const expensePropertyValue = _.get(entity, propertyName);
      if (expensePropertyValue !== undefined) {
        // These square brackets help with expense values with dots in them
        fullPath += '.["' + expensePropertyValue + '"]';
        const expectedValueFromAction = _.get(action, fullPath);
        if (expectedValueFromAction !== undefined) {
          const localSet = _.get(expectedValueFromAction, "set");
          if (localSet) {
            setObject = localSet;
          }
        }
      }
    });

    if (setObject) {
      // @ts-expect-error TS2407
      for (const key in setObject) {
        const currentValue = _.get(entity, key);
        // There is no point in setting the property to the same value,
        // also preventing looping events
        if (currentValue !== setObject[key]) {
          // Don't create event if it's a split
          if (entity.isASplit === false) {
            if (!changes.update) {
              changes.update = {
                userID: ctx.user.ID,
                userFullName: `${ctx.user.firstName} ${ctx.user.lastName}`,
              };
            }
            _.set(changes.update, key, setObject[key]);
          }

          _.set(entity, key, setObject[key]);

          if (changes?.update) {
            ctx.logger.verbose(
              `multiSet action non-splits changes ${JSON.stringify(changes.update)}`,
            );
          }
        }
      }
    }
  },
  getText: function (action) {
    return `Multi Set, conditional properties ${action.lookAtProperties}`;
  },
};
Actions.register(multiSetField);

const notify: IAction = {
  ID: "notify",
  text: "notify",
  execute: (
    ctx: IContext,
    {
      action,
    }: {
      action: any;
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) => {
    ctx.logger.verbose(`Notifying ${action.user}...`);
  },
  getText: (action) => `Notify ${action.user}`,
};
Actions.register(notify);

const sendBack: IAction = {
  ID: "sendBack",
  text: "send back to spender",
  execute: (
    ctx: IContext,
    {
      entity,
    }: {
      action: any;
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) => {
    entity.status = "unsubmitted";
    entity.requiresAttention = true;
    // @ts-expect-error TS2322
    entity.notes = [
      ...(entity.notes ? entity.notes + "\n" : ""),
      "Receipt is required for airfare expenses made using personal cards.",
    ];
  },
  getText: () => "Send expense back to spender",
};
Actions.register(sendBack);

const setApproverToSpecificUser: IAction = {
  ID: "setApproverToSpecificUser",
  text: "Set Current Approver to a Specific User",
  execute: (
    ctx: IContext,
    {
      entity,
      action,
      changes,
    }: {
      action: any;
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) => {
    const { approver } = action;
    const currentApproverID = _.get(entity, "currentApprover.user.ID");
    // There is no point in setting the property to the same value,
    // also preventing looping events
    if (currentApproverID === approver.ID) {
      ctx.logger.verbose(
        "Not executing the action setApproverToSpecificUser, value is already set",
      );
    } else {
      if (
        !entity.isASplit &&
        ((currentApproverID != null && approver.ID === null) || approver.ID != null)
      ) {
        ctx.logger.verbose(
          `Assigning expense to ${approver.firstName} ${approver.lastName} for approval...`,
        );
        changes.setApprover = Expenses.getSetApproverEventData(entity, approver, null);
        entity.currentApprover = changes.setApprover.approver;
      }
    }
  },
  getText: () => "Set Current Approver to a Specific User",
};
allActions.push(setApproverToSpecificUser);

const setApproverToUserInCostCenter: IAction = {
  ID: "setApproverToUserInCostCenter",
  text: "Set Current Approver to a User In a Cost Center",
  execute: (
    ctx: IContext,
    {
      action,
      changes,
      entity,
    }: {
      action: any;
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) => {
    const { costCenter } = action;
    const currentApproverID = _.get(entity, "currentApprover.costCenter.ID");
    // There is no point in setting the property to the same value,
    // also preventing looping events
    if (currentApproverID === costCenter.ID) {
      ctx.logger.verbose(
        "Not executing the action setApproverToUserInCostCenter, value is already set",
      );
    } else {
      if (!entity.isASplit) {
        ctx.logger.verbose(`Assigning expense to ${costCenter.name} for approval...`);
        // @ts-expect-error TS2345
        changes.setApprover = Expenses.getSetApproverEventData(entity, null, costCenter);
      }
      entity.currentApprover = changes.setApprover.approver;
    }
  },
  getText: () => "Set Current Approver to a User In a Cost Center",
};
Actions.register(setApproverToUserInCostCenter);

const flagExpense: IAction = {
  ID: "flagExpense",
  text: "Flag the expense",
  execute: (
    ctx: IContext,
    {
      action,
      changes,
      entity,
    }: {
      action: any;
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) => {
    ctx.logger.verbose("In flagExpense action.", { action });
    const flag: IFlag = _.get(action, "flag");

    if (flag?.ID && entity?.ID) {
      const flags = entity.flags || [];

      // Make sure to not add duplicate flags
      const match = _.find(flags, (f) => f.ID === flag.ID);

      if (match) {
        ctx.logger.warn(`Flag with ID ${flag.ID} already exists in expense ${entity.ID}`);
      } else {
        flag.source = flag.source || FlagSourceEnum.policy;

        if (!entity.isASplit) {
          if (changes.addFlag) {
            changes.addFlag.flag.push(flag);
          } else {
            changes.addFlag = {
              flag: [flag],
            };
          }
        }

        flags.push(ensureFlagHasTitle(flag));
        entity.flags = flags;
      }
    } else {
      const errorMessage = flag?.ID ? "No flag ID available." : "No expense ID available.";

      ctx.logger.error(`Failed to flag an expense. ${errorMessage}`);
    }
  },
  getText: (action) => _.get(action, "text", "Flag Expense"),
};
Actions.register(flagExpense);

const unFlagExpense: IAction = {
  ID: "unFlagExpense",
  text: "Remove flag from the expense",
  execute: (
    ctx: IContext,
    {
      action,
      changes,
      entity,
    }: {
      action: any;
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) => {
    ctx.logger.verbose("In unFlagExpense action.", { action });
    const flagID = _.get(action, "flag.ID");

    if (flagID && entity?.ID) {
      let flags = entity.flags || [];

      // Make sure the flag we want to remove exists
      const match = _.find(flags, (f) => f.ID === flagID);

      if (match) {
        if (!entity.isASplit) {
          let removeFlag = true;
          if (changes.addFlag) {
            const removedFlags = _.remove<any>(changes.addFlag.flag, (f) => f.ID === flagID);
            if (removedFlags.length > 0) {
              removeFlag = false;
              if (changes.addFlag.flag.length === 0) {
                delete changes.addFlag;
              }
            }
          }

          if (removeFlag) {
            if (changes.removeFlag) {
              changes.removeFlag.flagID.push(flagID);
            } else {
              changes.removeFlag = {
                flagID: [flagID],
              };
            }
          }
        }

        flags = _.filter(flags, (f) => f.ID !== match.ID);
        entity.flags = flags;
      } else {
        ctx.logger.warn(`No flag with ID ${flagID} exists in expense ${entity.ID}`);
      }
    } else {
      const errorMessage = flagID ? "No expense ID available." : "No flag ID available.";

      ctx.logger.error(`Failed to unflag an expense. ${errorMessage}`);
    }
  },
  getText: (action) => _.get(action, "text", "Unflag Expense"),
};
Actions.register(unFlagExpense);

Actions.register(sendToSlack);
