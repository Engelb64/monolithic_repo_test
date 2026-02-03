import { validate, type Operation } from "fast-json-patch";
import _ from "lodash";
import moment from "moment";

import {
  extract,
  inject,
  overrideService,
  type IInjection,
  type Service,
} from "@core/cache-injector";
import {
  BookingType,
  CardPresence,
  DistanceModeType,
  FlagSourceEnum,
  Forms,
  Merchants,
  Organizations,
  REVIEWED_STATUSES,
  UNSUBMITTED_OOP_STATUSES,
  Users,
  type IBatchEventData,
  type IBubble,
  type IExpense,
  type IExpenseEvent,
  type IFlag,
  type IOrganization,
  type ISplit,
  type TEventData,
  type TUserWithReimbursementExpenses,
} from "@core/center-sdk";
import {
  AccessChecker,
  ApiResponse,
  CIDError,
  Constraints,
  FeatureTogglesV2,
  Permissions,
  RoleCode,
  Time,
  Utils,
  type IContext,
  type IUser,
  type IUserCostCenter,
} from "@core/common";
import { EventStoreBase, isRetryableError, type IDBEventItem } from "@core/dynamodb";
import { isRetryableMongoError } from "@core/mongo";
import { PaymentType } from "@core/rule-builder";
import { EntityType, SemaphoreManager } from "@core/semaphore-manager";
import { Validators } from "@core/service";

import * as Const from "./../bulk-actions/consts";
import { Bubbles } from "./Bubbles";
import {
  AMOUNT_FLD,
  BILLING_CCY_AMT_RAW_FLD,
  BILLING_CCY_AMT_TOTAL_FLD,
  DEFAULT_EXCLUDED_NON_CLEARED_FIELDS_LIST,
  EXCHANGE_RATE_FLD,
  EXCLUDED_NON_CLEARED_MILEAGE_FIELDS_LIST,
  IS_TRAVEL_RELATED_FLD,
  ORIGINATING_CCY_AMT_RAW_FLD,
  ORIGINATING_CCY_AMT_TOTAL_FLD,
  TRAVELER_ID,
} from "./consts";
import { CostCenters, type ICostCenter } from "./CostCenters";
import { ExpenseForm, type IExpenseForm, type IFormField } from "./ExpenseForm";
import { ExpensePolicies, type IExpensePolicy } from "./ExpensePolicies";
import { ExpensesProjector } from "./ExpensesProjector";
import { ExpenseTypes } from "./ExpenseTypes";
import { Receipts } from "./Receipts";
import { MongoRepository } from "./repository/MongoRepository";
import { RepositoryProvider } from "./repository/RepositoryProvider";
import swagger from "./swagger.json";
import type { IExpenseStub } from "./TransactionHandlerBase";
import type { IExtendedExpense, IStaleAuthorizedParams } from "./Types";
import { ensureFlagHasTitle } from "./utils/flagTitleFix";

type ServiceKeys = "expenseTypeID" | "costCenterID" | "userID";

export type UpdateExpenseInternallyInput = {
  body: Partial<IExpense>;
  expense: IExtendedExpense;
  includePolicyForm: boolean;
  suppressEvents: boolean;
  flattenFields?: boolean;
  layoutV2?: boolean;
  orgID?: string;
  splitID?: string;
};

export type GetExpenseUpdatesHandler = ({
  expense,
  splitID,
  body,
}: {
  body: any;
  expense: IExtendedExpense;
  splitID?: string;
}) => Promise<Partial<IExtendedExpense>>;

export class Expenses {
  private static Pause = 500;
  private static readonly MAX_AMOUNT_VALUE = 1000000000;

  public static readonly EXPENSE_ENTITYTYPE: string = "expense";

  public static isEventImmediate(event: IDBEventItem): boolean {
    return EventStoreBase.isImmediate(event, Expenses.EXPENSE_ENTITYTYPE);
  }

  static async createNewExpenseObject(
    ctx: IContext,
    {
      user,
      body,
      ignorePolicyCheck,
    }: {
      body: IExpenseStub;
      user: IUser;
      ignorePolicyCheck?: boolean;
    },
  ): Promise<[IExpense, IExpenseForm, IOrganization]> {
    ctx.logger.verbose("Creating expense object");
    //Get the organization data for setting the currencyCode for the new expense with the organization's currencyCode
    const organization = await Organizations.getOrganization(user.orgID, ctx, true);

    //Try to determine the cost center for this user...
    let costCenter: IUserCostCenter | undefined;
    try {
      ctx.logger.verbose("Attempting to determine the cost center for the user....");
      const costCenters = await CostCenters.getForUser({
        orgID: user.orgID,
        userID: user.ID,
        ctx,
        useCache: true,
      });
      const defaultCostCenter = await CostCenters.getByID(
        user.orgID,
        // @ts-expect-error TS2345
        user.defaultCostCenter?.ID,
        ctx,
      );

      if (costCenters && costCenters.length === 1) {
        costCenter = costCenters[0]!;
      } else if (costCenters && costCenters.length > 1) {
        //Show the cost centers from which the user can spend.
        ctx.logger.verbose("User is a spender in the following costCenters", {
          costCenters: costCenters.map((cc) => cc.name),
        });

        if (user.defaultCostCenter && defaultCostCenter?.archived === false) {
          ctx.logger.verbose("User has default cost center", user.defaultCostCenter);
          costCenter = user.defaultCostCenter;
        } else {
          //Pick the first for now. Eventually we can use a default cost center property.
          costCenter = costCenters[0]!;
        }
      }

      if (costCenter) ctx.logger.info(`Setting cost center to ${costCenter.name}.`);
      else ctx.logger.info("Spender is not assigned to a cost center yet.");
    } catch (err) {
      ctx.logger.error(
        "Unexpected error getting cost centers. User will need to select manually.",
        { error: err },
      );
    }

    const expense: IExpense = {
      ID: body.ID || Utils.newID(),
      amount: body.amount,
      approvals: [],
      attendees: body.attendees || null,
      card: body.card,
      // @ts-expect-error TS2339
      costCenterID: costCenter ? costCenter.ID : null,
      currencyCode: organization.currencyCode || "USD",
      // @ts-expect-error TS2322
      dateTime: body.dateTime ? new Date(body.dateTime).toISOString() : null,
      // @ts-expect-error TS2322
      postedDateTime: body.postedDateTime ? new Date(body.postedDateTime).toISOString() : null,
      expenseTypeID: body.expenseTypeID || null,
      exportInfo: body.exportInfo,
      events: [],
      // @ts-expect-error TS2322
      flags: null,
      fields: body.fields ? _.cloneDeep(body.fields) : null,
      hasReceipts: body.hasReceipts || false,
      hasAutogeneratedReceipt: body.hasAutogeneratedReceipt || false,
      hasSplits: false,
      isASplit: body.isASplit || false,
      isOOP: body.isOOP || false,
      isMileage: body.isMileage || false,
      isPersonal: body.isPersonal || false,
      isTransactionSettled: body.isTransactionSettled,
      merchant: body.merchant || {
        categoryCode: body.merchantCategoryCode,
        name: body.merchantName!,
        rawName: body.merchantRawName!,
        ID: body.merchantID, // optional
        logoUri: body.logoUri,
      },
      ocrData: body.ocrData,
      orgID: user.orgID,
      policyID: body.policyID,
      formVersion: body.formVersion,
      requiresAttention: true, //Assume its incomplete for now. We'll check later in the function.
      relatedTransactions: body.relatedTransactions,
      status: "unsubmitted",
      splits: [],
      transactionID: body.transactionID, //We'll only get this from the card processor.
      transactionData: body?.transactionData, //We'll only get this from the card processor.
      merchantData: body?.merchantData, //We'll only get this from the card processor.
      userID: user.ID,
      userFullName: `${user.firstName} ${user.lastName}`,
      userFirstName: user.firstName,
      userLastName: user.lastName,
      paymentType: body.paymentType,
      typesOfReceipts: body.typesOfReceipts || [],
      // @ts-expect-error TS2322
      approvedBy: null,
      // @ts-expect-error TS2322
      rejectedBy: null,
    };

    // For splits all existing data will be passed in body.
    // User should be taken from parent expense, not from context
    if (expense.isASplit) {
      ctx.logger.verbose("Expense is a split, updating more fields");
      expense.costCenterID = body.costCenterID ?? expense.costCenterID;
      expense.customFields = body.customFields;
      expense.notes = body.notes;
      expense.purpose = body.purpose;
      // @ts-expect-error TS2322
      expense.userID = body.userID;
      // @ts-expect-error TS2322
      expense.userFullName = body.userFullName;
      expense.userFirstName = body.userFirstName;
      expense.userLastName = body.userLastName;
      expense.parent = body.parent;
      expense.merchant = body.parent?.merchant || expense.merchant;
    }

    //Get the policy for the expense.
    let form: IExpenseForm | null = null;
    try {
      form = await Expenses.getForm(ctx, { orgID: user.orgID, expense, skipValues: false });
      ctx.logger.info(
        `Form assigned to an expense ${expense.ID} is ${form.ID} version ${form.createdDateTime}`,
      );
      expense.policyID = form.ID;
      expense.notReadyToSubmitReason = form.notReadyToSubmitReason ?? null;
      expense.formVersion = form.createdDateTime;

      //Use the form data from the policy to get values from the request and set on the expense.
      const shouldReevaluateForm = await ExpenseForm.useFormToSetValues(ctx, {
        body,
        form,
        expense,
        event: null,
      });

      if (shouldReevaluateForm) {
        ctx.logger.info("Default values have changed. Reevaluating form");
        delete expense.notReadyToSubmitReason;
        const updatedForm = await Expenses.getForm(ctx, { orgID: user.orgID, expense });
        // Form ID can not change after expense was created unless isPersonal is changed by user
        // We also don't expect form to change between 2 calls from same invocation
        expense.notReadyToSubmitReason = updatedForm.notReadyToSubmitReason ?? null;
        form.notReadyToSubmitReason = updatedForm.notReadyToSubmitReason ?? null;
      }

      // Now that we know the full state of the expense, we can determine if it is ready to be submitted.
      // Not required for splits
      if (
        !expense.isASplit &&
        (await ExpensePolicies.isReadyToSubmit(ctx, {
          expense,
          form,
          orgID: user.orgID,
        })) === true
      ) {
        expense.requiresAttention = false;
        expense.status = "readyToSubmit";
      }
    } catch (err) {
      ctx.logger.warn("Error assigning expense policy error: ", { error: err });
      // For card transactions, incomplete expense record is preferred over missing one
      // we allow skipping form policy checks
      if (!ignorePolicyCheck) {
        throw err;
      }
    }

    delete expense.parent;

    // There is a chance that form is undefined if there was a problem loading it and ignorePolicyCheck==true
    return [expense, form!, organization];
  }

