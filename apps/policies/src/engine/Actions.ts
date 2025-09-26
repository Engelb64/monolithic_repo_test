import _ from "lodash";

import {
  FlagSourceEnum,
  Forms,
  UNSUBMITTED_STATUSES,
  type ApprovalStatusType,
  type DefaultApprover,
  type IApproverStatus,
  type IBatchEvent,
  type IExpense,
  type IFlag,
} from "@core/center-sdk";
import { Time, type IContext } from "@core/common";
import { ensureFlagHasTitle } from "../../expenses/src/service/utils/flagTitleFix";
import { getDBClient, SortDirection } from "@core/dynamodb";
import {
  Conditions,
  type IAction as IActionDescription,
  type IApprover,
  type IEvaluation,
} from "@core/rule-builder";

import { Expenses } from "../Expenses";
import { Rules, type IPolicyRuleRecord } from "../rules";
import { SNSPublisher } from "../SNSPublisher";
import { Utils } from "../utils";
import { multiSetElastic } from "./multiSetElastic";
import { reimburseExpense } from "./reimbursement";
import { slackAction } from "./slack";
import { ActionExecutionStatus, type IActionHandler } from "./Types";

export type DynamoRecordGSI1 = {
  "GSI1-PK": string;
  "GSI1-SK": unknown;
};

export const DEFAULT_APPROVER_LOOKUP_KEY = "DEFAULT_APPROVER";
const USERS_DEFAULT_APPROVER_TABLE = "users-defaultApprover";

// When adding a new action consider adding it to this list
const actionIDsAllowedOnSplits = new Set([
  "addNote",
  "set",
  "multiSetElastic",
  "flagExpense",
  "unFlagExpense",
]);

// As we move actions in here from Expenses service, add them to this object.
// key: actionOperator, value: feature flag
const executeInThisServiceActionOperators: Record<string, boolean | string> = {
  multiSetElastic: true,
  autoApprove: true,
  setApprover: true,
  // Deprecated action operator enums:
  setApproverToSpecificUser: true,
  executeChainApprovalRules: true,
  reimburseExpense: "expenses.reimbursement.direct",
};

const getFullName = (user: any): string => {
  return user.userFullName || user.fullName || `${user.firstName} ${user.lastName}`;
};

const getOrSetUpdates = (changes: IBatchEvent, ctx: IContext): any => {
  if (!changes.update) {
    changes.update = {
      userID: ctx.user.ID,
      userFullName: getFullName(ctx.user),
    };
  }

  return changes.update;
};

export class Actions {
  private static allActions: Record<string, IActionHandler> = {};

  static async execute(
    {
      orgID,
      entity,
      changes,
      ctx,
      rule,
      basicListItemsMap,
    }: {
      changes: IBatchEvent;
      ctx: IContext;
      entity: IExpense;
      orgID: string;
      rule: { evaluation: IEvaluation; ID?: string };
      basicListItemsMap?: object;
    },
    // @ts-expect-error TS2366
  ): Promise<ActionExecutionStatus> {
    const { actions } = rule.evaluation;
    for (const action of actions!) {
      const shouldSkipParentOrSplitAction = actionIDsAllowedOnSplits.has(action.operator)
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

      const featureFlag = executeInThisServiceActionOperators[action.operator];
      const shouldSkipAction =
        featureFlag !== true && (featureFlag ? !ctx.user.hasToggle(featureFlag) : true);
      if (shouldSkipAction) {
        ctx.logger.verbose("Rule skipped, was evaluated in Expenses service.");
        continue;
      }

      ctx.logger.verbose(`Executing action: ${action.operator}`);
      const fn: IActionHandler = Actions.getMatchingAction(action);

      if (fn) {
        return await fn.execute({
          orgID,
          entity,
          action,
          changes,
          ctx,
          rule,
          basicListItemsMap,
        });
      } else throw new Error(`"${action.ID}" is an invalid action ID.`);
    }
  }

  static getAll(): IActionHandler[] {
    const results = [];
    for (const id in Actions.allActions) {
      const action = Actions.allActions[id];
      // @ts-expect-error TS2345
      results.push({ ID: action.ID, label: action.text });
    }
    return results;
  }

