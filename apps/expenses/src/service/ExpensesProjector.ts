import _ from "lodash";

import {
  SUBMITTED_STATUSES,
  TransactionMessageType,
  type ExpenseStatusType,
  type IAddCommentEventData,
  type IBatchEvent,
  type IExpense,
  type ISendBackEventData,
  type ISentBack,
} from "@core/center-sdk";
import { Time, type IContext } from "@core/common";
import type { IDBEventItem } from "@core/dynamodb";

import { ExpensePolicies } from "./ExpensePolicies";
import { Expenses } from "./Expenses";
import { ensureFlagHasTitle } from "./utils/flagTitleFix";

// Function to project data onto expense and return an audit record (or null if none)
type EventHandler = (
  expense: IExpense,
  event: IDBEventItem,
  data: any,
  ctx: IContext,
) => Record<string, unknown>;

export class ExpensesProjector {
  private projection: Record<string, IExpense> = {};
  private expensesWithReversals: Set<string> = new Set<string>();

  static addEntryToAuditLog(
    expense: IExpense,
    event: {
      eventType: string;
      timeStamp: string;
    },
    values: any,
  ) {
    if (!expense.events) {
      expense.events = [];
    }

    expense.events.push({
      timeStamp: event.timeStamp,
      type: event.eventType,
      values,
    });
  }

  static project(
    snapshot: IExpense[] | null,
    events: IDBEventItem[],
    ctx: IContext,
  ): Promise<IExpense[]> {
    const projector = new ExpensesProjector();
    return projector.project(snapshot, events, ctx);
  }