  static async writeCreateEvent(expense: IExpense, ctx): Promise<IExpense | null> {
    return await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: ctx.user.orgID,
      eventType: "create",
      data: expense,
    });
  }

  static async deleteSnapshot({
    ctx,
    expenseID,
    note,
  }: {
    ctx: IContext;
    expenseID: string;
    note: string;
  }) {
    ctx.logger.verbose(`Deleting snapshot for expense ${expenseID}...`);
    await RepositoryProvider.getInstance(ctx).delete({ expenseID, note });
  }

  static async getByID(
    ctx: IContext,
    {
      orgID,
      expenseID,
      skipInjection = true,
      injectBubble = false,
    }: {
      expenseID: string;
      orgID: string;
      injectBubble?: boolean;
      skipInjection?: boolean;
    },
  ): Promise<IExpense | null> {
    ctx.logger.verbose(`Getting current snapshot for ${expenseID} in org ${orgID}..`);
    let expense = await RepositoryProvider.getInstance(ctx).get(expenseID);

    // If CR wants to touch an expense and gives an mismatching orgID, we need to detect that
    // when we are getting the expense and send back a 404.
    if (expense && _.get(expense, "orgID") && _.get(expense, "orgID") !== orgID) {
      ctx.logger.warn(
        `Expense ${expenseID} orgID mismatch. Expected: ${orgID}, Found: ${_.get(expense, "orgID")}`,
      );
      return null;
    }

    // NOTE: Do we want to store the timestamps on the expense or in the map entry for each expense?
    try {
      if (expense) {
        ctx.logger.verbose(`Inject names into expense ${expenseID} in org ${orgID}...`);
        if (!skipInjection) {
          await Expenses.injectNames(ctx, { orgID, expenses: [expense] });
        }
        Expenses.mirrorMileageFields([expense], ctx);
        expense = Expenses.consolidateTravelData(expense);

        if (injectBubble) {
          const org = await Organizations.getOrganization(orgID, ctx, true);
          this.injectBubble(ctx, {
            org,
            expense,
          });
        }
      } else {
        ctx.logger.warn(`expense ${expenseID} not found!`);
      }

      const canViewExpense =
        !!expense &&
        (Expenses.isPermittedByConstrains(ctx, expense, "read") || ctx.user.hasRole(RoleCode.EA));
      return canViewExpense ? expense : null;
    } catch (err) {
      ctx.logger.error("getByID failed with", { error: err });
      return null;
    }
  }

  static async getReimbursementExpensesByOrgID(
    ctx: IContext,
    {
      orgID,
      status,
      userID = null,
      targetDateTime = null,
    }: {
      orgID: string;
      status: string[];
      targetDateTime?: string | null;
      userID?: string | null;
    },
  ): Promise<TUserWithReimbursementExpenses[]> {
    try {
      return await RepositoryProvider.getInstance(ctx).getReimbursementExpensesByOrgID(ctx, {
        orgID,
        status,
        userID,
        targetDateTime,
      });
    } catch (e) {
      ctx.logger.error("Error fetching and parsing reimbursement expenses", {
        error: CIDError.exposeErrorProperties(e),
      });
      return [];
    }
  }

  static async getReimbursementExpensesByOrgIDForReport(ctx: IContext, orgID) {
    try {
      ctx.logger.verbose("Fetching reimbursement expenses with a pending transfer report");
      const expenses = await new MongoRepository(
        ctx,
      ).getOnlyReimbursementPendingTransfersExpensesForReport(orgID);
      return expenses;
    } catch (e) {
      ctx.logger.error("Error fetching and parsing reimbursement expenses for report", {
        error: e,
      });
    }
  }

  static async removeStaleAuthorizedExpenses(
    params: IStaleAuthorizedParams[],
    ctx: IContext,
  ): Promise<number[]> {
    const userToggles = _.cloneDeep(ctx.user.toggles);
    const globalOrgID = ctx.user.orgID;
    const deletedExpenses: number[] = [];
    for (const param of params) {
      ctx.logger.verbose(
        `Removing pendingSettlement Expenses over ${param.daysOld} days old and amount <= ${
          param.amount || "any"
        }`,
      );
      let count = 0;
      try {
        const staleExpenseIDs = await new MongoRepository(ctx).getPendingSettleExpenseIDs(param);
        ctx.logger.verbose(`Have been received ${staleExpenseIDs.length} expenses from MongoDB`);
        const staleExpenseIDsByOrgID = _.groupBy(_.uniqBy([...staleExpenseIDs], "ID"), "orgID");
        for (const orgID of Object.keys(staleExpenseIDsByOrgID)) {
          const toggles = await FeatureTogglesV2.getForOrg(orgID, ctx);
          if (!!param.featureFlag && !toggles.includes(param.featureFlag)) {
            ctx.logger.verbose("Skipping state auth cleanup, featureFlag is not enabled", {
              orgID,
              ...param,
            });
            continue;
          }
          ctx.logger.verbose(`Handling expenses for ${orgID} org...`, { param });
          ctx.user.toggles = toggles;
          ctx.user.orgID = orgID;

          for (const { ID: expenseID } of staleExpenseIDsByOrgID[orgID] ?? []) {
            try {
              await Utils.retry(
                async () => {
                  const changeStreamTime = Date.now();
                  // FS-341 This loop can be slow. Make sure we're always interacting with the most recent
                  // copy of the expense, and that it's still stale before deleting it.
                  const expense = await this.getByID(ctx, { orgID, expenseID });
                  if (!expense?.isPendingSettle) {
                    return;
                  }
                  if (param.amount && expense.amount > param.amount) {
                    return;
                  }

                  ctx.logger.verbose(`Deleting stale pendingSettlement expense: ${expense.ID}`);
                  await Expenses.writeDeleteEvent({
                    ctx,
                    expense,
                    note: "stale pendingSettlement",
                    changeStreamTime,
                  });
                  count++;
                  await Utils.wait(this.Pause);
                },
                (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
              );
            } catch (e) {
              ctx.logger.warn(`Error deleting stale pendingSettlement expense ${expenseID}`, {
                error: CIDError.exposeErrorProperties(e),
              });
            }
          }
        }
        ctx.user.toggles = userToggles;
        ctx.user.orgID = globalOrgID;
        ctx.logger.verbose(
          `Removed ${count} pendingSettlement Expenses over ${
            param.daysOld
          } days old and amount <= ${param.amount || "any"}`,
        );
      } catch (e) {
        ctx.logger.error("Error removing stale pendingSettlement Expenses", {
          error: CIDError.exposeErrorProperties(e),
        });
      }

      deletedExpenses.push(count);
    }
    return deletedExpenses;
  }

  static async getForm(
    ctx: IContext,
    {
      orgID,
      expense,
      prioritizeRole,
      skipValues = true,
    }: {
      expense: IExpense;
      orgID: string;
      prioritizeRole?: RoleCode;
      skipValues?: boolean;
    },
  ): Promise<IExpenseForm> {
    // form returns distance and distanceUnits with old property for expense service. Be careful.
    // layout V1 does not support new property.
    // we will remove when all customers switch to the new format distance fields.
    const policies: IExpensePolicy[] = await ExpensePolicies.getForForm(ctx, {
      orgID,
      expense,
      prioritizeRole,
      skipValues,
    });
    const form = policies?.[0]?.form;
    if (!form) {
      ctx.logger.error(
        `Form for expense ${expense?.ID} in undefined. This should have never happened`,
      );
      throw `Form for expense ${expense?.ID} in undefined. This should have never happened`;
    }

    return form;
  }

  static async getProjection(orgID, ctx: IContext) {
    ctx.logger.verbose("Loading all events from event store...");
    const eventStore = ctx.params?.eventStoreClient;
    const events = await eventStore.getEvents(orgID, ctx);

    return await ExpensesProjector.project(null, events, ctx);
  }

  // Where form is from the `forms` service and the basic fields
  static async updateBasedOnForm(
    ctx: IContext,
    {
      orgID,
      expense,
      updates,
      storeChanges = true,
      prioritizeRole,
      oldExpense,
    }: {
      expense: IExpense;
      orgID: string;
      updates: any;
      oldExpense?: IExpense;
      prioritizeRole?: RoleCode;
      storeChanges?: boolean;
    },
  ): Promise<[IExpense, IExpenseForm, any]> {
    let data: Partial<IExpense> = {};
    if (updates.relatedTransactions) {
      data.relatedTransactions = updates.relatedTransactions;
    }

    if (updates?.transactionData) {
      data.transactionData = updates.transactionData;
    }
    if (updates?.merchantData) {
      data.merchantData = updates.merchantData;
    }

    // TODO revisit placement of this at a later time
    if (updates.fields?.reimbursement?.scheduledPaymentDateTime) {
      _.set(
        data,
        "fields.reimbursement.scheduledPaymentDateTime",
        updates.fields.reimbursement.scheduledPaymentDateTime,
      );
    }

    const isPersonalChanged = "isPersonal" in updates && updates.isPersonal !== expense.isPersonal;
    const couldPolicyHaveChanged =
      isPersonalChanged ||
      ("expenseTypeID" in updates && updates.expenseTypeID !== expense.expenseTypeID);

    if (updates.postedDateTime && updates.postedDateTime !== expense.postedDateTime) {
      data.postedDateTime = updates.postedDateTime;
    }

    // For mileage expenses ignore amount from request updates, will be recalculated from form.
    if (expense.isMileage) {
      delete updates.amount;
    }

    if (
      !_.isNil(_.get(updates, "customFields.distance")) &&
      _.isNil(_.get(updates, "fields.mileage.distance"))
    ) {
      _.set(updates, "fields.mileage.distance", _.get(updates, "customFields.distance"));
    }

    const predictedExpense = _.merge({}, expense, updates);
    Expenses.mirrorMileageFields([predictedExpense], ctx);
    delete predictedExpense.notReadyToSubmitReason;
    // Get the Form for the updated Expense
    const predictedForm = await Expenses.getForm(ctx, {
      orgID,
      expense: predictedExpense,
      prioritizeRole,
      skipValues: false,
    });
    expense.notReadyToSubmitReason = predictedForm.notReadyToSubmitReason ?? null;

    const { isOOP, policyID, ID, requiresAttention, status } = expense;
    const directUpdateProperties: Record<string, boolean> = {
      hasSplits: !isOOP || ctx.user.hasToggle("forms.oop.splits"),
      merchant: Boolean(isOOP),
      notes: true,
      splits: !isOOP || ctx.user.hasToggle("forms.oop.splits"),
      exportInfo: true,
      hasPersonalSplits: true,
      typesOfReceipts: true,
      hasTravelRelatedMerchant: true,
    };

    let snapshot: IExpense = _.cloneDeep(expense);
    for (const key in updates) {
      ctx.logger.verbose(`Key to update ${key}`);
      if (directUpdateProperties[key]) {
        _.set(snapshot, key, updates[key]);
        _.set(data, key, updates[key]);
      }
    }

    //If the policy changed, then update the expense and the event data.
    if (predictedForm.ID !== policyID) {
      const oldForm = await Expenses.getForm(ctx, {
        orgID,
        expense,
      });
      if (policyID && oldForm.ID !== policyID) {
        ctx.logger.warn(
          `Previous expense state does not evaluate to the same form ${policyID} as it did before. Now it evaluates to ${oldForm.ID}`,
        );
      }
      snapshot = Expenses.clearFieldsFromOldForm(ctx, {
        newForm: predictedForm,
        oldForm,
        expense: snapshot,
      });

      data.policyID = predictedForm.ID;
    }

    //Use the expense form metadata to update the expense and the event.
    //We need to update the expense so we can determine the status of the expense.
    //We need to update the event to save it in the database.
    const shouldReevaluateForm = await ExpenseForm.useFormToSetValues(ctx, {
      body: updates,
      form: predictedForm,
      expense: snapshot,
      event: data,
    });
    
    // Ensure customFields from updates are included in data if they were set
    // Store the customFields we want to preserve before clearUnusedFields
    const customFieldsToPreserve = updates.customFields && typeof updates.customFields === "object" 
      ? { ...updates.customFields } 
      : null;
    
    if (customFieldsToPreserve) {
      if (!data.customFields) {
        data.customFields = {};
      }
      // Merge customFields from updates into data
      Object.assign(data.customFields, customFieldsToPreserve);
      // Also ensure snapshot has the updated customFields
      if (!snapshot.customFields) {
        snapshot.customFields = {};
      }
      Object.assign(snapshot.customFields, customFieldsToPreserve);
    }
    
    snapshot = await Expenses.clearUnusedFields(ctx, {
      orgID,
      expense: snapshot,
      form: predictedForm,
    });
    
    // After clearUnusedFields, restore any customFields that were set via API
    // clearUnusedFields only removes fields that are in the form and hidden,
    // but we want to preserve customFields set via API even if not in form
    
    if (customFieldsToPreserve) {
      if (!snapshot.customFields) {
        snapshot.customFields = {};
      }
      // Restore customFields that were set via API
      Object.assign(snapshot.customFields, customFieldsToPreserve);
      // Also ensure data has them
      if (!data.customFields) {
        data.customFields = {};
      }
      Object.assign(data.customFields, customFieldsToPreserve);
    }

    // update notReadyToSubmitReason when fields.travel.travelerID was set dynamically based on spender of the expense
    if (
      !_.isEqual(snapshot.fields?.travel, predictedExpense.fields?.travel) ||
      shouldReevaluateForm
    ) {
      ctx.logger.verbose(
        "Travel fields or default values have changed. Requesting updated form...",
      );
      delete snapshot.notReadyToSubmitReason;
      const updatedForm = await Expenses.getForm(ctx, {
        orgID,
        expense: snapshot,
      });
      snapshot.notReadyToSubmitReason = updatedForm.notReadyToSubmitReason ?? null;
      predictedForm.notReadyToSubmitReason = updatedForm.notReadyToSubmitReason;
    }

    if (isOOP && !_.isEmpty(snapshot?.splits)) {
      snapshot.splits.forEach((split) => {
        split.merchant = snapshot.merchant;
        split.dateTime = snapshot.dateTime;
        split.postedDateTime = snapshot.postedDateTime;
      });
    }

    if (!_.isEmpty(snapshot.splits)) {
      // Expenses projector overwrites entire splits array from event data.
      // This code prevents changes into snapshot that are not reflected in event from being lost
      // Example of such data is a version and ID of a form that was last evaluated on each split
      data.splits = snapshot.splits;
    }

    if (_.isEmpty(data)) {
      ctx.logger.verbose("Nothing to update on expense. Skipping update...");
      return [snapshot, predictedForm, null];
    }

    data = {
      ...data,
      ID,
      userID: ctx.user.ID,
      userFullName: `${ctx.user.firstName} ${ctx.user.lastName}`,
      userFirstName: ctx.user.firstName,
      userLastName: ctx.user.lastName,
    };

    //Now that we know the full state of the expense, we can determine if it is ready to be submitted.
    if (snapshot.status === "unsubmitted" || snapshot.status === "readyToSubmit") {
      if (
        snapshot.fields?.forex?.exchangeRate &&
        snapshot.fields?.forex?.exchangeRate !== 1 &&
        snapshot.fields?.forex?.originatingCurrency?.name !==
          snapshot.fields?.forex?.billingCurrency?.name
      ) {
        Expenses.distributeForexOffsetAmountInSplits(ctx, {
          expense: snapshot,
          updatedExpense: updates,
          splitID: null,
        });
      }

      const isReadyToSubmit = await ExpensePolicies.isReadyToSubmit(ctx, {
        expense: snapshot,
        form: predictedForm,
        orgID,
      });
      const splitsIn = Expenses.checkSplitsIn(snapshot);
      if (isReadyToSubmit === true && splitsIn === null) {
        if (requiresAttention !== false) {
          data.requiresAttention = false;
        }
        if (status !== "readyToSubmit") {
          data.status = "readyToSubmit";
        }
      } else {
        if (requiresAttention !== true) {
          data.requiresAttention = true;
        }
        if (status !== "unsubmitted") {
          data.status = "unsubmitted";
        }
      }
    }

    // prevent conflict between personal and split expense
    const splitUpdates = _.get(updates, "splits", []);
    const updatesHaveSplits = _.isArray(splitUpdates) && !_.isEmpty(splitUpdates);
    const updatesHaveIsPersonal = _.get(updates, "isPersonal", false);

    if (updatesHaveSplits || updatesHaveIsPersonal) {
      const actualExpense = await Expenses.getByID(ctx, {
        orgID,
        expenseID: ID!,
        skipInjection: false,
      });
      if (updatesHaveIsPersonal && _.get(actualExpense, "hasSplits", false)) {
        throw ApiResponse.invalidRequest("Not possible to make personal split expense");
      } else if (updatesHaveSplits && _.get(actualExpense, "isPersonal", false)) {
        ctx.logger.verbose("Has split updates, set isPersonal to false!");
        snapshot.isPersonal = false;
        data.isPersonal = false;
      }
    }

    let eventData: TEventData = data;
    let eventType = "update";
    // TODO: Deprecate when flag rules migrated to Policies service
    if (couldPolicyHaveChanged) {
      const removedFlags = Expenses.removeFlags(snapshot);

      if (removedFlags) {
        ctx.logger.verbose("Legacy policy could have changed. Removing flag(s)", { removedFlags });

        eventType = "batch";
        eventData = {
          ID: snapshot.ID,
          batch: {
            update: data,
            removeFlag: {
              ID: snapshot.ID,
              flagID: removedFlags,
            },
          },
        } as IBatchEventData;
      }
    }

    if (storeChanges) {
      // Finally, write the event to the event store.
      const updatedSnapshot = await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
        orgID,
        eventType,
        data: eventData,
        snapshot,
        oldExpense,
        skipRetry: true,
      });
      if (!updatedSnapshot) {
        throw new CIDError(
          `Unexpected null response from writeEventAndSnapshot for expense ID ${snapshot.ID}`,
        );
      }

      snapshot = updatedSnapshot;
    }

    return [snapshot, predictedForm, eventData];
  }

  private static removeFlags(expense) {
    // Clear all the flags set by old policy since policyID has changed
    const removedFlags: string[] = [];
    if (expense.flags) {
      const flags: IExpense["flags"] = [];
      expense.flags.forEach((flag) => {
        if (flag.source && flag.source === FlagSourceEnum.policy) {
          removedFlags.push(flag.ID);
        } else {
          flags.push(flag);
        }
      });
      expense.flags = flags;
    }

    if (expense.splits && expense.splits.length > 0) {
      expense.splits.forEach((split) => (split.flags = []));
    }

    return removedFlags.length > 0 ? removedFlags : null;
  }

  static getTimeStampOfLastEvent(expense) {
    return expense.events.length === 0 ? expense.createdDateTime : expense.events.at(-1).timeStamp;
  }

  // NOT undefined
  static isNullOrEmptyString(value: any): boolean {
    return value === "" || value === null;
  }

  static async update(
    ctx: IContext,
    {
      updateExpenseInput,
      getUpdatesFunc,
      prioritizeRole,
    }: {
      getUpdatesFunc: GetExpenseUpdatesHandler;
      updateExpenseInput: UpdateExpenseInternallyInput;
      immediate?: boolean;
      prioritizeRole?: RoleCode;
    },
  ) {
    const { orgID, ID } = ctx.user;

    const {
      expense,
      includePolicyForm,
      suppressEvents,
      splitID,
      body,
      layoutV2 = false,
      flattenFields = false,
    } = updateExpenseInput;
    const oldExpense = _.cloneDeep(expense);

    // Check if user try to edit a expense after own approval
    const approvers = _.get(expense, "approvers", []);
    if (
      !ctx.callerHasAdminAccess() &&
      approvers.find((approver) => approver.userID === ID)?.status === "approved"
    ) {
      throw ApiResponse.invalidRequest("User cannot edit a expense after own approval.");
    }

    if (!Expenses.isPermittedByConstrains(ctx, oldExpense)) {
      throw ApiResponse.forbidden();
    }

    // Check if expense has status "rejected" and calling user is the spender on the expense and does not have permission to approve/reject his own expenses
    // In that case return an error
    if (expense.status === "rejected") {
      const costCenterIDs = await CostCenters.getIDsForApprover(orgID, ID, ctx);
      if (
        ID === expense.userID &&
        !Expenses.canApproveOrReject(ctx, {
          costCenterIDs,
          expense,
          user: ctx.user,
        })
      ) {
        throw ApiResponse.invalidRequest("User cannot edit a rejected expense.");
      }
    } // Only Finance Managers can edit archived expenses

    // Check if expense has status "readyToPost" (archived) and calling user is not an FM
    if (expense.status === "readyToPost" && !ctx.user.hasRole(RoleCode.FM)) {
      throw ApiResponse.invalidRequest(
        "Cannot edit archived expenses. Only Finance Managers can modify archived expenses.",
      );
    }

    try {
      const updates = await getUpdatesFunc({ expense, splitID, body });
      // Handling splits on expenses when both originatingCurrency and billingCurrency are the same
      if (
        expense.fields?.forex?.exchangeRate !== 1 &&
        expense.fields?.forex?.originatingCurrency?.name !==
          expense.fields?.forex?.billingCurrency?.name
      ) {
        Expenses.distributeForexOffsetAmountInSplits(ctx, {
          expense,
          updatedExpense: updates,
          splitID,
        });
      }
      // Check if updates has a dateTime. If so, make sure it's a valid date.
      if ("dateTime" in updates) {
        const momentFmtStr = "YYYY-MM-DDTHH:mm:ss.SSSZ"; // MomentJS date format string
        const date = moment(updates.dateTime, momentFmtStr, true);

        // if not valid...
        if (!date.isValid()) {
          throw ApiResponse.invalidRequest("Expense date must be a valid ISO date string.");
        }
      }

      // Check if the updates have an amount. If so, make sure it's less than the existing $10 million limit.
      if ("amount" in updates) {
        if (updates.amount === 0 && expense?.splits?.length) {
          throw ApiResponse.invalidRequest("Split expense amount can not be equal 0");
        }
        if (updates.amount && updates.amount > this.MAX_AMOUNT_VALUE) {
          throw ApiResponse.invalidRequest(
            "The amount of the expense must not exceed $10 million.",
          );
        }
      }

      //Create the expense event in the database.
      ctx.logger.verbose(`Updating expense ${expense.ID}...`);
      // eslint-disable-next-line prefer-const
      let [updatedExpense, policyForm] = await Expenses.updateBasedOnForm(ctx, {
        orgID,
        expense,
        updates,
        storeChanges: true,
        prioritizeRole,
        oldExpense,
      });
      // Code beyond this point is not persisted in the DB
      updatedExpense = Expenses.removePrivateProperties(updatedExpense, suppressEvents);
      const updatedExpenseAsArray = [updatedExpense];
      Expenses.removeForexFields(updatedExpense, ctx);
      Expenses.removeTravelRelatedFields(updatedExpense, ctx);
      Expenses.mirrorMileageFields(updatedExpenseAsArray, ctx);

      if (flattenFields) {
        await Expenses.flattenExpensesFields(updatedExpenseAsArray, ctx);
      }

      const org = await Organizations.getOrganization(orgID, ctx, true);

      await Expenses.injectReimbursementStatus(updatedExpenseAsArray, ctx);
      Expenses.injectBubbles(ctx, {
        org,
        expenses: updatedExpenseAsArray,
      });

      if (layoutV2 && splitID) {
        ctx.logger.verbose(`Requested layout V2 response, only returning single split ${splitID}`);
        // @ts-expect-error TS2322
        updatedExpense = updatedExpense.splits?.find((split) => split.ID === splitID);
        if (!updatedExpense) {
          ctx.logger.error(`Split ${splitID} not found on the expense ${expense.ID}`);
          throw ApiResponse.notFound("Invalid split ID.");
        }
      }

      return {
        statusCode: 200,
        body: _.merge(
          {
            ...updatedExpense,
          },
          includePolicyForm ? { policyForm } : {},
        ),
      };
    } catch (error) {
      /*
				For API calls, API.updateExpenseInternal catches the error and calls itself to retry.
				We don't want a service-driven retry for SQS because it has it's own protocol for retries.
				See https://docs.aws.amazon.com/lambda/latest/operatorguide/sqs-retries.html
			*/
      ctx.logger.error("Error in updating", { error });
      throw error;
    }
  }

  static convertPatchToUpdate(ops: Operation[]) {
    const result = {};
    const validationErrors = validate(ops);

    if (validationErrors) {
      throw ApiResponse.invalidRequest(validationErrors);
    }

    for (const op of ops) {
      if (op.op === "add" || op.op === "replace") {
        const lodashPath = op.path.split("/").filter((part) => !!part);
        _.set(result, lodashPath, op.value);
      } else {
        throw ApiResponse.invalidRequest(`"${op.op}" operation is not supported by this endpoint.`);
      }
    }

    return result;
  }

  static async getUpdates(ctx: IContext, expense: IExpense, body) {
    ctx.logger.info("Getting updates");
    /* Predict what the expense would look like so we can use that to determine
		which form should be applied before we start diffing. Once we have it,
		Check if requested updates would change the current expense. If not,
		then stop processing so we don't incur DB costs, add unneccesary events,
		and keep the expense event log clean. */
    ctx.logger.info("Checking if request contains values that would change the expense...");

    const policyForm = await Expenses.getForm(ctx, {
      orgID: expense.orgID!,
      expense,
      skipValues: true,
    });
    ctx.logger.info("Expense form found.", { policyForm });
    const updates: IExpense = await Expenses.getUpdatesBasedOnForm(ctx, {
      expense,
      form: policyForm,
      request: body,
    });

    if (updates) {
      const customFieldsValidationResult = ExpenseForm.validatePolicyDefinedFieldType(
        body,
        policyForm,
      );
      if (customFieldsValidationResult.length !== 0) {
        throw ApiResponse.invalidRequest(customFieldsValidationResult.join("\n"));
      }
      if (
        updates.dateTime &&
        // @ts-expect-error TS2531
        Time.normalizeDate(updates.dateTime) > Time.normalizeDate(Time.now())
      ) {
        throw ApiResponse.invalidRequest(`Date is in the future: ${updates.dateTime}`);
      }
      ctx.logger.info("Request would change data on the expense.", { updates });
    } else {
      ctx.logger.info(
        "Request would not change any values. We will not write an event to the database.",
      );
      return {};
    }

    // Splits validation
    if (_.isEmpty(updates.splits) === false) {
      if (expense.parent) {
        throw ApiResponse.invalidRequest("A split cannot be split further.");
      }

      if (!expense.isTransactionSettled) {
        throw ApiResponse.invalidRequest("A pending expense cannot be split.");
      }

      // Normalize splits: remove nested splits property if it's empty/undefined to avoid false positives
      // This allows test fixtures and API clients to send split objects without triggering nested-split validation
      for (const split of updates.splits) {
        if (
          (split as any).splits &&
          (!Array.isArray((split as any).splits) || (split as any).splits.length === 0)
        ) {
          delete (split as any).splits;
        }
      }

      const arrayOfSplitExpenses: ISplit[] = [];
      for (const split of updates.splits) {
        // Terrible workaround of CV3-15994: Unable to submit splits on Mobile clients
        // merchantName is not present in the request, instead there is merchant.name
        // merchantName is not even on IExpense, no wonder clients don't have it.
        (split as any).merchantName = (split as any).merchantName || split.merchant?.name;
        const errors = Validators.SchemaValidator.validate(
          split,
          swagger.definitions.PostExpenseRequest,
        );
        if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message);
        const splitExpense = await Expenses.getSplitUpdates(ctx, expense, split);
        arrayOfSplitExpenses.push(splitExpense);

        if (updates.exportInfo) {
          const splitErrors = _.get(updates, `exportInfo.splitsErrors.${split.ID}`);
          split.exportInfo = {
            // @ts-expect-error TS2322
            errors: splitErrors,
            exportDateTime: updates.exportInfo.exportDateTime,
            status: _.isEmpty(splitErrors) ? "success" : "error",
          };
          if (_.isEmpty(splitErrors)) _.unset(split, "exportInfo.errors");
        }
      }

      updates.splits = arrayOfSplitExpenses;
      expense.splits = updates.splits;
    }

    if (updates.exportInfo) {
      const splitsUpdates: ISplit[] = [];
      const { exportInfo } = updates;

      let status = "success";
      const hasSplitErrors = _.some(
        expense.splits,
        (split) => !_.get(exportInfo, `splitsErrors.${split.ID}`),
      );

      if (!_.isEmpty(exportInfo.errors) && (_.isEmpty(expense.splits) || hasSplitErrors)) {
        status = "error";
      }

      for (const split of expense.splits) {
        const splitErrors = _.get(exportInfo, `splitsErrors.${split.ID}`);
        // Not exported (not attempted) splits won't have an entry in splitsErrors.
        // Splits exported with errors will have non-empty list of actual errors.
        // Successfully exported splits must be present in splitsErrors and have an empty array as a value

        if (_.isArray(splitErrors)) {
          let splitStatus = "success";

          // @ts-expect-error TS2339
          if (splitErrors.length !== 0) {
            splitStatus = "error";
            status = splitStatus;
          }

          split.exportInfo = {
            errors: splitErrors,
            exportDateTime: exportInfo.exportDateTime,
            status: splitStatus,
          };

          if (_.isEmpty(splitErrors)) _.unset(split, "exportInfo.errors");
        }
        splitsUpdates.push(structuredClone(split));
        updates.splits = splitsUpdates;
      }

      exportInfo.status = status;
      _.unset(updates, "exportInfo.splitsErrors");
    }

    if (
      !updates.splits &&
      expense.hasSplits &&
      ("receiptAffidavit" in updates ||
        "hasReceipts" in updates ||
        "hasAutogeneratedReceipt" in updates)
    ) {
      const splitsUpdates: ISplit[] = [];
      const splitUpdates = {};
      if ("receiptAffidavit" in updates) {
        splitUpdates["receiptAffidavit"] = updates["receiptAffidavit"];
      }
      if ("hasReceipts" in updates) {
        splitUpdates["hasReceipts"] = updates["hasReceipts"];
      }
      if ("hasAutogeneratedReceipt" in updates) {
        splitUpdates["hasAutogeneratedReceipt"] = updates["hasAutogeneratedReceipt"];
      }
      for (const split of expense.splits) {
        const splitExpense = { ...split, ...splitUpdates };
        delete (splitExpense as any).receipt;
        splitsUpdates.push(splitExpense);
      }
      updates.splits = splitsUpdates;
    }
    return updates;
  }

  private static readonly MILEAGE_FIELDS = ["distance", "distanceMode", "route", "isRoundTrip"] as const;

  private static syncMileageFields(updates: any, key: string, newValue: any): void {
    const parts = key.split(".");
    
    if (key.startsWith("customFields.")) {
      const [, fieldName] = parts;
      if (fieldName && this.MILEAGE_FIELDS.includes(fieldName as typeof this.MILEAGE_FIELDS[number])) {
        _.set(updates, key, newValue);
        _.set(updates, `fields.mileage.${fieldName}`, newValue);
        return;
      }
    } else if (key.startsWith("fields.mileage.")) {
      const [, , mileageFieldName] = parts;
      if (mileageFieldName && this.MILEAGE_FIELDS.includes(mileageFieldName as typeof this.MILEAGE_FIELDS[number])) {
        _.set(updates, key, newValue);
        _.set(updates, `customFields.${mileageFieldName}`, newValue);
        return;
      }
    }
    
    _.set(updates, key, newValue);
  }

  static async getUpdatesBasedOnForm(
    ctx: IContext,
    {
      expense,
      form,
      request,
    }: {
      expense: IExpense;
      form: IExpenseForm;
      request: any;
    },
  ) {
    const updates: any = {};
    const { isOOP } = expense;
    const { isMileage, customFields, hasSplits, ID } = expense;
    const updateableBuiltInProperties: Record<string, boolean> = {
      amount: !!ctx.params?.IsUnitTest || !!isOOP, // isOOP or test only
      dateTime: !!ctx.params?.IsUnitTest || !!isOOP, // isOOP or test only
      costCenterID: true,
      expenseTypeID: true,
      hasReceiptAffidavit: true,
      hasReceipts: true,
      isASplit: false,
      isPersonal: true,
      merchantName: Boolean(isOOP),
      notes: true,
      receiptAffidavit: true,
      splits: !isOOP,
      exportInfo: true,
      typesOfReceipts: true,
      transactionData: true,
      merchantData: true,
      hasTravelRelatedMerchant: true,
    };

    // Mileage expenses have their merchant predefined at creation time
    if (isMileage) {
      delete request.merchantName;
      delete request.merchantRawName;
      delete request.merchantCategoryCode;
      delete request.merchantID;
    }

    // TODO Add in check for orgDirectPolicy when CV3-18602 is merged
    if (
      expense.isOOP &&
      ctx.user.hasToggle("expenses.reimbursement.direct") &&
      ctx.callerHasAdminAccess() &&
      request.fields?.reimbursement?.status
    ) {
      _.set(updates, "fields.reimbursement.status", request.fields.reimbursement.status);
      if (request.fields?.reimbursement?.paymentDateTime) {
        _.set(
          updates,
          "fields.reimbursement.paymentDateTime",
          request.fields.reimbursement.paymentDateTime,
        );
      }
    }

    if (isOOP) {
      ctx.logger.verbose("Deleting updateableBuiltInProperties.amount");
      delete updateableBuiltInProperties.amount;
    } else {
      ctx.logger.verbose("NOT Deleting updateableBuiltInProperties.amount");
      ctx.logger.verbose("User toggles:", ctx.user.toggles);
    }

    if (isOOP && !isMileage) {
      // expense.paymentType === PaymentType.Reimbursable
      // special handling for merchantID/merchantName
      if (request.merchantID || request.merchantName) {
        if (request.merchantID) {
          // name is to be ignored as ID takes precedence
          _.unset(request, "merchantName");

          // look up the merchant details to denormalize into the object
          const merchant = await Merchants.getMerchantByID(ctx, request.merchantID);

          // reshape for our expense
          if (merchant) {
            updates.merchant = {
              ID: merchant.ID,
              name: merchant.name || merchant.friendlyName,
              logoUri: merchant.logoUri || undefined,
              // Safe to overwrite mcc and rawName because this is only for OOP merchants.
              categoryCode: merchant.mcc || merchant.merchantCategoryCode,
              rawName: merchant.name || merchant.friendlyName,
            };
          }
        } else {
          // setting name removes any existing merchant data
          _.unset(expense, "merchant");
          //check if merchantName already exist
          const merchantsArray = _.get(
            await Merchants.getMerchantByName(ctx, request.merchantName, true),
            "items",
          );
          if (merchantsArray && merchantsArray.length !== 0) {
            updates.merchant = {
              // @ts-expect-error TS2532
              ID: merchantsArray[0].ID,
              // @ts-expect-error TS2532
              name: merchantsArray[0].friendlyName,
              // @ts-expect-error TS2532
              rawName: merchantsArray[0].friendlyName,
            };
          } else {
            try {
              // create new merchant
              const merchantID = await Merchants.createNewMerchant(ctx, request.merchantName);
              ctx.logger.verbose(
                `Merchant ${request.merchantName} is created with ID ${merchantID}`,
              );
              updates.merchant = {
                ID: merchantID,
                name: request.merchantName,
                rawName: request.merchantName,
              };
            } catch (e) {
              ctx.logger.error("Failed to create new merchant:", { error: e });
              throw ApiResponse.invalidRequest(
                `'${request.merchantName}' is not a valid merchant name.`,
              );
            }
          }
        }
      } else {
        // trying to clear it?
        if (
          Expenses.isNullOrEmptyString(request.merchantID) ||
          Expenses.isNullOrEmptyString(request.merchantName)
        ) {
          _.unset(expense, "merchant");
          updates.merchant = null;
        }
      }
    }

    for (const key in request) {
      if (updateableBuiltInProperties[key]) {
        const propertyName = ExpenseForm.getPropertyNameForKey(key, expense, form.fields);
        const originalValue = _.get(expense, propertyName);
        const newValue = _.get(request, key);
        if (
          (originalValue === undefined || originalValue || newValue) &&
          !_.isEqual(originalValue, newValue)
        ) {
          _.set(updates, key, newValue);
        }
      } else {
        const field = _.find(form.fields, (f) => {
          return f.property === key;
        });

        if (field) {
          const originalValue = _.get(expense, key);
          const newValue = _.get(request, key);
          if (
            (originalValue === undefined || originalValue || newValue) &&
            !_.isEqual(newValue, originalValue)
          ) {
            this.syncMileageFields(updates, key, newValue);
          }
        } else if (key === "customFields") {
          if (request.customFields && typeof request.customFields === "object") {
            const customFieldsKeys = Object.keys(request.customFields);
            customFieldsKeys.forEach((customFieldsKey) => {
              const fieldProperty = `customFields.${customFieldsKey}`;
              const customField = _.find(form.fields, (f) => f.property === fieldProperty);
              if (customField) {
                // Check if value was already set in updates (from fields.mileage.* update)
                const existingValue = _.get(updates, `customFields.${customFieldsKey}`);
                const originalValue = existingValue ?? _.get(customFields, customFieldsKey);
                const newValue = _.get(request.customFields, customFieldsKey);
                if (!_.isEqual(newValue, originalValue)) {
                  this.syncMileageFields(updates, `customFields.${customFieldsKey}`, newValue);
                }
              }
            });
          }
        } else if (key === "fields") {
          // "fields" accept only keys defined by a corresponding form
          const justFieldsInForm = form.fields.filter((f) => f.property?.startsWith("fields"));
          justFieldsInForm.forEach((f) => {
            const property = String(f.property);
            const originalValue = _.get(expense, property);
            const newValue = _.get(request, property);
            if (
              (originalValue === undefined || originalValue || newValue) &&
              newValue !== undefined &&
              !_.isEqual(newValue, originalValue)
            ) {
              this.syncMileageFields(updates, property, newValue);
            } else if (
              f?.property?.includes("forex") &&
              newValue !== undefined &&
              originalValue !== undefined
            ) {
              // for OOP forex data, the newValue can be the same as originalValue
              _.set(updates, property, newValue);
            }
          });
        }
      }
    }

    if ("isPersonal" in updates) {
      if (updates.isPersonal) {
        updates.paymentType = PaymentType.Personal;
      } else if (isMileage) {
        updates.paymentType = PaymentType.Mileage;
      } else if (isOOP) {
        updates.paymentType = PaymentType.Reimbursable;
      } else {
        updates.paymentType = PaymentType.Card;
      }
    }

    const currencyNameFromUpdates = _.get(updates, "fields.forex.originatingCurrency.name");
    const amountRawFromUpdates = _.get(updates, "fields.forex.originatingCurrency.amountRaw");

    // for updating "fields.forex.originatingCurrency.name" and "fields.forex.originatingCurrency.amountRaw"
    // need both "name" and "amountRaw" properties if "amountRaw" or "name"
    // value is missing in request(there is no update for it) we take it from the expense
    if (hasSplits && currencyNameFromUpdates) {
      const currentCurrencyName = _.get(expense, "fields.forex.originatingCurrency.name");
      if (currentCurrencyName && currencyNameFromUpdates !== currentCurrencyName) {
        throw ApiResponse.invalidRequest(
          "Unable to update currency in the expense that has splits.",
        );
      }
    }
    if (currencyNameFromUpdates && _.isNil(amountRawFromUpdates)) {
      const amountRaw: number = _.get(expense, "fields.forex.originatingCurrency.amountRaw", 0);
      return _.set(updates, "fields.forex.originatingCurrency.amountRaw", amountRaw);
    }
    if (typeof amountRawFromUpdates === "number" && _.isNil(currencyNameFromUpdates)) {
      const name: string = _.get(expense, "fields.forex.originatingCurrency.name", "USD");
      return _.set(updates, "fields.forex.originatingCurrency.name", name);
    }
    const distanceModeFromUpdates = _.get(updates, "fields.mileage.distanceMode");
    if (distanceModeFromUpdates === DistanceModeType.Manually) {
      await Receipts.deleteMapScreenshot(ID, ctx);
    }

    const travelerID = _.get(updates, "fields.travel.travelerID");
    if (travelerID) {
      await Expenses.validateTraveler(travelerID, ctx);
    }

    this.manageMileageFields(updates, expense);

    return _.isEmpty(updates) ? null : updates;
  }

  private static manageMileageFields(updates, expense) {
    // distanceMode, isRoundTrip and distance can't be in updates at the same time
    const isRoundTrip = updates?.fields?.mileage?.isRoundTrip;
    const distance = updates?.fields?.mileage?.distance;
    const expenseDistanceMode = expense.fields?.mileage?.distanceMode;

    // This condition is used to update distance when isRoundTrip changed
    // but the distance wasn't passed in the request
    if (
      typeof isRoundTrip === "boolean" &&
      expenseDistanceMode === DistanceModeType.Calculated &&
      typeof distance !== "number"
    ) {
      const newDistance = isRoundTrip
        ? expense.fields.mileage.distance * 2
        : expense.fields.mileage.distance / 2;
      updates.fields.mileage.distance = newDistance;
      updates.customFields = updates.customFields || {};
      updates.customFields.distance = newDistance;
    }

    if (
      typeof distance === "number" &&
      expenseDistanceMode === DistanceModeType.Calculated &&
      expense.fields.mileage.isRoundTrip
    ) {
      const newDistance = distance * 2;
      updates.fields.mileage.distance = newDistance;
      updates.customFields = updates.customFields || {};
      updates.customFields.distance = newDistance;
    }

    const distanceMode = updates?.fields?.mileage?.distanceMode;
    switch (distanceMode) {
      case DistanceModeType.Manually:
        updates.fields.mileage = {
          ...updates.fields.mileage,
          route: [],
          isRoundTrip: false,
          distance: 0,
        };
        updates.customFields = updates.customFields || {};
        updates.customFields.route = [];
        updates.customFields.isRoundTrip = false;
        updates.customFields.distance = 0;
        break;
      case DistanceModeType.Calculated:
        updates.fields.mileage = {
          ...updates.fields.mileage,
          distance: 0,
        };
        updates.customFields = updates.customFields || {};
        updates.customFields.distance = 0;
        break;
      default:
        break;
    }
  }

  static async getSplitUpdates(
    ctx: IContext,
    parent: IExpense,
    split: Partial<ISplit>,
  ): Promise<ISplit> {
    // Normalize splits property: remove empty/undefined splits to avoid false positives
    // This must run BEFORE nested-split validation to ensure all code paths (createSplit, updateSplit, getUpdates)
    // benefit from normalization. Empty arrays, undefined, or null are not nested splits.
    if (
      (split as any).splits &&
      (!Array.isArray((split as any).splits) || (split as any).splits.length === 0)
    ) {
      delete (split as any).splits;
    }

    // Only reject when there are actual nested split items (non-empty array)
    // Allow empty arrays, undefined, or null - these are not nested splits
    if (Array.isArray((split as any).splits) && (split as any).splits.length > 0) {
      throw ApiResponse.invalidRequest(
        "One of provided splits in the expense has it's own splits.",
      );
    }
    const splitClone = {} as Partial<ISplit>;
    Object.keys(split).forEach((key) => {
      _.set(splitClone, key, split[key]);
    });
    splitClone.isASplit = true;
    splitClone.hasReceipts = parent.hasReceipts;
    splitClone.receiptAffidavit = parent.receiptAffidavit;
    splitClone.hasAutogeneratedReceipt = parent.hasAutogeneratedReceipt;
    // Setting all splits currency to the one used on the parent expense + deleting any amounts

    if (
      (parent.fields?.forex?.exchangeRate ||
        parent.customFields?.level2Data?.forex?.exchangeRate) &&
      (parent.isOOP || (!parent.isOOP && ctx.user.hasToggle("forms.splits.forex")))
    ) {
      const currencyCode =
        parent.fields?.forex?.originatingCurrency.name ??
        parent.customFields?.level2Data?.forex?.foreignCurrencyCode;

      const exchangeRate =
        parent.fields?.forex?.exchangeRate ?? parent.customFields?.level2Data?.forex?.exchangeRate;

      // we want to set originatingCurrency.amountRaw when creating a split
      if (!split.ID) {
        const originatingCurrencyAmountRaw = "fields.forex.originatingCurrency.amountRaw";
        const splitOriginatingCurrencyAmount = _.get(splitClone, originatingCurrencyAmountRaw);

        if (typeof splitOriginatingCurrencyAmount !== "number") {
          _.set(splitClone, originatingCurrencyAmountRaw, 0);
        }
      }

      _.set(splitClone, "fields.forex.originatingCurrency.name", currencyCode);
      _.set(splitClone, "parent.fields.forex.originatingCurrency.name", currencyCode);
      _.set(splitClone, "parent.fields.forex.exchangeRate", exchangeRate);

      // Handling splits on expenses when both originatingCurrency and billingCurrency are the same
      if (
        parent.fields?.forex?.exchangeRate === 1 &&
        parent.fields?.forex?.originatingCurrency?.name ===
          parent.fields?.forex?.billingCurrency?.name
      ) {
        const newSplitBillingAmount = _.get(
          splitClone,
          "fields.forex.originatingCurrency.amountRaw",
          null,
        );
        if (!_.isNull(newSplitBillingAmount)) {
          _.set(splitClone, "fields.forex.originatingCurrency.amountTotal", newSplitBillingAmount);
          _.set(splitClone, "fields.forex.billingCurrency.amountTotal", newSplitBillingAmount);
          _.set(splitClone, "fields.forex.billingCurrency.amountRaw", newSplitBillingAmount);
          _.set(splitClone, "fields.forex.exchangeRate", exchangeRate);
          _.set(splitClone, "amount", newSplitBillingAmount);
        }
      } else {
        delete splitClone.amount;
      }
    }

    // Setting userID from parent, sometimes FMs can create splits for users which causes certain Rules to
    // stop working, we still preserve userID of a user who did this update
    splitClone.userFullName = parent.userFullName;
    splitClone.userFirstName = parent.userFirstName;
    splitClone.userLastName = parent.userLastName;
    splitClone.userID = parent.userID;

    // Find current split data for partial updates and validation
    // To clear field value use `field=null` otherwise default value will be assigned
    const currentSplit: any = (parent.splits || []).find((x) => x.ID === splitClone.ID) || {};

    if ("isPersonal" in splitClone) {
      if (splitClone.isPersonal) {
        splitClone.paymentType = PaymentType.Personal;
      } else {
        splitClone.paymentType = parent.isOOP ? PaymentType.Reimbursable : PaymentType.Card;
      }
    }

    if (parent.isOOP) {
      splitClone.isOOP = true;
    }

    delete splitClone.flags;

    const predictedSplitExpense = _.merge({}, currentSplit, splitClone);

    // inject parent expense into split to reduce loop requests between forms and expenses services
    // if split has no parent expense, then forms service sends one more request to get it
    // inject its copy in order to avoid accidental changes of a parent during handling a split
    predictedSplitExpense.parent = _.cloneDeep(_.omit(parent, "splits"));

    delete predictedSplitExpense.notReadyToSubmitReason;
    // eslint-disable-next-line prefer-const
    let [splitExpense, splitForm] = await Expenses.createNewExpenseObject(ctx, {
      user: ctx.user,
      body: predictedSplitExpense,
    });
    if (!splitExpense) {
      throw "Error creating split expense object.";
    }

    if (splitClone.ID) {
      splitExpense.ID = splitClone.ID;
    }

    // The only situation when expense would not have policyID is when there was an unrecoverable error getting form
    // In this case we should not attempt to receieve form anymore
    if (splitExpense?.policyID && splitExpense.policyID !== currentSplit.policyID) {
      const oldForm = await Expenses.getForm(ctx, {
        orgID: ctx.user.orgID,
        expense: currentSplit,
      });
      splitExpense = Expenses.clearFieldsFromOldForm(ctx, {
        newForm: splitForm,
        oldForm,
        expense: splitExpense,
      });
    }

    splitExpense = await Expenses.clearUnusedFields(ctx, {
      orgID: ctx.user.orgID,
      expense: splitExpense,
      form: splitForm,
    });

    const customFieldsValidationResult = ExpenseForm.validatePolicyDefinedFieldType(
      splitExpense,
      splitForm,
    );
    if (customFieldsValidationResult.length !== 0) {
      throw ApiResponse.invalidRequest(customFieldsValidationResult.join("\n"));
    }
    //Use the form data from the policy to get values from the request and set on the expense.
    const shouldReevaluateForm = await ExpenseForm.useFormToSetValues(ctx, {
      body: splitClone,
      form: splitForm,
      expense: splitExpense,
      event: null,
    });

    if (shouldReevaluateForm) {
      delete splitExpense.notReadyToSubmitReason;
      const updatedSplitForm = await Expenses.getForm(ctx, {
        orgID: ctx.user.orgID,
        expense: splitExpense,
      });
      splitExpense.notReadyToSubmitReason = _.get(updatedSplitForm, "notReadyToSubmitReason", null);
    }

    return splitExpense as ISplit;
  }

  // TODO: deprecate
  static convertSplitsOnSubmission(expense: IExpense) {
    _.each(expense.splits, (split: IExpense) => {
      if (!split.events) {
        split.events = [];

        const createEvent = {
          timeStamp: new Date().toISOString(),
          type: "create",
          values: {},
        };

        split.events.push(createEvent);
      }

      split.postedDateTime = expense.postedDateTime;
    });
  }

  static checkSplitsIn(expense: IExpense): string | null {
    if (!_.isEmpty(expense.splits)) {
      let splitsTotalAmount = 0;
      for (const split of expense.splits) {
        if (split.expenseTypeID === undefined || split.expenseTypeID === null) {
          return "One of provided splits in the expense doesn't have expenseTypeID.";
        }

        splitsTotalAmount += split.amount;
      }
      if (splitsTotalAmount !== expense.amount) {
        return "Combined amount of provided splits in the expense doesn't equal amount on the parent expense.";
      }
    }

    return null;
  }

  static removeParentsOfSplits(expenses, ctx) {
    ctx.logger.verbose("Removing parents of split expenses...");
    return _.filter(expenses, (expense) => {
      const numberOfSplits = _.get(expense, "splits.length", 0);
      if (numberOfSplits === 0) return true;

      //If the split is just an ID, then we know the expense was submitted and split successfully.
      return !expense.splits[0].ID;
    });
  }

  static filterOutOfPocketByStatus(expenses: IExpense[], statuses: string[], ctx) {
    ctx.logger.verbose("Removing statuses out of pocket expenses...", { statuses });
    if (!statuses) return expenses;
    return _.filter(
      expenses,
      (expense) => !(expense.isOOP && _.includes(statuses, expense.status)),
    );
  }

  static getFullName = ({ firstName, lastName }: any) => {
    return `${firstName} ${lastName}`;
  };

  static async injectNames(
    ctx: IContext,
    {
      orgID,
      expenses,
      needToAddCustomFields = true,
    }: {
      expenses: IExpense[];
      orgID: string;
      needToAddCustomFields?: boolean;
    },
  ): Promise<IExpense[]> {
    ctx.logger.verbose("Injecting Names...");
    if (needToAddCustomFields) {
      (expenses || []).forEach((expense) => {
        expense.customFields = expense.customFields || {};
      });
    }

    const getExpenseTypes = async () => {
      return await ExpenseTypes.get(
        orgID,
        { showDeleted: true, showHidden: true, includeGLCodes: false, sortByName: false },
        ctx,
      );
    };

    // avoid lambda invoking itself, expense types are part of expenses
    overrideService(orgID, "expenseTypes", getExpenseTypes);

    const injections: IInjection[] = [
      {
        path: "",
        service: "users",
        IDName: "userID",
        injectName: "userFullName",
        injectValue: Expenses.getFullName,
        reqProps: ["firstName", "lastName"],
      },
      {
        path: "",
        service: "users",
        IDName: "userID",
        injectName: "userAvatarBackgroundColor",
        injectValue: "avatarBackgroundColor",
      },
      {
        path: "currentApprover.user",
        IDName: "ID",
        service: "users",
        injectName: "fullName",
        injectValue: Expenses.getFullName,
        reqProps: ["firstName", "lastName"],
      },
      {
        path: "splits[*].currentApprover.user",
        IDName: "ID",
        service: "users",
        injectName: "fullName",
        injectValue: Expenses.getFullName,
        reqProps: ["firstName", "lastName"],
      },
      {
        path: "approvers[*]",
        IDName: "userID",
        service: "users",
        injectName: "userFullName",
        injectValue: Expenses.getFullName,
        reqProps: ["firstName", "lastName"],
      },
      {
        path: "splits[*].approvers[*]",
        IDName: "userID",
        service: "users",
        injectName: "userFullName",
        injectValue: Expenses.getFullName,
        reqProps: ["firstName", "lastName"],
      },
      {
        path: "",
        IDName: "costCenterID",
        service: "costCenters",
        injectName: "costCenterName",
        injectValue: "name",
      },
      {
        path: "splits[*]",
        IDName: "costCenterID",
        service: "costCenters",
        injectName: "costCenterName",
        injectValue: "name",
      },
      {
        path: "",
        IDName: "expenseTypeID",
        service: "expenseTypes",
        injectName: "expenseTypeName",
        injectValue: "name",
      },
      {
        path: "splits[*]",
        IDName: "expenseTypeID",
        service: "expenseTypes",
        injectName: "expenseTypeName",
        injectValue: "name",
      },
      {
        path: "approvedBy",
        IDName: "userID",
        service: "users",
        injectName: "fullName",
        injectValue: Expenses.getFullName,
        reqProps: ["firstName", "lastName"],
      },
      {
        path: "rejectedBy",
        IDName: "userID",
        service: "users",
        injectName: "fullName",
        injectValue: Expenses.getFullName,
        reqProps: ["firstName", "lastName"],
      },
    ];
    try {
      await inject(expenses, injections, orgID, ctx);
    } catch (err) {
      ctx.logger.error("An error occured while injecting values.", { error: err });
    }
    return expenses;
  }

  /**
   * It make mirror between values of expenses from both fields.mileage.* and customFields.*
   * Data mirrowing works both ways, but values from fields.mileage.* has higher priority
   * than the same ones from customFields.*
   * @param expenses - array of expenses to mirror values
   * @param ctx - context
   * @returns array of updated expenses, it changes initial expenses without data copying
   */
  static mirrorMileageFields(
    expenses: (IExpense | Partial<IExpense>)[],
    ctx: IContext,
  ): (IExpense | Partial<IExpense>)[] {
    ctx.logger.verbose("Mirroring mileage fields started");
    const mileagePropertiesToMirror = new Set([
      "distanceUnits",
      "reimbursementRate",
      "distanceMode",
      "distance",
      "route",
      "isRoundTrip",
    ]);

    (expenses || []).forEach((expense) => {
      if (expense.isMileage) {
        ctx.logger.verbose(
          `Mirroring data between fields.mileage.* and customFields.* for Mileage expense ${expense.ID}`,
        );

        // fields.mileage.* values has higher priority than the same ones from customFields.*
        if (_.isObject(expense.fields?.mileage) && !_.isEmpty(expense.fields?.mileage)) {
          ctx.logger.verbose(
            `Copying mileage data from fields.mileage to customFields for expense ${expense.ID}`,
          );
          expense.customFields = _.mergeWith(
            expense.customFields || {},
            expense?.fields?.mileage,
            (objValue, srcValue) => {
              if (Array.isArray(srcValue) && Array.isArray(objValue)) {
                return srcValue;
              }
            },
          );
        } else if (_.isObject(expense.customFields) && !_.isEmpty(expense.customFields)) {
          ctx.logger.verbose(
            `Copying mileage data from from customFields to fields.mileage for expense ${expense.ID}`,
          );
          const mileageValues = {};
          Object.entries(expense.customFields).forEach(([property, value]) => {
            if (mileagePropertiesToMirror.has(property)) {
              mileageValues[property] = value;
            }
          });
          if (!_.isEmpty(mileageValues)) {
            expense.fields = expense.fields || {};
            expense.fields.mileage = _.merge(expense.fields.mileage || {}, mileageValues);
          }
        }
        if (
          expense?.fields?.mileage?.distance &&
          expense?.fields?.mileage?.distance?.value % 1 !== 0
        ) {
          expense.fields.mileage.distance = Math.round(expense.fields.mileage.distance);
        }
        if (expense.customFields?.distance && expense.customFields?.distance % 1 !== 0) {
          expense.customFields.distance = Math.round(expense.customFields.distance);
        }
      }
    });
    ctx.logger.verbose("Mirroring mileage fields completed");
    return expenses;
  }

  static flattenExpenseFields(
    expense: IExpense | Partial<IExpense>,
    propertiesToFlat: string[],
    ctx: IContext,
  ): void {
    const expenseType = expense.isASplit ? "split" : "expense";
    ctx.logger.verbose(`Flattening 'fields' object for ${expenseType} ${expense.ID}`);

    propertiesToFlat
      .map((property) => [property, _.get(expense, property)])
      .filter(([, value]) => value !== undefined)
      .forEach(([property, value]) => _.merge(expense, { flattenedFields: { [property]: value } }));

    _.forEach(expense.splits, (split) => this.flattenExpenseFields(split, propertiesToFlat, ctx));
  }

  static async flattenExpensesFields(
    expenses: (IExpense | Partial<IExpense>)[],
    ctx: IContext,
  ): Promise<void> {
    const fields = await Forms.getExpenseFields(ctx, {
      filter: "property[regex]:fields",
      orgID: ctx.user.orgID,
      showCenterManagedFields: true,
    });
    const properties = _.map(fields, ({ property }) => property);
    ctx.logger.verbose("Flatten expenses fields properties", { properties });

    _.forEach(expenses, (expense) => this.flattenExpenseFields(expense, properties, ctx));
  }

  static removePrivateProperties(expense: IExpense, suppressEvents = false): IExpense {
    //Removes properties we use internally from the API response.
    // delete expense.currentApprover;
    delete expense.orgID;
    expense.customFields = _.omitBy(expense.customFields, (value) => _.isNil(value));
    if (_.isArray(expense.splits)) {
      expense.splits = expense.splits.map((split) =>
        _.omitBy(split, (value) => _.isNil(value)),
      ) as IExpense["splits"];
    }
    if (suppressEvents) delete expense.events;
    return expense;
  }

  static calculateAdditionalForeignExchange(expense: IExpense, ctx: IContext): IExpense {
    if (_.isEmpty(expense.fields?.forex)) {
      // Bail early if we have no forex data of either kind.
      return expense;
    }

    Expenses.removeForexFields(expense, ctx);

    return expense;
  }

  /**
   * consolidates and cleans up travel data to support updated clients that
   * use 'travel' and older ones that expect values in 'level2Data'.
   */
  static consolidateTravelData(expense: IExpense) {
    const booking = _.get(expense, "fields.travel.booking");
    // Support the renamed `travelDate` field on airfare[].flightLegs
    // Ensure both `travelDate` and `departureDate` are set
    // TODO: refactor/remove this as part of https://centerid.atlassian.net/browse/TRAV-984
    // @ts-expect-error TS18048
    if (booking?.type == BookingType.airfare && booking?.airfare?.length > 0) {
      // @ts-expect-error TS18048
      for (const airfare of booking.airfare) {
        for (const leg of airfare.flightLegs ?? []) {
          if (!leg.travelDate) {
            leg.travelDate = leg.departureDate;
          }
          if (!leg.departureDate) {
            leg.departureDate = leg.travelDate;
          }
        }
      }
    }

    return expense;
  }

  static async takeAllSnapshots(orgID, ctx) {
    const expenses = await Expenses.getProjection(orgID, ctx);
    const count = expenses.length;

    ctx.logger.verbose(`Snapshotting ${count} expenses. This may take some time...`);

    for (let i = 0; i < count; i++) {
      // @ts-expect-error TS2345
      await RepositoryProvider.getInstance(ctx).update(expenses[i]);
    }

    ctx.logger.verbose("Done.");
  }

  static getSetApproverEventData(expense: IExpense, approver: IUser, costCenter): any {
    return approver
      ? {
          ID: expense.ID,
          approver: {
            ID: approver.ID,
            fullName: `${approver.firstName} ${approver.lastName}`,
          },
          userID: expense.userID,
          userFullName: expense.userFullName,
        }
      : {
          ID: expense.ID,
          costCenter: {
            ID: costCenter.ID,
            name: costCenter.name,
          },
          userID: expense.userID,
          userFullName: expense.userFullName,
        };
  }

  static async writeSetApproverEvent(
    ctx: IContext,
    {
      orgID,
      expense,
      approver,
      costCenter,
    }: {
      approver: IUser;
      costCenter: ICostCenter;
      expense: IExpense;
      orgID: string;
    },
  ) {
    const event = this.getSetApproverEventData(expense, approver, costCenter);

    return await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID,
      eventType: "setApprover",
      data: event,
      snapshot: expense,
    });
  }

  static async writeDeleteEvent({
    ctx,
    expense,
    note,
    changeStreamTime,
  }: {
    ctx: IContext;
    expense: IExpense;
    /** Note to include in the soft-delete  */
    note: string;
    /** Throw an exception and do not delete the expense if the database record is newer */
    changeStreamTime?: number;
  }): Promise<void> {
    if (!expense) {
      return;
    }

    await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: expense.orgID!, // will get mapped to event.key
      eventType: "delete",
      data: { ID: expense.ID },
      snapshot: expense,
      deleteNote: note,
      changeStreamTime,
    });

    if (expense.hasReceipts) {
      // We will move any attached receipt images to receipt bin
      ctx.logger.verbose(`Moving attached receipt images to receipt bin for expense ${expense.ID}`);
      await Receipts.detachReceiptFromExpense(ctx, {
        orgID: expense.orgID!,
        userID: expense.userID,
        expenseID: expense.ID,
      });
    }
  }

  static async clearUnusedFields(
    ctx: IContext,
    {
      orgID,
      expense,
      form,
      formVersionMap = {},
    }: {
      expense: IExpense;
      orgID: string;
      form?: IExpenseForm;
      formVersionMap?: object;
    },
  ): Promise<IExpense> {
    const newExpense = { ...expense };

    if (!form)
      // eslint-disable-next-line no-param-reassign
      form = await Expenses.getForm(ctx, {
        orgID,
        expense,
      });

    // TODO: create mechnism of checking active form versions that does not require form evaluation and mutiple calls to forms service
    // Remember versions of all forms returned from forms service, in order to skip form evaluation for splits when it is not necessary
    formVersionMap[form.ID] = form.createdDateTime;

    if (!_.isEmpty(expense.splits)) {
      newExpense.splits = [] as ISplit[];
      for (const split of expense.splits) {
        // If form previously returned for the split still has same version, then no cleanup needed
        // @ts-expect-error TS2538
        if (formVersionMap[split.policyID] === split.formVersion) {
          newExpense.splits.push({ ...split });
          continue;
        }

        // @ts-expect-error TS2538
        if (formVersionMap[split.policyID]) {
          ctx.logger.verbose(
            `Split form ${split.policyID} has changed since last evaluation from ${
              split.formVersion
              // @ts-expect-error TS2538
            } to ${formVersionMap[split.policyID]}`,
          );
        } else {
          ctx.logger.verbose(
            `Split form ${split.policyID} is not yet loaded into version map. Loading now`,
          );
        }

        const newSplit = await Expenses.clearUnusedFields(ctx, {
          orgID,
          expense: split,
          formVersionMap,
        });
        newExpense.splits.push(newSplit as ISplit);
      }
    }

    const fieldsToExclude = [...DEFAULT_EXCLUDED_NON_CLEARED_FIELDS_LIST];
    // prevent clear distance field, which hidden on mileage form when distanceMode is Calculated
    if (expense.isMileage) {
      fieldsToExclude.push(...EXCLUDED_NON_CLEARED_MILEAGE_FIELDS_LIST);
    }

    Expenses.clearFieldsOnExpense({
      expense: newExpense,
      fieldsToClean: form.fields,
      fieldsToExclude,
      removeOnlyHiddenFields: true,
    });

    if (newExpense.policyID !== form.ID || newExpense.formVersion !== form.createdDateTime) {
      ctx.logger.verbose(
        `Updating form reference from ${newExpense.policyID} ${newExpense.formVersion} to ${form.ID} ${form.createdDateTime}`,
      );

      newExpense.policyID = form.ID;
      newExpense.formVersion = form.createdDateTime;
    }

    return newExpense;
  }

  static clearFieldsFromOldForm(
    ctx: IContext,
    {
      newForm,
      oldForm,
      expense,
    }: {
      expense: IExpense;
      newForm: IExpenseForm;
      oldForm: IExpenseForm;
    },
  ) {
    const newExpense = { ...expense };
    if (oldForm && newForm) {
      const fieldsToRemove = oldForm.fields.filter(
        (opItem) => !newForm.fields.some((ppItem) => ppItem.property === opItem.property),
      );

      ctx.logger.verbose("Removing fields (form has changed)", { fieldsToRemove });
      Expenses.clearFieldsOnExpense({
        expense: newExpense,
        fieldsToClean: fieldsToRemove,
        fieldsToExclude: DEFAULT_EXCLUDED_NON_CLEARED_FIELDS_LIST,
      });
    }
    return newExpense;
  }

  private static clearFieldsOnExpense({
    expense,
    fieldsToClean,
    fieldsToExclude = [],
    removeOnlyHiddenFields = false,
  }: {
    expense: IExpense;
    fieldsToClean: IFormField[];
    fieldsToExclude?: string[];
    removeOnlyHiddenFields?: boolean;
  }): void {
    // clean customFields
    if (!_.isEmpty(expense.customFields)) {
      fieldsToClean.forEach((item) => {
        if (!fieldsToExclude.includes(item.property)) {
          const customFieldKey = item.property.split(".")[1]!;
          if (
            // @ts-expect-error TS18048
            !_.isNil(expense.customFields[customFieldKey]) &&
            (!removeOnlyHiddenFields || item.hidden)
          ) {
            expense.customFields = _.omit(expense.customFields, customFieldKey);
          }
        }
      });
    }

    // clean mileage fields
    if (!_.isEmpty(expense.fields?.mileage)) {
      fieldsToClean.forEach((item) => {
        if (!fieldsToExclude.includes(item.property)) {
          // all mileage fields have properties like 'fields.mileage.*'
          // so we take third part of its property as key
          const mileageFieldKey = item.property.split(".")[2]!;
          if (
            mileageFieldKey &&
            item.hidden &&
            // @ts-expect-error TS18048
            !_.isNil(expense.fields.mileage[mileageFieldKey])
          ) {
            // @ts-expect-error TS18048
            expense.fields.mileage = _.omit(expense.fields.mileage, mileageFieldKey);
          }
        }
      });
    }
  }

  // CV3-4461 This function is often called in a loop and the logging is actually slowing down responsiveness so use VERBOSE
  static canApproveOrReject(
    ctx: IContext,
    {
      expense,
      user,
      costCenterIDs,
    }: {
      costCenterIDs: string[];
      expense: IExpense;
      user: IUser;
    },
  ) {
    //
    //User can see the expense if:
    //  the user is a finance manager
    //  it is assigned to them for approval
    //  it is assigned to a cost center in which the user is an approver
    //
    const hasAdminAccess = AccessChecker.callerHasAccess(user, {
      roles: [RoleCode.CR, RoleCode.FM],
      permissions: [Permissions.expenses.edit],
    });

    const permittedByConstraints = Expenses.isPermittedByConstrains(ctx, expense);
    if (hasAdminAccess && permittedByConstraints) {
      return true;
    }

    if (expense.approvers && expense.approvers.length > 0) {
      const approver = expense.approvers.find((a) => a.userID == user.ID);
      if (
        approver &&
        (["pending", "approved", "rejected", "skipped"].includes(approver.status) ||
          REVIEWED_STATUSES.includes(expense.status))
      ) {
        return true;
      }
    }

    const currentApprover: any = _.get(expense, "currentApprover");
    if (!currentApprover) {
      //If the cost center is assigned on the expense, then check if the approver can see expenses in
      //that cost center, regardless of status.
      if (expense.costCenterID) {
        if (_.includes(costCenterIDs, expense.costCenterID)) {
          return true;
        } else {
          ctx.logger.verbose(
            `Expense ${expense.ID} is not pending approval, nor is it assigned to any of the approver's cost centers.`,
          );
        }
      }

      return false;
    }

    if (currentApprover.user) {
      ctx.logger.verbose(
        `Expense ${expense.ID} is pending approval from ${currentApprover.user.fullName}`,
      );
      if (currentApprover.user.ID === user.ID) return true;
    }

    if (currentApprover.costCenter) {
      ctx.logger.verbose(
        `Expense ${expense.ID} is pending approval from an approver in cost center ${currentApprover.costCenter.name}`,
      );
      if (_.includes(costCenterIDs, currentApprover.costCenter.ID)) return true;
    }

    ctx.logger.verbose(`User isn't allowed to approve expense ${expense.ID}.`);
    return false;
  }

  public static reportExpenseRecommenderStatus(ctx: IContext, expense: IExpense) {
    if (!expense.transactionID) {
      return; // expense has been created manually
    }

    const createEvent = _.find(expense.events, { type: "create" });
    if (createEvent) {
      const costCenterID = createEvent.values?.costCenterID;
      const expenseTypeID = createEvent.values?.expenseTypeID;

      const updateEvents: IExpenseEvent[] = _.filter(expense.events, { type: "update" });
      const typeChangeEvents = _.filter(updateEvents, (event: IExpenseEvent) => {
        return (
          (event.values?.costCenterID && event.values?.costCenterID != costCenterID) ||
          (event.values?.expenseTypeID && event.values?.expenseTypeID != expenseTypeID)
        );
      });

      if (!_.isEmpty(typeChangeEvents)) {
        ctx.logger.verbose("EXPENSE_RECOMMENDER_REPORT: recommendation CHANGED", {
          orgID: expense.orgID,
          createEvent,
          typeChangeEvent: typeChangeEvents[0],
          ID: expense.ID,
        });
        return;
      }

      ctx.logger.verbose("EXPENSE_RECOMMENDER_REPORT: recommendation CONFIRMED", {
        orgID: expense.orgID,
        createEvent,
        ID: expense.ID,
      });
    } else {
      ctx.logger.verbose("EXPENSE_RECOMMENDER_REPORT: NO DATA", {
        orgID: expense.orgID,
        ID: expense.ID,
      });
    }

    return;
  }

  public static getFlagsBySplits(expense: IExpense) {
    if (!expense.hasSplits) {
      return [];
    }

    let allSplitsFlags = {};

    _.forEach(expense.splits, (split) => {
      const flags = _.keyBy(split.flags, "ID");
      allSplitsFlags = {
        ...allSplitsFlags,
        ...flags,
      };
    });

    return _.values(allSplitsFlags);
  }

  public static getDifferenceFlags(parentFlags, flags) {
    const removeFlags = _.differenceBy(parentFlags, flags, "ID");
    const addFlags = _.differenceBy(flags, parentFlags, "ID");

    return [addFlags, removeFlags];
  }

  public static extendUpdatesBasedOnSplits(expense, updates) {
    const hasSplits = (updates.splits || []).length !== 0;
    if (!_.has(expense, "hasSplits") || expense.hasSplits !== hasSplits) {
      updates.hasSplits = hasSplits;
    }

    if (!updates.splits) return;

    let hasPersonalSplits = false;

    _.forEach(expense.splits, (split) => {
      if (split.isPersonal) {
        hasPersonalSplits = true;
      }
    });

    if (_.has(expense, "hasPersonalSplits") && expense.hasPersonalSplits === hasPersonalSplits)
      return;

    updates.hasPersonalSplits = hasPersonalSplits;
  }

  public static async cleanUp(
    ctx: IContext,
    { orgID, note, expenseIDs }: { note: string; orgID: string; expenseIDs?: string[] },
  ) {
    const org = await Organizations.getOrganization(orgID, ctx, true);
    const orgInfo = { ID: org.ID, name: org.name, isSandbox: org.sandbox === true };

    ctx.logger.verbose(
      `Organization "${org.name}" is in ${ctx.env.toUpperCase()} and ${
        orgInfo.isSandbox ? "is" : "is not"
      } as sandbox.`,
      { orgInfo },
    );

    if (ctx.env === "prod" && !orgInfo.isSandbox) {
      ctx.logger.error("Expense data cannot be deleted because the org is not a sandbox.", {
        orgInfo,
      });
      throw ApiResponse.forbidden();
    }

    // Good to go. Let's clean this puppy!
    if (expenseIDs?.length) {
      ctx.logger.verbose("Deleting some expenses from organization...", {
        orgInfo,
        note,
        expenseIDs,
      });
      await RepositoryProvider.getInstance(ctx).deleteExpensesIn({ orgID, note, expenseIDs });
    } else {
      ctx.logger.verbose("Deleting all expenses from organization...", { orgInfo, note });
      await RepositoryProvider.getInstance(ctx).deleteAllExpensesIn({ orgID, note });
    }
    return ApiResponse.noContent();
  }

  // expense should have the calculatedProperties already set
  public static distributeForexOffsetAmountInSplits(
    ctx: IContext,
    {
      expense,
      updatedExpense,
      splitID,
    }: {
      expense: IExpense;
      updatedExpense: Partial<IExtendedExpense>;
      splitID?: string | null;
    },
  ) {
    const parentBillingCcyAmountTotal = _.get(
      expense,
      BILLING_CCY_AMT_TOTAL_FLD,
    ) as unknown as number;
    const parentOriginatingCcyAmountTotal = _.get(
      expense,
      ORIGINATING_CCY_AMT_TOTAL_FLD,
    ) as unknown as number;

    if (
      !ctx.user.hasToggle("forms.splits.forex") ||
      !expense?.splits?.length ||
      expense?.splits?.length <= 1 ||
      (ctx.user.hasToggle("forms.splits.forex") && typeof parentBillingCcyAmountTotal !== "number")
    ) {
      return;
    }

    let totalOriginatingCcyAmountInSplits = 0;
    let totalBillingCcyAmountInSplits = 0;

    const splits = _.cloneDeep(updatedExpense.splits || expense.splits);
    // Recalculate the last split item before getting the remaining pennies
    const exchangeRate = _.get(expense, EXCHANGE_RATE_FLD) as unknown as number;
    const lastSplitID = expense.splits.at(-1)?.ID;
    const lastSplit = splits.find(({ ID }) => lastSplitID === ID)!;
    if (lastSplitID !== splitID) {
      const lastSplitOriginatingCurrencyAmountRaw = _.get(
        lastSplit,
        ORIGINATING_CCY_AMT_RAW_FLD,
        0,
      );
      /* Calculated properties like BILLING_CCY_AMT_RAW_FLD was intended to be calculated from the form,
				using FieldsCalculate.amount (services/forms/v3.0/src/engine/FormsEvaluation.ts)
				but this would entail another API request to forms or some refactoring.
			*/
      const lastSplitBillingCurrencyAmountRaw = Math.round(
        lastSplitOriginatingCurrencyAmountRaw * exchangeRate,
      );
      _.set(lastSplit, BILLING_CCY_AMT_RAW_FLD, lastSplitBillingCurrencyAmountRaw);
      _.set(lastSplit, AMOUNT_FLD, lastSplitBillingCurrencyAmountRaw);
      expense.splits = splits;
    }

    splits.forEach((s) => {
      const originatingAmountRaw = _.get(s, ORIGINATING_CCY_AMT_RAW_FLD) as unknown as number;
      const billingAmountRaw = _.get(s, BILLING_CCY_AMT_RAW_FLD) as unknown as number;
      if (!Number.isNaN(originatingAmountRaw) || originatingAmountRaw > 0)
        totalOriginatingCcyAmountInSplits += originatingAmountRaw;
      if (!Number.isNaN(billingAmountRaw) || originatingAmountRaw > 0)
        totalBillingCcyAmountInSplits += billingAmountRaw;
    });

    const remainingOriginatingCcyAmountInSplit =
      parentOriginatingCcyAmountTotal - totalOriginatingCcyAmountInSplits;
    const remainingBillingAmountInSplit =
      parentBillingCcyAmountTotal - totalBillingCcyAmountInSplits;
    if (parentBillingCcyAmountTotal === totalBillingCcyAmountInSplits) return;

    if (remainingOriginatingCcyAmountInSplit === 0 && remainingBillingAmountInSplit !== 0) {
      // Put the remaining pennies from the conversion to the last split, so the expense can have 0 remaining originating and billing currency amounts
      const lastSplitAmount: number = lastSplit?.fields?.forex?.billingCurrency?.amountRaw || 0;
      const newAmount = lastSplitAmount + remainingBillingAmountInSplit;
      _.set(lastSplit, BILLING_CCY_AMT_RAW_FLD, newAmount);
      _.set(lastSplit, AMOUNT_FLD, newAmount);
      updatedExpense.splits = splits;
    }
  }

  public static async removeCustomField(
    ctx: IContext,
    {
      expenseID,
      property,
      orgID,
    }: {
      expenseID: string;
      orgID: string;
      property: string;
    },
  ): Promise<void> {
    await Utils.retry(
      async () => {
        const expense = await Expenses.getByID(ctx, {
          orgID,
          expenseID,
        });
        if (!expense) throw ApiResponse.notFound("Expense not found.");
        // @ts-expect-error TS18048
        delete expense.customFields[property];
        await RepositoryProvider.getInstance(ctx).update(expense);
      },
      (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
    );
  }

  public static removeTravelRelatedFields(
    expense: IExpense | Partial<IExpense>,
    ctx: IContext,
  ): void {
    const isTravelRelated = _.get(expense, IS_TRAVEL_RELATED_FLD);
    const removeTravelRelatedFieldsFunc = (data: IExpense | Partial<IExpense>) => {
      _.unset(data, "fields.travel.travelerID");
      _.unset(data, "fields.travel.tripID");
    };
    if (ctx.user.hasToggle("travel.related.transactions") && isTravelRelated === false) {
      removeTravelRelatedFieldsFunc(expense);
    }
  }

  public static removeForexFields(expense: IExpense | Partial<IExpense>, ctx: IContext): void {
    const { isOOP } = expense;

    // no need to do anything in this scenario
    if (isOOP) return;

    const hasForex = typeof _.get(expense, ORIGINATING_CCY_AMT_TOTAL_FLD) === "number";

    const removeForexFieldsFunc = (data: IExpense | Partial<IExpense>) => {
      _.unset(data, "customFields.level2Data.forex"); //need for cleaning old logic in expenses
      _.unset(data, "fields.forex");
    };

    const { splits } = expense;

    switch (true) {
      case !isOOP && !hasForex:
        removeForexFieldsFunc(expense);
        // Card expenses get forex data w/o being enriched because of the default value that's coming from the form
        break;
      case !isOOP && hasForex && splits?.length && !ctx.user.hasToggle("forms.splits.forex"):
        // A card with forex data can show forex details, but split's should have them removed on the absence of the "forms.splits.forex" toggle
        splits?.forEach((splitExpense) => {
          removeForexFieldsFunc(splitExpense);
        });
        break;
      default:
        return;
    }
  }

  public static async validateTraveler(travelerID: string, ctx: IContext): Promise<void> {
    try {
      const traveler = await Users.getByID_private(travelerID, ctx);
      if (!traveler) {
        throw ApiResponse.invalidRequest("Traveler with such id do not exist");
      }
    } catch (err) {
      ctx.logger.error("Failed to validate traveler id", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  public static async injectTravelerFullName(expense: IExpense, ctx: IContext): Promise<IExpense> {
    const isTravelRelated = _.get(expense, IS_TRAVEL_RELATED_FLD);
    if (!isTravelRelated) {
      return expense;
    }
    const travelerID = _.get(expense, TRAVELER_ID);
    if (!travelerID) {
      return expense;
    }

    if (travelerID === "Unspecified Traveler") {
      _.set(expense, "fields.travel.travelerName", "Unspecified Traveler");
      return expense;
    }

    const traveler = await Users.getByID_private(travelerID, ctx);
    if (traveler) {
      const name = `${traveler.firstName} ${traveler.lastName}`;
      _.set(expense, "fields.travel.travelerName", name);
    }

    return expense;
  }

  public static async injectAvatarBackground(expense: IExpense, ctx: IContext): Promise<IExpense> {
    let userIds: string[] = [];
    const commentEvents = expense?.events?.filter((event) => event?.type === "addComment");

    if (commentEvents?.length) {
      userIds = [...commentEvents.map((item) => item?.values?.user?.ID)];
    }

    if (expense.approvers?.length) {
      userIds = _.uniq([...userIds, ...expense.approvers.map((item) => item.userID)]);
    }

    const usersMap: Pick<IUser, "ID" | "firstName" | "lastName" | "avatarBackgroundColor">[] =
      await Users.getBatchUsers_private(ctx, {
        userIDs: userIds,
        // @ts-expect-error TS2345
        orgID: expense.orgID,
        properties: ["ID", "firstName", "lastName", "avatarBackgroundColor"],
        includeArchived: true,
      });

    if (commentEvents?.length) {
      commentEvents.forEach((item) => {
        item.values.user.avatarBackgroundColor = usersMap.find(
          (user) => user.ID === item?.values?.user?.ID,
        )?.avatarBackgroundColor;
      });
    }

    if (expense.approvers?.length) {
      expense.approvers.forEach((item) => {
        item.avatarBackgroundColor = usersMap.find(
          (user) => user.ID === item?.userID,
        )?.avatarBackgroundColor;
      });
    }

    return expense;
  }

  public static async fillCache(orgIDs: string[] | Set<string>, ctx: IContext): Promise<void> {
    const mapFieldToServicesConfig: Record<
      ServiceKeys,
      {
        properties: string[];
        service: Service;
        override?: (orgID: string) => Promise<unknown[]>;
      }
    > = {
      expenseTypeID: {
        service: "expenseTypes",
        properties: ["name"],
        override: async (orgID: string) => {
          try {
            return await ExpenseTypes.get(
              orgID,
              {
                showDeleted: true,
                showHidden: true,
                includeGLCodes: false,
                sortByName: false,
              },
              ctx,
            );
          } catch {
            return [];
          }
        },
      },
      costCenterID: {
        service: "costCenters",
        properties: ["name"],
      },
      userID: {
        service: "users",
        properties: ["firstName", "lastName", "avatarBackgroundColor"],
      },
    };

    try {
      for (const orgID of orgIDs) {
        for (const field of Object.keys(mapFieldToServicesConfig) as unknown as ServiceKeys) {
          const serviceConfig = mapFieldToServicesConfig[field];
          if (mapFieldToServicesConfig[field].override) {
            overrideService(orgID, mapFieldToServicesConfig[field].service, () =>
              mapFieldToServicesConfig[field].override(orgID),
            );
          }
          await extract(
            serviceConfig.service as Service,
            serviceConfig.properties as string[],
            orgID,
            null,
            ctx,
          );
        }
      }
    } catch (error) {
      ctx.logger.error("Error during fill cache", { error });
    }
  }

  static getCardPresence(entryType): CardPresence {
    switch (entryType?.toString()) {
      case "2":
      case "02":
      case "5":
      case "05":
      case "80":
      case "90":
        return CardPresence.CardPresent;
      case "1":
      case "01":
      case "10":
      case "81":
        return CardPresence.CardNotPresent;
      default:
        return CardPresence.Unknown;
    }
  }

  /**
   * Sort a list of expenses to put unsettled expenses at the front while maintaining
   * any other ordering set during the database query.
   */
  public static groupExpenses = (expenses: IExpense[]): IExpense[] => {
    if (!expenses) {
      return [];
    }

    return expenses.sort((a, b) => {
      const aIsSettled = Boolean(a?.postedDateTime);
      const bIsSettled = Boolean(b?.postedDateTime);
      if (aIsSettled == bIsSettled) {
        return 0;
      }
      return aIsSettled ? 1 : -1;
    });
  };

  public static validateDateTimeFilter(filter: string | null, ctx: IContext) {
    if (!filter) return null;

    // Available dateTime properties on expense
    const dateFilters = [
      "approvedDateTime",
      "postedDateTime",
      "rejectedDateTime",
      "dateTime",
      "sentBackDateTime",
      "submittedDateTime",
    ];

    let res: string | null = filter;
    for (const name of dateFilters) {
      res = Expenses.normalizeDateTimeFilterValues(res, name, ctx);
    }
    return res;
  }

  public static normalizeDateTimeFilterValues(
    filter: string | null,
    dateTimeFilterName: string,
    ctx: IContext,
  ): string | null {
    if (!filter) return null;

    if (!dateTimeFilterName) return filter; // Check if filter contains postedDateTime(postedDateTime is the name of the date filter)

    if (!filter.includes(dateTimeFilterName)) return filter; // In filter string filters are separated by ';'
    // eg. "status[eq]:approved;postedDateTime[range]:2021-01-01T00:00:00.000Z,2021-2-16T23:59:59.999Z"

    const filtersArray = filter.split(";"); // Returns array of filters

    let dateFilter: string | null = null;
    let indexOfDateFilter = -1;
    const errors: string[] = []; // Iterate through the filtersArray
    let res = "";
    for (const filterName of filtersArray) {
      indexOfDateFilter++;
      if (filterName.includes(dateTimeFilterName)) {
        // We found the matching filter
        dateFilter = filterName; // eg. "postedDateTime[range]:2021-01-01T00:00:00.000Z,2021-2-16T23:59:59.999Z"
        // Separate out the filter key and it's values

        const dateFilterValue = dateFilter.split("]:"); // Should return the value of date filter, eg. "2021-01-01T00:00:00.000Z,2021-2-16T23:59:59.999Z"
        // We will make sure that filter name (key) matches the dateTimeFilterName

        if (!dateFilterValue[0]?.includes(dateTimeFilterName)) continue;

        if (dateFilterValue.length < 2 || !dateFilterValue[1]) {
          errors.push(`Filter ${dateTimeFilterName} doesn't have any values.`);
          continue;
        } // Split by comma but handle ISO dates with timezone offsets properly

        const dates = dateFilterValue[1].split(",");
        const trimmedDates = dates.map((date) => date.trim());

        const normalizedDates: string[] = [];
        for (const date of trimmedDates) {
          // Check for empty string
          if (date == "") {
            errors.push(`Filter ${dateTimeFilterName} has empty value.`);
            continue;
          }

          const normalizedDate = Expenses.normalizeDateTime(date);
          if (!normalizedDate) {
            errors.push(`Date ${date} is not valid for filter ${dateTimeFilterName}.`);
            continue;
          }
          normalizedDates.push(normalizedDate);
        }

        if (errors.length > 0) {
          ctx.logger.error("Error occured while validating date filter.", { errors });
          throw errors[0];
        } // Validate range order after normalization

        if (dateFilterValue[0]?.includes("[range")) {
          if (normalizedDates.length < 2) {
            errors.push(
              `For "range" operator there must be two date values provided for filter ${dateTimeFilterName}`,
            );
          } else {
            const fromDate = new Date(normalizedDates[0]!);
            const toDate = new Date(normalizedDates[1]!);
            const [, toDateInput] = trimmedDates;
            if (toDateInput && !toDateInput.includes("T")) {
              toDate.setUTCHours(23, 59, 59, 999);
              normalizedDates[1] = toDate.toISOString();
            }

            if (toDate < fromDate) {
              errors.push(
                `Filter ${dateTimeFilterName} should have dateTime values in ascending order('from' dateTime should be less than 'to' dateTime).`,
              );
            }
          }
        }

        if (errors.length > 0) {
          ctx.logger.error("Error occured while validating date filter.", { errors });
          throw errors[0];
        } // Reconstruct the filter string with normalized date values

        dateFilterValue[1] = normalizedDates.join(",");
        dateFilter = dateFilterValue.join("]:");
        filtersArray[indexOfDateFilter] = dateFilter;
        res = filtersArray.join(";");
      }
    }

    if (errors.length > 0) {
      ctx.logger.error("Error occured while validating date filter.", { errors });
      throw errors[0];
    } else {
      return res;
    }
  }

  public static normalizeDateTime(date: string) {
    return Time.normalizeDateTime(date, "UTC");
  }

  private static injectBubble(
    ctx: IContext,
    {
      expense,
      org,
      isSplit = false,
    }: {
      expense: IExpense | Partial<IExpense>;
      org: IOrganization;
      isSplit?: boolean;
    },
  ): void {
    const { flags, fields, isPersonal, splits, isOOP, approvedDateTime, rejectedDateTime, status } =
      expense;
    const orgTimezone = org?.timeZone;
    const bubbles: IBubble[] = [];

    const policyFlags: IFlag[] = flags ? _.uniqBy(flags, "ID").map(ensureFlagHasTitle) : [];
    const hasSplits = splits?.length;
    const reimbursement = fields?.reimbursement;

    bubbles.push(...Bubbles.createBubblesFromFlags(policyFlags));

    if (!isSplit && isOOP) {
      if (reimbursement?.isReimbursable !== false) {
        bubbles.push(Bubbles.createOutOfPocketBubble());
      } else if (isOOP && reimbursement?.isReimbursable === false) {
        bubbles.push(Bubbles.createNonReimbursableBubble());
      }

      if (ctx.user.hasToggle("expenses.reimbursement.direct")) {
        if (reimbursement) {
          if (rejectedDateTime) {
            bubbles.push(Bubbles.createDeniedPaymentBubble());
          } else {
            Bubbles.addBubbles({
              bubbles,
              reimbursement,
              approvedDateTime: approvedDateTime!,
              timeZone: orgTimezone,
            });
          }
        } else {
          if (UNSUBMITTED_OOP_STATUSES.includes(status!)) {
            bubbles.push(Bubbles.createUnpaidBubble());
          }
        }
      }
    }

    if (hasSplits) {
      bubbles.push(Bubbles.createSplitBubble());
    }

    if (isPersonal) {
      bubbles.push(Bubbles.createPersonalBubble());
    }

    expense.bubbles = bubbles;
  }

  public static injectBubbles(
    ctx: IContext,
    {
      org,
      expenses,
    }: {
      expenses: (IExpense | Partial<IExpense>)[];
      org: IOrganization;
    },
  ): void {
    ctx.logger.verbose("Adding bubbles to expenses...");
    // @ts-expect-error TS2345
    (expenses || []).forEach((expense: IExpense) => {
      this.injectBubble(ctx, {
        expense,
        org,
      });
      (expense.splits || []).forEach((split) =>
        this.injectBubble(ctx, {
          expense: split,
          org,
          isSplit: true,
        }),
      );
    });
  }

  public static async injectReimbursementStatus(
    expenses: (IExpense | Partial<IExpense>)[],
    ctx: IContext,
  ): Promise<void> {
    for (const expense of expenses || []) {
      if (expense.fields?.reimbursement?.isReimbursable) {
        try {
          const request = Utils.getLambdaServiceRequest(
            "dwolla",
            3,
            0,
            "GET",
            "/v3.0/transfer/expense/{expenseID}",
            ctx,
          );
          // @ts-expect-error TS2322
          request.pathParams = { expenseID: expense.ID };

          // TODO - change any to DwollaTransfer type when it is moved to cloud-libs
          const transfers: any[] = await request.send();
          ctx.logger.verbose(`injectReimbursementStatus - ${expense.ID}`, { transfers });
          if (transfers.length > 0) {
            const { reimbursement } = expense.fields;
            const transfer = transfers.find(
              (t) =>
                ["Paid - Direct", "Paid - Indirect"].includes(t.status) ||
                !expense.sentBackDateTime ||
                t.createdDateTime >= expense.sentBackDateTime,
            );

            if (transfer.paymentDateTime) {
              reimbursement.paymentDateTime = transfer.paymentDateTime;
            }

            const { errorDetails, status, ID } = transfer;
            if (errorDetails) {
              const isFM = ctx.callerHasAdminAccess();
              const errorMessage = isFM
                ? errorDetails.description
                : "An error occurred processing this payment.";
              reimbursement.errorMessage = errorMessage;
            }

            reimbursement.status = status;
            reimbursement.transferID = ID;
          }
        } catch (err) {
          ctx.logger.warn('Failed calling "reimbursement ExpenseFinder"', { error: err });
        }
      }
    }
  }

  public static async checkLock(expenseID: string, ctx: IContext) {
    const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
    await semaphoreManager.loadSemaphores();

    const semaphore = semaphoreManager.findSemaphore(expenseID);
    if (!semaphore || semaphore.lockedByUserId === ctx.user.ID) return;

    throw ApiResponse.forbidden(`Expense ${expenseID} is locked by another operation.`);
  }

  public static injectLockInfo(
    semaphoreManager: SemaphoreManager,
    expenses: IExpense[],
  ): IExpense[] {
    expenses.forEach((expense) => {
      const semaphore = semaphoreManager.findSemaphore(expense.ID);

      expense.lockInfo = {
        isLocked: semaphore ? true : false,
        // @ts-expect-error TS2322
        originatorId: semaphore ? semaphore.lockedByUserId : null,
      };
    });

    return expenses;
  }

  public static bulkActionV2ToggleisEnabled(ctx) {
    return (
      ctx.user.hasToggle(Const.TOGGLE_BULK_APPROVE) ||
      ctx.user.hasToggle(Const.TOGGLE_BULK_ARCHIVE) ||
      ctx.user.hasToggle(Const.TOGGLE_BULK_MARK_AS_NOT_PERSONAL) ||
      ctx.user.hasToggle(Const.TOGGLE_BULK_MARK_AS_PERSONAL) ||
      ctx.user.hasToggle(Const.TOGGLE_BULK_PRINT) ||
      ctx.user.hasToggle(Const.TOGGLE_BULK_REIMBURSEMENT) ||
      ctx.user.hasToggle(Const.TOGGLE_BULK_UNARCHIVE)
    );
  }

  static isPermittedByConstrains(ctx: IContext, item: IExpense | IExtendedExpense, op = "write") {
    if (ctx.user.hasRole(RoleCode.FM)) {
      return true;
    }

    const constraints = Constraints.getConstraintsData(ctx, "Expense", op);
    return (
      item.userID === ctx.user.ID ||
      !constraints?.list?.length ||
      constraints.list.includes(item[constraints.field])
    );
  }

  public static async applyLegacyExpenseConstraints(ctx: IContext): Promise<void> {
    const { user } = ctx;
    const { constraints, orgID, ID } = user;
    const insightsViewerOf = user.insightsViewerOf?.["costCenters"]?.length
      ? user.insightsViewerOf["costCenters"]
      : [];
    if (
      user.hasRole(RoleCode.insightsViewer) &&
      constraints?.expenses?.read?.length &&
      insightsViewerOf.length
    ) {
      const costCenterIDs = insightsViewerOf.map((cc) => cc.ID);
      constraints.expenses.read = [...new Set([...constraints.expenses.read, ...costCenterIDs])];
    }

    if (
      user.hasRole(RoleCode.EA) &&
      (Array.isArray(constraints?.expenses?.write) || Array.isArray(constraints?.expenses?.read))
    ) {
      const costCenterIDs = await CostCenters.getIDsForApprover(orgID, ID, ctx);

      if (!costCenterIDs?.length) {
        return;
      }

      if (constraints?.expenses?.write && Array.isArray(constraints?.expenses?.write)) {
        constraints.expenses.write = [
          ...new Set([...constraints.expenses.write, ...costCenterIDs]),
        ];
      } else if (constraints?.expenses?.read && Array.isArray(constraints?.expenses?.read)) {
        constraints.expenses.read = [...new Set([...constraints.expenses.read, ...costCenterIDs])];
      }
    }

    return;
  }
}