  static getMatchingAction(actionMetadata): IActionHandler {
    // @ts-expect-error TS2322
    return Actions.allActions[actionMetadata.operator];
  }

  static getActionByID(id: string): IActionHandler {
    // @ts-expect-error TS2322
    return Actions.allActions[id];
  }

  static register(action: IActionHandler) {
    if (Actions.allActions[action.ID]) {
      throw `Cannot register action with duplicate action ID ${action.ID}`;
    } else {
      Actions.allActions[action.ID] = action;
    }
  }
}

const addNote: IActionHandler = {
  ID: "addNote",
  text: "add note",
  execute: ({
    entity,
    action,
  }: {
    action: IActionDescription | null;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
  }) => {
    entity.notes = `${entity.notes ? `${entity.notes}\n` : ""}${action?.value}`;
    return ActionExecutionStatus.acted;
  },
  getText: () => "add note",
};
Actions.register(addNote);

const approve: IActionHandler = {
  ID: "approve",
  text: "approve",
  execute: ({
    entity,
    changes,
    ctx,
    executedAutoApprovalRule = false,
  }: {
    action: IActionDescription | null;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
    basicListItemsMap?: object | null;
    executedAutoApprovalRule?: boolean;
    rule?: any;
  }): ActionExecutionStatus => {
    if (entity.status !== "approved") {
      changes.approve = {
        ID: entity.ID,
        status: "approved",
        userID: ctx.user.ID,
        userFullName: getFullName(ctx.user),
      };

      if (executedAutoApprovalRule) {
        // Properties approvedBy and rejectedBy contain info about user (with prioritize role 'FM') who approved or rejected the expense.
        // We store info in the property events when FM approves an expense and he is not in approval chain or an auto-approval rule is executed.
        // But 'events' is an excluded field for the Elastic, so only FM or synthnic-user can be set for it.
        ctx.logger.verbose("Executing auto approval rule...");
        changes.approve.approvedBy = {
          userID: ctx.user.ID,
          fullName: getFullName(ctx.user),
        };
      }

      entity.status = "approved";
    }
    return ActionExecutionStatus.acted;
  },
  getText: () => "approve",
};
Actions.register(approve);

const autoApprove: IActionHandler = {
  ID: "autoApprove",
  text: "Automatically Approve",
  execute: async ({
    orgID,
    entity,
    changes,
    ctx,
  }: {
    action: IActionDescription | null;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
  }): Promise<ActionExecutionStatus> => {
    if (entity.status === "submitted" && entity.isTransactionSettled) {
      ctx.logger.verbose(`Auto approving expense ${entity.ID}...`);

      return approve.execute({
        orgID,
        entity,
        action: null,
        changes,
        ctx,
        basicListItemsMap: null,
        executedAutoApprovalRule: true,
      });
    }
    return ActionExecutionStatus.acted;
  },
  getText: () => "Automatically Approve",
};
Actions.register(autoApprove);

const checkApprovers = async (approvers: IApproverStatus[], ctx: IContext): Promise<boolean> => {
  let hasChanges = false;
  const seen = {};
  for (const approver of approvers) {
    try {
      if (approver.status === "skipped") {
        continue;
      }

      const user = await Utils.getAndCacheUsers(ctx.user.orgID, approver.userID, ctx);

      if (user && approver.userFullName === "undefined undefined") {
        approver.userFullName = getFullName(user);
      }

      if (!user || user.archived || !Utils.isApprover(user)) {
        ctx.logger.verbose(
          `Ignoring specified chained approver. User: ${
            user && user.ID
          }, is not in an approver role. Roles: ${JSON.stringify(user.roles)}`,
        );
        approver.status = "skipped";
        hasChanges = true;
      } else if (seen[user.ID]) {
        ctx.logger.verbose(
          `Ignoring specified chained approver. User: ${user.ID}, user already in approver chain.`,
        );
        approver.status = "skipped";
        hasChanges = true;
      } else {
        seen[user.ID] = true;
      }
    } catch (err) {
      ctx.logger.error(`Error trying to get chained approver user: ${approver.userID}`, {
        error: err,
      });
    }
  }
  return hasChanges;
};