  private async project(
    snapshot: IExpense[] | null,
    events: IDBEventItem[],
    ctx: IContext,
  ): Promise<IExpense[]> {
    //If we don't have any data to work with, then return an empty array.
    if (!events || events.length === 0) {
      ctx.logger.verbose("Skipping project event in ExpenseProjection: no events provided");
      return snapshot || [];
    }
    ctx.logger.verbose("Project event in ExpenseProjection", { snapshot });
    //If we received a snapshot, then convert it to a map to make lookups faster during projection.
    if (snapshot) {
      snapshot.forEach((expense) => {
        this.projection[expense.ID] = expense;
      });
    }

    ctx.logger.verbose(`projecting ${events.length} expense events`, {
      events: events.map((e) => {
        return { key: e.key, eventType: e.eventType, expenseID: e.data.ID };
      }),
    });
    for (const event of events) {
      if (event.entityType !== "expense") continue;

      const { data, eventType, timeStamp, orgID, key } = event;
      const expenseID = data.ID;
      let expense: IExpense | null = null;

      // Initial handling of special eventTypes
      switch (eventType) {
        case "create":
          expense = _.cloneDeep(data);
          break;
        case "delete":
          delete this.projection[expenseID];
          break;
        default:
          expense = this.projection[expenseID] ?? null;
          if (!expense) {
            ctx.logger.verbose(
              `Projector cannot find expense with ID: ${expenseID} for eventType: ${eventType}`,
            );
          }
          break;
      }

      // If we have an expense then project the event onto it
      if (expense) {
        let logEntry: any = null;

        const eventProjector: EventHandler = this.batchEventHandlers[eventType];
        if (eventProjector) {
          logEntry = eventProjector(expense, event, data, ctx);
        } else {
          // When adding a new case in this switch statement, there are other potential changes that are required:
          // 1) add the case to the switch statement in api.ts: onReceiveEventBusEvent
          //      This will update the snapshot when the SNS event is received.
          // 2) add SNS topic creation and permissions to cloudformation.json
          //      This will create the topic and subscribe to it so that SNS notifications are received.
          // 3) confirm that the other services know how to handle it (e.g. travel).
          switch (eventType) {
            case "adjustAmount": {
              const { transactionInfo, transactionData, merchantData } = data;

              if (!expense.relatedTransactions) {
                expense.relatedTransactions = [];
              }

              let resultant = expense.amount + transactionInfo.amount;
              expense.relatedTransactions.push(transactionInfo);
              if (transactionInfo.type === TransactionMessageType.reverse && resultant === 0) {
                this.expensesWithReversals.add(expense.ID);
                ctx.logger.verbose(
                  `Reversal event received. Updating existing expense ${expense.ID} amount from ${expense.amount} to ${resultant}`,
                );
              }
              // responseCode 13 means that reversaFlag is P
              // in this case we should just set the expense amount to amount of transaction
              else if (
                transactionInfo.type === TransactionMessageType.reverse &&
                transactionInfo.responseCode === "13"
              ) {
                resultant = transactionInfo.amount;
              } else {
                ctx.logger.verbose(
                  `Multiple auth events received. Updating existing expense ${expense.ID} amount from ${expense.amount} to ${resultant}`,
                );
              }
              expense.amount = resultant;

              if (!_.isEmpty(transactionData)) {
                expense.transactionData = _.merge(expense.transactionData, transactionData);
              }
              if (!_.isEmpty(merchantData)) {
                expense.merchantData = _.merge(expense.merchantData, merchantData);
              }

              logEntry = data;

              break;
            }
            case "batch": {
              const { batch } = data;
              for (const e in batch) {
                const values = this.batchEventHandlers[e](expense, event, batch[e], ctx);

                if (values) {
                  ExpensesProjector.addEntryToAuditLog(
                    expense,
                    {
                      timeStamp,
                      eventType: e,
                    },
                    values,
                  );
                }
              }

              break;
            }
            case "create": {
              expense.approvals = [];
              expense.dateTime = new Date(expense.dateTime).toISOString(); //Ensure GMT.
              expense.events = [];
              expense.hasReceipts = false;
              expense.hasAutogeneratedReceipt = false;
              expense.isASplit = false;
              expense.isApproved = false;
              expense.orgID = orgID || key;
              expense.receiptAffidavit = {
                receiptAffidavitAvailable: false,
              };
              expense.splits = [];
              if (expense.isOOP && ctx.user.hasToggle("expenses.reimbursement.direct")) {
                const existingFields = expense.fields;
                expense.fields = {
                  ...existingFields,
                  reimbursement: {
                    isReimbursable: true,
                    status: "Unpaid",
                  },
                };
              }

              ExpensesProjector.moveMileageFromCustomFieldsToFields(expense);

              logEntry = {
                amount: data.amount,
                costCenterID: data.costCenterID,
                expenseTypeID: data.expenseTypeID,
                merchant: data.merchant,
                transactionID: data.transactionID,
                user: {
                  ID: data.userID,
                  fullName: data.userFullName,
                },
              };

              this.projection[expense.ID] = expense;
              break;
            }
            case "lock": {
              ExpensesProjector.setStatus(expense, data.status);

              logEntry = { user: { ID: data.userID, fullName: data.userFullName } };

              expense.lockedDateTime = timeStamp;

              break;
            }
            case "post": {
              ExpensesProjector.setStatus(expense, data.status);

              logEntry = { user: { fullName: "System" } };

              break;
            }
            case "unarchive": {
              ExpensesProjector.setStatus(expense, data.status);

              delete expense.lockedDateTime;

              break;
            }
            case "settle": {
              if (!expense.relatedTransactions) {
                expense.relatedTransactions = [];
              }
              const {
                transactionInfo,
                merchant,
                merchantName,
                merchantRawName,
                transactionData,
                merchantData,
                postedDateTime,
              } = data;

              // Allow updating either the entire merchant record, or individual
              // properties, but not both.
              if (merchant) {
                if (!_.isEqual(expense.merchant, merchant)) {
                  expense.merchant = merchant;
                }
              } else {
                // CV3-4469 patch in latest Merchant rawName as it can change in important ways on Settle
                if (merchantName) {
                  expense.merchant.name = merchantName;
                }
                if (merchantRawName) {
                  expense.merchant.rawName = merchantRawName;
                }
              }
              if (!_.isEmpty(transactionData)) {
                expense.transactionData = _.merge(expense.transactionData, transactionData);
              }
              if (!_.isEmpty(merchantData)) {
                expense.merchantData = _.merge(expense.merchantData, merchantData);
              }
              expense.isTransactionSettled = true;
              expense.amount = transactionInfo.amount;
              expense.postedDateTime = postedDateTime;
              expense.relatedTransactions.push(transactionInfo);
              delete expense.isPendingSettle;

              logEntry = data;

              // Check if expense is ready to be submitted and update the status appropriately
              const form = await Expenses.getForm(ctx, {
                orgID: expense.orgID!,
                expense,
              });
              const isReadyToSubmit =
                (await ExpensePolicies.isReadyToSubmit(ctx, {
                  expense,
                  form,
                  orgID: expense.orgID!,
                })) === true;

              switch (expense.status) {
                case "submitted":
                  if (isReadyToSubmit === true && form.ID === expense.policyID) {
                    Expenses.convertSplitsOnSubmission(expense);
                  } else {
                    // The settle seems to have caused the Expense to not be ready to submit, so we need to do a Send Back
                    // To do this we will execute two extra actions and append their activity logs to the Expense
                    // 1) Add the settle activity log
                    // 2) Execute addComment and add its activity log
                    // 3) Execute sendBack and add its activity log

                    // inject the settle event into the activity
                    ExpensesProjector.addEntryToAuditLog(expense, event, logEntry);

                    const userFullName = `${ctx.user.firstName} ${ctx.user.lastName}`;

                    const fakeEvent: IDBEventItem = {
                      key,
                      timeStamp,
                      eventType: "addComment",
                      data: null,
                    };

                    // inject the addComment event into the activity
                    const comment =
                      "The expense's policy changed during settlement. Please review and re-submit.";

                    logEntry = this.batchEventHandlers.addComment(
                      expense,
                      fakeEvent,
                      {
                        comment,
                        userID: "0000", // This comment is being added by the system so using fake user ID Fix for https://centerid.atlassian.net/browse/CV3-7146
                        userFullName: "Center",
                      },
                      ctx,
                    );
                    ExpensesProjector.addEntryToAuditLog(expense, fakeEvent, logEntry);

                    // inject the sendBack event into the activity
                    fakeEvent.eventType = "sendBack";
                    logEntry = this.batchEventHandlers.sendBack(
                      expense,
                      fakeEvent,
                      {
                        status: isReadyToSubmit === true ? "readyToSubmit" : "unsubmitted",
                        userID: ctx.user.ID,
                        userFullName,
                        message: comment,
                        type: "automatic",
                      },
                      ctx,
                    );
                    ExpensesProjector.addEntryToAuditLog(expense, fakeEvent, logEntry);

                    logEntry = null;
                  }
                  break;
                default:
                  expense.status = isReadyToSubmit === true ? "readyToSubmit" : "unsubmitted";
                  break;
              }

              break;
            }

            default: {
              //Ignore the event.
              break;
            }
          }
        }

        if (logEntry) {
          ExpensesProjector.addEntryToAuditLog(expense, event, logEntry);
        }
      }
    }

    ctx.logger.verbose(`projection complete with ${_.keys(this.projection).length} expenses`);

    for (const id of this.expensesWithReversals) {
      const expense = this.projection[id];
      if (expense && expense.amount === 0 && !expense.isTransactionSettled) {
        ctx.logger.verbose(
          `writing delete event for expensesWithReversals for ${id} in org ${expense.orgID}`,
        );
        await Expenses.writeDeleteEvent({ ctx, expense, note: "expensesWithReversals" });
      }
    }

    const expenses: IExpense[] = _.values(this.projection);
    for (const expense of expenses) {
      let isDraft = true;
      expense.hasSplits = (expense.splits?.length ?? 0) > 0;

      if (expense.hasSplits) {
        if (SUBMITTED_STATUSES.includes(expense.status)) {
          const splitSum = _.reduce(
            expense.splits,
            (sum, split) => {
              return sum + split.amount;
            },
            0,
          );
          isDraft = splitSum !== expense.amount;
        }
        expense.areSplitsInDraft = isDraft;

        // Set "isDraft" field on splits
        for (const split of expense.splits) {
          split.currentApprover = null;
          split.isDraft = isDraft;
          split.hasSplits = false;
        }
      }
    }
    return expenses;
  }