const resetApprovers = ({
  approvers,
  entity,
  updates,
}: {
  approvers: IApprover[];
  ctx: IContext;
  entity: IExpense;
  updates: { approvers: IApproverStatus[] };
}) => {
  entity.approvers = approvers.map((approver) => ({
    userID: approver.ID,
    userFullName: getFullName(approver),
    status: "conditional",
    dateTime: new Date().toISOString(),
  }));
  updates.approvers = entity.approvers;
};

const expandApprovers = (
  action: { approver?: IApprover; approvers?: IApprover[] },
  defaultApprover: IApprover | null,
) => {
  return _.uniqBy(
    (action.approvers || [action.approver] || [])
      .map((approver) => {
        if (approver && approver.ID === DEFAULT_APPROVER_LOOKUP_KEY) {
          if (defaultApprover?.ID) {
            return {
              ID: defaultApprover.ID,
            };
          }
          return null;
        }
        return approver;
      })
      .filter((x) => x?.ID),
    (x: any) => x.ID,
  );
};

const readDefaultApprover = async ({
  ctx,
  userID,
  dateTime,
  updatedAfter,
}: {
  ctx: IContext;
  userID: string;
  dateTime?: string;
  updatedAfter?: string;
}): Promise<DefaultApprover | null> => {
  const key: DynamoRecordGSI1 = {
    "GSI1-PK": `ORG#${ctx.user.orgID}`,
    "GSI1-SK": dateTime
      ? // This works because # is before T in ASCII, so e.g.
        // USERID#65ABC#STATUS#PROCESSED#EFFECTIVEDATE#2024-03-04#CREATEDDATE#...
        // is less than USERID#65ABC#STATUS#PROCESSED#EFFECTIVEDATE#2024-03-04T00:00:00Z
        { "<=": `USERID#${userID}#STATUS#PROCESSED#EFFECTIVEDATE#${dateTime}` }
      : { begins_with: `USERID#${userID}#STATUS#PROCESSED#UPDATEDDATE#` },
  };

  const [defaultApprover] = await getDBClient(ctx).read<DefaultApprover>(
    USERS_DEFAULT_APPROVER_TABLE,
    {
      indexName: "GSI1",
      key,
      sortDirection: SortDirection.DESC,
      // if updatedAfter is passed, we want to get only records
      // that became effective after that date and time (or at least at the same time)
      // limit does not work together with filter - DynamoDB applies limit before filter!
      // also filtering out other statuses as <= in query above can return PENDING or CANCELLED as PE and CA are less than PR(OCESSED)
      ...(updatedAfter
        ? { filter: { updatedAt: { ">=": updatedAfter }, status: "PROCESSED", userId: userID } }
        : { filter: { status: "PROCESSED", userId: userID } }),
    },
  );

  return defaultApprover ?? null;
};

const lookupDefaultApprover = async ({
  ctx,
  dateTime,
  orgID,
  userID,
}: {
  ctx: IContext;
  dateTime: string;
  orgID: string;
  userID: string;
}): Promise<IApprover | null> => {
  const isApproverPlannerEnabled = await ctx.params?.featureFlags?.getFlagValue(
    { organization: { key: orgID } },
    "release-effective-approver",
  );
  if (!isApproverPlannerEnabled) {
    return ctx.params?.defaultApproverRulesForUsers?.[userID];
  }

  const dateTimeToCST = Time.parseDateTime(dateTime);

  const baselineDefaultApprover = await readDefaultApprover({ ctx, userID });
  const scheduledDefaultApprover = await readDefaultApprover({
    ctx,
    userID,
    dateTime: dateTimeToCST?.setZone("America/Chicago").toISO(),
    updatedAfter: baselineDefaultApprover?.updatedAt,
  });

  // select current default approver between effective schedule and
  // manual (or scheduled without effective data) default approver
  // Effective schedule if returned is guaranteed to be not obsolete,
  // because we passed last update time of most recently updated "baseline" schedule into updatedAfter
  const defaultApprover = scheduledDefaultApprover ?? baselineDefaultApprover;

  return defaultApprover?.approverId
    ? {
        ID: defaultApprover.approverId,
        fullName: "", // TODO: get from cache?
      }
    : null;
};

const setApprover: IActionHandler = {
  ID: "setApprover",
  text: "Approvals",
  execute: async ({
    orgID,
    entity,
    action,
    changes,
    ctx,
  }: {
    action;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
  }): Promise<ActionExecutionStatus> => {
    entity.approvers = entity.approvers || [];
    const { userID, status, expenseTypeID, isTransactionSettled, approvers, dateTime } = entity;
    const defaultApprover = await lookupDefaultApprover({ ctx, userID, orgID, dateTime });
    const policyApprovers = expandApprovers(action, defaultApprover);

    // Check expense status to be submitted
    if (status !== "submitted") {
      // If unsubmitted - initialize approvers list
      const isUnsubmitted = UNSUBMITTED_STATUSES.includes(status);
      if (
        isUnsubmitted &&
        (!_.isEqual(
          policyApprovers.map((approver) => approver?.ID),
          approvers.map((approver) => approver.userID),
        ) ||
          approvers.some((approver) => approver.status !== "conditional"))
      ) {
        const updates = getOrSetUpdates(changes, ctx);
        resetApprovers({ approvers: policyApprovers as IApprover[], entity, updates, ctx });
      }

      if ((approvers.length || isUnsubmitted) && entity.currentApprover !== null) {
        const updates = getOrSetUpdates(changes, ctx);
        updates.currentApprover = null;
      }

      return ActionExecutionStatus.acted;
    }

    // Update expense status when rejected or sent back
    const rejecter = approvers.find((approver) =>
      ["unsubmitted", "rejected"].includes(approver.status),
    );

    if (rejecter) {
      // IF sent back - reset approvers
      const sentBack = rejecter.status === "unsubmitted";
      if (sentBack) {
        const updates = getOrSetUpdates(changes, ctx);
        resetApprovers({ approvers: policyApprovers as IApprover[], entity, updates, ctx });
      }

      if (entity.currentApprover !== null) {
        const updates = getOrSetUpdates(changes, ctx);
        updates.currentApprover = null;
      }

      const userCtx: any = {
        user: {
          ID: rejecter.userID,
          userFullName: getFullName(rejecter),
        },
      };

      const rejectAction: IActionHandler = sentBack ? sendBack : reject;
      ctx.logger.verbose(
        `Approver ${rejecter.userID} ${rejecter.status} expense. Updating expense status`,
      );
      return rejectAction.execute({
        orgID,
        entity,
        action: null,
        changes,
        ctx: userCtx,
      });
    }

    // Verify that policy didn't change
    if (
      !_.isEqual(
        policyApprovers.map((approver) => approver?.ID),
        approvers.map((approver) => approver.userID),
      )
    ) {
      ctx.logger.verbose("Approval chain has changed. Replacing approvers on expense.");
      const updates = getOrSetUpdates(changes, ctx);
      resetApprovers({ approvers: policyApprovers as IApprover[], entity, updates, ctx });
    }

    // Check for invalid approvers and mark as skipped
    // eslint-disable-next-line unicorn/consistent-destructuring
    let hasChanges = await checkApprovers(entity.approvers, ctx);

    // Update statuses in "approvers" list
    // eslint-disable-next-line unicorn/consistent-destructuring
    let currentApprover: IApproverStatus | undefined = entity.approvers.find(
      (approver) => approver.status === "pending",
    );
    while (!currentApprover) {
      // eslint-disable-next-line unicorn/consistent-destructuring
      const nextApprover = entity.approvers.find((approver) => approver.status === "conditional");
      ctx.logger.verbose(`Next approver is ${nextApprover?.userID}.`);
      if (!nextApprover) break;
      nextApprover.status = "pending";
      hasChanges = true;
      // eslint-disable-next-line unicorn/consistent-destructuring
      currentApprover = entity.approvers.find((approver) => approver.status === "pending");
    }

    ctx.logger.verbose(`Current approver is ${currentApprover?.userID}.`);

    // If pending approver found, return
    if (currentApprover) {
      if (hasChanges) {
        try {
          // CV3-9779 send mobile notification to approver
          if (isTransactionSettled) {
            // send notification obly about submitted and settled expenses
            let { expenseTypeName } = entity;
            if (!expenseTypeName) {
              const expenseType = await Forms.getListItemByItemID(ctx, expenseTypeID!);
              expenseTypeName = expenseType?.name;
            }
            const eventData = SNSPublisher.createSendNotificationToApproverEvent(
              { ...entity, expenseTypeName },
              currentApprover,
            );
            await SNSPublisher.publishApproverNotification(eventData, ctx);
          }
        } catch (error) {
          ctx.logger.warn("Event for sending notification to approver creation failed.", { error });
        }
        const updates = getOrSetUpdates(changes, ctx);
        updates.approvers = entity.approvers;
        updates.currentApprover = {
          user: {
            ID: currentApprover.userID,
            name: currentApprover.userFullName,
          },
        };
      }
      return ActionExecutionStatus.acted;
    }

    if (hasChanges) {
      const updates = getOrSetUpdates(changes, ctx);
      updates.approvers = entity.approvers;
    }

    if (entity.currentApprover !== null) {
      const updates = getOrSetUpdates(changes, ctx);
      updates.currentApprover = null;
    }

    // Verify that there are no more approvals in the chain
    const outlier = entity.approvers.find((approver) =>
      ["unsubmitted", "rejected", "pending", "conditional"].includes(approver.status),
    );
    if (outlier) {
      // There are still unresolved approvals
      // Previous steps should prevent this from ever happening
      ctx.logger.error(
        `Unexpected status "${outlier.status}" encountered in chain approvers array after processing`,
      );
      return ActionExecutionStatus.acted;
    }

    // No more approvals in the chain. Update "status" on the expense
    const approved = entity.approvers.find((approver) => approver.status === "approved");
    if (approved) {
      // There was an approval, approve expense
      ctx.logger.verbose("All required approvals received. Approving expense...");

      return approve.execute({
        orgID,
        entity,
        action: null,
        changes,
        ctx,
      });
    }

    // No approvals, leave to FM
    ctx.logger.verbose("All approvers were skipped. Finance manager approval required");

    return ActionExecutionStatus.acted;
  },
  getText: () => "Approvals",
};
Actions.register(setApprover);