  private static setStatus(expense: IExpense, status: ExpenseStatusType) {
    expense.status = status;

    if (expense.splits) {
      expense.splits.forEach((s) => (s.status = status));
    }
  }

  private batchEventHandlers: Record<keyof IBatchEvent, EventHandler> = {
    addComment: (
      expense: IExpense,
      event: IDBEventItem,
      data: IAddCommentEventData,
      /* ctx: IContext, */
    ): Record<string, unknown> => {
      return {
        comment: data.comment,
        user: {
          ID: data.userID,
          fullName: data.userFullName,
        },
      };
    },
    // eslint-disable-next-line max-params
    addFlag: (
      expense: IExpense,
      event: IDBEventItem,
      data: any,
      ctx: IContext,
    ): Record<string, unknown> => {
      if (!expense.flags) expense.flags = [];
      const flagsToAdd = _.isArray(data.flag) ? data.flag : [data.flag];

      flagsToAdd.forEach((f) => {
        // Make sure to not add duplicate flags
        const match = expense.flags.find((f2) => f2.ID === f.ID);

        if (match) {
          ctx.logger.warn("ignoring duplicate addFlag", { f });
        } else {
          expense.flags.push(ensureFlagHasTitle( f ));
        }
      });

      return {
        ID: expense.ID,
        flag: flagsToAdd,
      };
    },
    approve: (
      expense: IExpense,
      event: IDBEventItem,
      data: any,
      /* ctx: IContext, */
    ): Record<string, unknown> => {
      expense.status = data.status;

      _.forEach(expense.splits, (split) => {
        split.orgID = expense.orgID;
        split.transactionID = expense.transactionID;
        split.postedDateTime = expense.postedDateTime;
        split.status = expense.status;
      });

      const pendingApprovers = (expense.approvers || []).filter((approver) =>
        ["pending", "conditional"].includes(approver.status),
      );
      if (data.status == "approved" && pendingApprovers.length) {
        pendingApprovers.forEach(
          (approver) => (approver.status = approver.userID == data.userID ? "approved" : "skipped"),
        );
      }

      // If org === Indirect && expense === Direct
      // set Expense.isOrgDirect = false
      // Has expense to be not have scheduledPayDateTime applied when reimbursement policy engine runs

      // Adding approvedDateTime
      expense.approvedDateTime = event.timeStamp;

      expense.approvedBy = data.approvedBy || null;
      expense.rejectedBy = data.rejectedBy || null;

      return { user: { ID: data.userID, fullName: data.userFullName } };
    },
    removeFlag: (
      expense: IExpense,
      event: IDBEventItem,
      data: any,
      /* ctx: IContext, */
    ): Record<string, unknown> => {
      if (data.flagID) {
        const flagsToRemove = _.isArray(data.flagID) ? data.flagID : [data.flagID];
        if (!expense.flags) expense.flags = [];
        _.remove(expense.flags, (flag) => _.includes(flagsToRemove, flag.ID));

        return {
          ID: expense.ID,
          flagID: flagsToRemove,
        };
      }
      return {};
    },
    reject: (
      expense: IExpense,
      event: IDBEventItem,
      data: any,
      /* ctx: IContext, */
    ): Record<string, unknown> => {
      ExpensesProjector.setStatus(expense, data.status);

      if (expense.approvers && expense.approvers.length > 0) {
        const approver = expense.approvers.find((a) => a.userID == data.userID);

        if (approver) {
          approver.dateTime = event.timeStamp;
          approver.status = data.status;
        }
      }

      if (expense.fields?.reimbursement?.scheduledPaymentDateTime) {
        delete expense.fields.reimbursement.scheduledPaymentDateTime;
      }

      // Update the rejectedDateTime
      expense.rejectedDateTime = event.timeStamp;

      expense.rejectedBy = data.rejectedBy || null;
      expense.approvedBy = data.approvedBy || null;

      return { user: { ID: data.userID, fullName: data.userFullName } };
    },
    sendBack: (
      expense: IExpense,
      event: IDBEventItem,
      data: ISendBackEventData,
      /* ctx: IContext, */
    ): Record<string, unknown> => {
      ExpensesProjector.setStatus(expense, data.status);

      // Update the sentBackDateTime
      expense.sentBackDateTime = event.timeStamp;

      // Add/Update sentBack field on expense
      delete expense.sentBack;
      const sentBack: ISentBack = {
        timeStamp: event.timeStamp,
      };
      if (data.type) {
        sentBack.type = data.type;
      }

      if (data.message) {
        sentBack.message = data.message;
      }

      expense.sentBack = sentBack;

      // Make sure we clear timestamps for reject/approve events
      if (expense.fields?.reimbursement?.scheduledPaymentDateTime) {
        delete expense.fields.reimbursement.scheduledPaymentDateTime;
      }
      delete expense.rejectedDateTime;
      delete expense.approvedDateTime;
      delete expense.approvers;

      return {
        user: { ID: data.userID, fullName: data.userFullName },
        message: data.message,
        type: data.type,
      };
    },
    setApprover: (
      expense: IExpense,
      event: IDBEventItem,
      data: any,
      /* ctx: IContext, */
    ): Record<string, unknown> => {
      const values: any = {
        user: {
          ID: data.userID,
          fullName: data.userFullName,
        },
      };

      if (data.approver) {
        //Update the projection.
        const approverID = _.get(data, "approver.ID");
        if (approverID) {
          expense.currentApprover = { user: data.approver };
        } else {
          delete expense.currentApprover;
        }

        //Update the audit trail.
        values.approver = data.approver;
      } else {
        //Update the projection.
        expense.currentApprover = { costCenter: data.costCenter };

        //Update the audit trail.
        values.costCenter = data.costCenter;
      }

      return values;
    },
    update: (
      origExpense: IExpense,
      event: IDBEventItem,
      data: any,
      /* ctx: IContext, */
    ): Record<string, unknown> => {
      //Make a copy of the data object so we can remove values that we don't want to
      //directly update on the expense, but we need for the audit log.
      //Changing the order of the code fixes CV3-1909.
      const values = _.cloneDeep(data);
      delete values.ID;
      delete values.userID;
      delete values.userFullName;
      //Now that the values are removed, we can update the expense.
      //If attendees were updated, then we need to explicitly set the value.
      //Lodash merge won't work if we're removing an item from the array.
      const expense = _.merge(origExpense, values);
      if (values.attendees) expense.attendees = values.attendees;
      if (values.approvers) expense.approvers = values.approvers;
      if (values.exportInfo) expense.exportInfo = values.exportInfo;
      if (values?.fields?.travel?.booking)
        _.set(expense, "fields.travel.booking", values.fields.travel.booking);

      const isReimbursable = values?.fields?.reimbursement?.isReimbursable;
      const reimbursementStatus = expense?.fields?.reimbursement?.status;
      if (isReimbursable === true && !reimbursementStatus) {
        expense.fields.reimbursement.status = "Unpaid";
      } else if (isReimbursable === false && reimbursementStatus === "Unpaid") {
        delete expense.fields.reimbursement.status;
      }

      if (expense.isOOP && values.dateTime) {
        expense.postedDateTime = values.dateTime;
        expense.isTransactionSettled = true;
      }

      ExpensesProjector.moveMileageFromCustomFieldsToFields(expense);

      //Checking if user wants to remove splits
      if (values.splits !== undefined) {
        if (values.splits.length === 0) {
          expense.splits = [];
        } else {
          expense.splits = values.splits;

          _.forEach(expense.splits, (split) => {
            split.isASplit = true;
            split.status = expense.status;
            split.hasReceiptAffidavit = !!expense.receiptAffidavit?.receiptAffidavitAvailable;
          });
        }

        // CV3-9836 not storing splits in expense.events to reduce expense object size
        delete values.splits;
        values.lastSplitsUpdatedDateTime = Time.now();
      }

      values.user = { ID: data.userID, fullName: data.userFullName };
      return values;
    },
    submit: (
      expense: IExpense,
      event: IDBEventItem,
      data: any,
      /* ctx: IContext, */
    ): Record<string, unknown> => {
      ExpensesProjector.setStatus(expense, data.status);
      const isOrgDirectPolicy = data.fields?.reimbursement?.isOrgDirectPolicy;
      if (isOrgDirectPolicy !== undefined) {
        // @ts-expect-error TS18048
        expense.fields.reimbursement.isOrgDirectPolicy = isOrgDirectPolicy;
      }

      if (expense.splits) {
        _.forEach(expense.splits, (split) => {
          split.orgID = expense.orgID;
          split.transactionID = expense.transactionID;
          split.postedDateTime = expense.postedDateTime;
          split.status = expense.status;
        });
      }

      // Adding submittedDateTime
      expense.submittedDateTime = event.timeStamp;

      return { user: { ID: data.userID, fullName: data.userFullName } };
    },
  };