export type IMultipleApprover = {
  ID: string;
  status: ApprovalStatusType;
  firstName?: string;
  lastName?: string;
};

/** @deprecated */
const executeChainApprovalRules: IActionHandler = {
  ID: "executeChainApprovalRules",
  text: "Chained Approvals",
  execute: async ({
    orgID,
    entity,
    action,
    changes,
    ctx,
  }: {
    action;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
  }): Promise<ActionExecutionStatus> => {
    ctx.logger.warn("executeChainApprovalRules is DEPRECATED. Use setApprover instead.");

    const setCurrentApprover = (approver: IMultipleApprover) => {
      if (!changes.update) {
        changes.update = {};
      }
      changes.update.currentApprover = {
        user: {
          ID: approver.ID,
        },
      };
    };

    // First check to see if there is a sendBack (unsubmitted status) or reject in the approvers array
    let expenseApprovers: IApproverStatus[] = entity.approvers || [];
    for (const approver of expenseApprovers) {
      // @ts-expect-error TS2322
      let innerAction: IAction = null;
      switch (approver.status) {
        case "rejected":
          innerAction = reject;
          break;
        case "unsubmitted":
          innerAction = sendBack;
          break;
      }

      if (innerAction) {
        const userCtx: any = {
          user: {
            ID: approver.userID,
            userFullName: getFullName(approver),
          },
        };

        await innerAction.execute({
          orgID,
          entity,
          action: null,
          changes,
          ctx: userCtx,
        });

        // @ts-expect-error TS2322
        return;
      }
    }

    // Expand the chained approvers array for the Policy
    const getPolicyApprovers = async (innerAction: any): Promise<IMultipleApprover[]> => {
      const approvers: IMultipleApprover[] = [];
      if (innerAction.approvers) {
        let status: ApprovalStatusType = "pending";

        for (const approver of innerAction.approvers) {
          const userID: string = approver.ID;
          await Utils.getAndCacheUsers(orgID, approver.ID, ctx)
            .then((user) => {
              if (user && !(user as any).isDeleted && Utils.isApprover(user)) {
                approvers.push({
                  ID: userID,
                  firstName: user.firstName,
                  lastName: user.lastName,
                  status,
                });

                status = "conditional";
              } else {
                ctx.logger.verbose(
                  `(Deprecated) Ignoring specified chained approver. User: ${userID}, is not in an approver role. Roles: ${JSON.stringify(
                    user.roles,
                  )}`,
                );
              }
            })
            .catch(() => ctx.logger.error(`Error trying to get chained approver user: ${userID}`));
        }
      }

      if (action.chainRules) {
        const { chainRules } = action;
        let status: ApprovalStatusType = "pending";
        for (const ruleID of chainRules) {
          const rule: IPolicyRuleRecord = await Rules.getByID(orgID, ruleID, ctx);
          if (Conditions.match(entity, rule.evaluation)) {
            // @ts-expect-error TS18048
            const approvalAction = rule.evaluation.actions.find(({ operator }) => {
              return (
                (operator as string) === "setApproverToSpecificUser" || operator === "setApprover"
              );
            });
            if (!!approvalAction && !!approvalAction.approver) {
              const { approver } = approvalAction;
              if (approvers.some((a) => a.ID == approver.ID)) {
                approvers.push({ ...approver, status });
                status = "conditional";
              }
            }
          }
        }
      }
      return approvers;
    };

    // Expand the policy definition
    const policyApprovers: IMultipleApprover[] = await getPolicyApprovers(action);

    // If there are no policyApprovals for this Expense then we're done
    if (policyApprovers.length === 0) {
      return ActionExecutionStatus.notActed;
    }

    const initializeExpenseApprovers = (
      innerPolicyApprovers: IMultipleApprover[],
    ): IApproverStatus[] => {
      const approvers: IApproverStatus[] = [];
      innerPolicyApprovers.forEach((approver) => {
        approvers.push({
          userID: approver.ID,
          userFullName: getFullName(approver),
          status: approver.status,
          dateTime: new Date().toISOString(),
        });
      });

      const updates = getOrSetUpdates(changes, ctx);
      updates.approvers = approvers;

      // @ts-expect-error TS2322
      const currentApprover: IMultipleApprover = innerPolicyApprovers.find(
        (a) => a.status == "pending",
      );
      if (currentApprover) {
        setCurrentApprover(currentApprover);
      }

      return approvers;
    };

    // If the Expense isn't decorated with the approvers array then use policy to compute and set the approvers
    if (expenseApprovers.length === 0) {
      expenseApprovers = initializeExpenseApprovers(policyApprovers);
    }

    // Now verify the policyApprovals with the Expense approvals and change the currentApprover or approve the Expense as appropriate
    if (expenseApprovers.length > 0) {
      const approversByUser: Record<string, IApproverStatus> = {};
      expenseApprovers.forEach((a) => (approversByUser[a.userID] = a));

      let previousStatus: ApprovalStatusType | null = null;
      let approvalCount = 0;
      for (const item of policyApprovers) {
        const policyApproval = item;
        const approver = approversByUser[policyApproval.ID];
        if (approver) {
          const approvalStatus = approver.status;
          if (approvalStatus == "pending") break;
          if (approvalStatus == "conditional" && previousStatus == "approved") {
            // The previous approval is approved, so we need to update the next approver from conditional to pending and set the currentApprover
            const nextApprover = expenseApprovers.find((a) => a.userID == policyApproval.ID);
            if (nextApprover) {
              nextApprover.status = "pending";
              nextApprover.dateTime = new Date().toISOString();
            } else {
              expenseApprovers.push({
                userID: policyApproval.ID,
                status: policyApproval.status,
                dateTime: new Date().toISOString(),
              });
            }

            const updates = getOrSetUpdates(changes, ctx);
            updates.approvers = expenseApprovers;
            setCurrentApprover(policyApproval);
            try {
              // CV3-9779 send mobile notification to approver
              // send notification obly about submitted and settled expenses
              if (entity.isTransactionSettled) {
                const eventData = SNSPublisher.createSendNotificationToApproverEvent(
                  entity,
                  policyApproval,
                );
                await SNSPublisher.publishApproverNotification(eventData, ctx);
              }
            } catch (error) {
              ctx.logger.warn("Event for sending notification to approver creation failed.", {
                error,
              });
            }
          }
          if (approvalStatus == "approved") {
            approvalCount++;
          }
          previousStatus = approvalStatus;
        } else {
          ctx.logger.verbose(
            "The approver chain has changed, reinitializing it...",
            expenseApprovers,
          );
          expenseApprovers = initializeExpenseApprovers(policyApprovers);

          if (expenseApprovers.length > 0) {
            const updates = getOrSetUpdates(changes, ctx);
            updates.approvers = expenseApprovers;
            return ActionExecutionStatus.acted;
          }

          return ActionExecutionStatus.notActed;
        }
      }

      if (approvalCount == policyApprovers.length && approvalCount > 0) {
        return autoApprove.execute({
          orgID,
          entity,
          action: null,
          changes,
          ctx,
        });
      }

      return ActionExecutionStatus.acted;
    } else {
      ctx.logger.warn(
        "The chained approver array is empty. Cannot explicitly approve the Expense without an approver.",
        { expenseApprovers },
      );
      return ActionExecutionStatus.notActed;
    }
  },
  getText: () => "Chained Approvals",
};
Actions.register(executeChainApprovalRules);

const reject: IActionHandler = {
  ID: "reject",
  text: "reject",
  execute: ({
    entity,
    changes,
    ctx,
  }: {
    action: IActionDescription | null;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
  }) => {
    changes.reject = {
      status: "rejected",
      userID: ctx.user.ID,
      userFullName: getFullName(ctx.user),
    };
    entity.status = "rejected";
    return ActionExecutionStatus.acted;
  },
  getText: () => "reject",
};
Actions.register(reject);

const setField: IActionHandler = {
  ID: "set",
  text: "set",
  execute: function ({
    entity,
    action,
    changes,
    ctx,
  }: {
    action;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
  }): ActionExecutionStatus {
    let executionStatus = ActionExecutionStatus.notActed;
    const currentValue = _.get(entity, action.property);
    // There is no point in setting the property to the same value,
    // also preventing looping events
    if (currentValue === action.value) {
      executionStatus = ActionExecutionStatus.alreadySet;
    } else {
      _.set(entity, action.property, action.value);
      ctx.logger.verbose(`Setting field ${action.property} to ${action.value} ...`);

      // Don't create event if it's a split
      if (entity.isASplit === false) {
        const updates = getOrSetUpdates(changes, ctx);
        _.set(updates, action.property, action.value);
        executionStatus = ActionExecutionStatus.acted;
      }

      _.set(entity, action.property, action.value);
    }
    return executionStatus;
  },
  getText: (action) => `Set ${action.property} to ${action.value}`,
};
Actions.register(setField);