  private static moveMileageFromCustomFieldsToFields(expense: IExpense): void {
    if (!expense.isMileage) {
      return;
    }

    if (
      !_.has(expense, "fields.mileage") &&
      (_.has(expense, "customFields.distance") || _.has(expense, "customFields.distanceUnits"))
    ) {
      _.set(expense, "fields.mileage.distance", _.get(expense, "customFields.distance", 0));
      _.set(
        expense,
        "fields.mileage.distanceUnits",
        _.get(expense, "customFields.distanceUnits", null),
      );
      if (_.has(expense, "customFields.distanceMode")) {
        _.set(
          expense,
          "fields.mileage.distanceMode",
          _.get(expense, "customFields.distanceMode", null),
        );
      }

      ExpensesProjector.removeMileageFieldsFromCustomFields(expense);
    } else if (
      _.has(expense, "fields.mileage") &&
      (_.has(expense, "customFields.distance") || _.has(expense, "customFields.distanceUnits"))
    ) {
      if (
        _.has(expense, "customFields.distanceMode") &&
        !_.has(expense, "fields.mileage.distanceMode")
      ) {
        _.set(
          expense,
          "fields.mileage.distanceMode",
          _.get(expense, "customFields.distanceMode", null),
        );
      }
      if (
        _.has(expense, "customFields.distanceUnits") &&
        !_.has(expense, "fields.mileage.distanceUnits")
      ) {
        _.set(
          expense,
          "fields.mileage.distanceUnits",
          _.get(expense, "customFields.distanceUnits", null),
        );
      }
      ExpensesProjector.removeMileageFieldsFromCustomFields(expense);
    }
  }

  private static removeMileageFieldsFromCustomFields(expense: IExpense): void {
    ["distance", "distanceMode", "distanceUnits", "route", "isRoundTrip"].forEach(
      (propertyPart) => {
        _.unset(expense, ["customFields", propertyPart]);
      },
    );
  }
}