const notify: IActionHandler = {
  ID: "notify",
  text: "notify",
  execute: ({
    action,
  }: {
    action;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
  }): ActionExecutionStatus => {
    console.log(`Notifying ${action.user}...`);
    return ActionExecutionStatus.acted;
  },
  getText: (action) => `Notify ${action.user}`,
};
Actions.register(notify);

const sendBack: IActionHandler = {
  ID: "sendBack",
  text: "send back to spender",
  execute: ({
    entity,
    changes,
    ctx,
  }: {
    action: IActionDescription | null;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
  }): ActionExecutionStatus => {
    changes.sendBack = {
      ID: entity.ID,
      userID: ctx.user.ID,
      userFullName: getFullName(ctx.user),
      status: "unsubmitted",
      message: "Sent back by policy",
      type: "policy",
    };
    const updates = getOrSetUpdates(changes, ctx);
    updates.requiresAttention = true;

    entity.status = "unsubmitted";
    entity.requiresAttention = true;

    return ActionExecutionStatus.acted;
  },
  getText: () => "Send expense back to spender",
};
Actions.register(sendBack);

const setApproverToSpecificUser: IActionHandler = {
  ID: "setApproverToSpecificUser",
  text: "Set Current Approver to a Specific User",
  execute: setApprover.execute,
  getText: () => "Set Current Approver to a Specific User",
};
Actions.register(setApproverToSpecificUser);

const setApproverToUserInCostCenter: IActionHandler = {
  ID: "setApproverToUserInCostCenter",
  text: "Set Current Approver to a User In a Cost Center",
  execute: ({
    entity,
    action,
    changes,
    ctx,
  }: {
    action;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
  }): ActionExecutionStatus => {
    const { costCenter } = action;
    let executionStatus = ActionExecutionStatus.notActed;

    const currentApproverID = _.get(entity, "currentApprover.costCenter.ID");
    // There is no point in setting the property to the same value,
    // also preventing looping events
    if (currentApproverID === costCenter.ID) {
      ctx.logger.verbose(
        "Not executing the action setApproverToUserInCostCenter, value is already set",
      );
      executionStatus = ActionExecutionStatus.alreadySet;
    } else {
      if (!entity.isASplit) {
        executionStatus = ActionExecutionStatus.acted;
        ctx.logger.verbose(`Assigning expense to ${costCenter.name} for approval...`);
        // @ts-expect-error TS2345
        changes.setApprover = Expenses.createSetApproverEvent(entity, null, costCenter);
      }
      entity.currentApprover = changes.setApprover.approver;
    }

    return executionStatus;
  },
  getText: () => "Set Current Approver to a User In a Cost Center",
};
Actions.register(setApproverToUserInCostCenter);

const flagExpense: IActionHandler = {
  ID: "flagExpense",
  text: "Flag the expense",
  execute: ({
    entity,
    action,
    changes,
    ctx,
  }: {
    action;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
  }): ActionExecutionStatus => {
    ctx.logger.verbose("In flagExpense action.", action);
    const flag: IFlag = _.get(action, "flag");
    let executionStatus = ActionExecutionStatus.notActed;

    if (flag?.ID && entity?.ID) {
      const flags = entity.flags || [];

      // Make sure to not add duplicate flags
      const match = _.find(flags, (f) => f.ID === flag.ID);

      if (match) {
        ctx.logger.warn(`Flag with ID ${flag.ID} already exists in expense ${entity.ID}`);
        executionStatus = ActionExecutionStatus.alreadySet;
      } else {
        flag.source = FlagSourceEnum.policy;

        if (entity.isASplit === false) {
          executionStatus = ActionExecutionStatus.acted;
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
    return executionStatus;
  },
  getText: (action) => _.get(action, "text", "Flag Expense"),
};
Actions.register(flagExpense);

const unFlagExpense: IActionHandler = {
  ID: "unFlagExpense",
  text: "Remove flag from the expense",
  execute: ({
    entity,
    action,
    changes,
    ctx,
  }: {
    action;
    changes: IBatchEvent;
    ctx: IContext;
    entity: IExpense;
    orgID: string;
  }): ActionExecutionStatus => {
    ctx.logger.verbose("In unFlagExpense action.", action);
    const flagID = _.get(action, "flag.ID");
    let executionStatus = ActionExecutionStatus.notActed;

    if (flagID && entity?.ID) {
      let flags = entity.flags || new Array<IFlag>();

      // Make sure the flag we want to remove exists
      const match = _.find(flags, (f) => f.ID === flagID);

      if (match) {
        if (entity.isASplit === false) {
          let removeFlag = true;
          if (changes.addFlag) {
            const removedFlags = _.remove(changes.addFlag.flag, function (flag: IFlag) {
              return flag.ID === flagID;
            });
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
        executionStatus = ActionExecutionStatus.acted;
        entity.flags = flags;
      } else {
        ctx.logger.warn(`No flag with ID ${flagID} exists in expense ${entity.ID}`);
      }
    } else {
      const errorMessage = flagID ? "No expense ID available." : "No flag ID available.";

      ctx.logger.error(`Failed to unflag an expense. ${errorMessage}`);
    }

    return executionStatus;
  },
  getText: (action) => _.get(action, "text", "Unflag Expense"),
};
Actions.register(unFlagExpense);

Actions.register(reimburseExpense);

Actions.register(slackAction);

Actions.register(multiSetElastic);
