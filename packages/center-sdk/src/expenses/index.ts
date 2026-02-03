import _ from "lodash";

import { Utils, type IContext, type IPaginatedResponse } from "@core/common";

import type { IExpenseSummary, ILevel2ForEx } from "../acxscraper";
import type {
  IExpense,
  IExpenseType,
  IExpenseTypeFilter,
  ITripsRelatedExpenses,
  RuleType,
} from "./IExpense";
import {
  TransactionMessageType,
  type ComDataTransactionStatus,
  type IComdataTransactionInfo,
} from "./Transactions";
import type { IWebhook } from "./WebhookTransaction";

export * from "./IExpense";
export * from "./Transactions";
export * from "./Types";
export * from "./WebhookTransaction";

type IGetExpensesParams = {
  costcenterid?: string;
  filter?: string;
  personal?: "true" | true;
  prioritizerole?: string;
  sort?: string;
  status?: string;
  statusoop?: string;
  suppressevents?: "false" | "true";
  transactionid?: string;
  userid?: string;
};

type ISearchExpensesParams = {
  daterange?: string;
  expenseidsonly?: boolean;
  limit?: number;
} & IGetExpensesParams;

type GetByIDInput = {
  expenseID: string;
  orgID?: string;
  skipInjection?: boolean;
};

type FilterExpensesByTransactionsInput = {
  expenses: IExpense[];
  summary: IExpenseSummary;
  webhooks: IWebhook[];
};

export class Expenses {
  static async getByID(
    ctx: IContext,
    { expenseID, orgID, skipInjection }: GetByIDInput,
  ): Promise<IExpense> {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "GET",
      "/v3.0/{expenseID}/private",
      ctx,
    );
    request.pathParams = {
      expenseID,
    };
    if (orgID) {
      // This is occasionally needed when making a request with CR creds.
      _.set(request, "queryParams.orgid", orgID);
    }
    _.set(request, "queryParams.skipinjection", skipInjection);

    ctx.logger.info("Getting expense with ID:", expenseID);
    return request.send();
  }

  static async get(
    ctx: IContext,
    queryParams: IGetExpensesParams,
    orgID?: string,
  ): Promise<IPaginatedResponse<IExpense>> {
    let ctxToUse = ctx;
    if (orgID) {
      // This endpoint extracts the orgID from user context or a parameter in
      // different situations. Make sure we set it in both spots.
      _.set(queryParams, "orgid", orgID);
      // Make a copy of ctx so we don't unintentionally change the context of the caller.
      ctxToUse = _.cloneDeep(ctx);
      _.set(ctxToUse, "user.orgID", orgID);
    }
    const request = Utils.getLambdaServiceRequest("expenses", 3, 0, "GET", "/v3.0", ctxToUse);
    request.queryParams = queryParams as Record<string, any>; // Cast our fixed property list to something compatible
    ctxToUse.logger.verbose("Getting expenses", queryParams);
    return request.send();
  }

  static async searchExpensesPrivate(
    ctx: IContext,
    queryParams: ISearchExpensesParams,
    orgID: string,
  ): Promise<IExpense[]> {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "GET",
      "/v3.0/search/{orgID}/private",
      ctx,
    );

    request.pathParams = { orgID };
    request.queryParams = queryParams as Record<string, any>;

    return request.send();
  }

  static getExpenseType(ctx: IContext, expenseTypeID: string): Promise<IExpenseType> {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "GET",
      "/v3.0/expensetypes/{expenseTypeID}",
      ctx,
    );
    request.pathParams = { expenseTypeID };
    ctx.logger.info("Service-exports: getting Expense Type with ID:", expenseTypeID);
    return request.send();
  }

  static getExpenseTypes(ctx: IContext, filters: IExpenseTypeFilter): Promise<any> {
    const { showDeleted = true, onlyCount = false, showParents = true, limit = -1 } = filters;

    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "GET",
      "/v3.0/expensetypes",
      ctx,
    );
    request.pathParams = {};
    request.queryParams = {
      showdeleted: showDeleted,
      count: onlyCount,
      showparents: showParents,
      limit,
    };

    ctx.logger.info("Service-exports: getting Expense Types");
    return request.send();
  }

  static runExpensePolicy(ctx: IContext, expenseID: string, ruleTypes?: RuleType[]): Promise<any> {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "POST",
      "/v3.0/{expenseID}/policyrun",
      ctx,
    );
    request.pathParams = { expenseID };

    if (_.isArray(ruleTypes) && !_.isEmpty(ruleTypes)) {
      request.queryParams = { ruletypes: ruleTypes.join(",") };
    }

    request.timeout = 300000;

    ctx.logger.info(`Service-exports: executing Expense Policy for expense ${expenseID}`);
    return request.send();
  }

  static calculateForeignCrossBorderFee(forExData: ILevel2ForEx): number {
    return Math.round(forExData.crossBorderFee / forExData.exchangeRate);
  }

  static calculateForeignTotalAmount(forExData: ILevel2ForEx): number {
    // This is calculated indirectly to keep numbers adding up
    return this.calculateForeignAmount(forExData) + this.calculateForeignCrossBorderFee(forExData);
  }

  static calculateForeignAmount(forExData: ILevel2ForEx): number {
    return Math.round((forExData.postedAmount - forExData.crossBorderFee) / forExData.exchangeRate);
  }

  static calculateBilledAmount(forExData: ILevel2ForEx): number {
    return forExData.postedAmount - forExData.crossBorderFee;
  }

  static parseTransactionInfoId(id: string): IComdataTransactionInfo {
    // TransactionId: `${record.cardToken}|${record.idMatchNumber}|${record.approvalCode}|${record.transactionType}|${record.reversalFlag}|${record.transactionDate}|${record.transactionTime}|${amount}`
    const [
      cardToken,
      idMatchNumber,
      approvalCode,
      transactionType,
      reversalFlag,
      transactionDate,
      transactionTime,
      amount,
    ] = id.split("|");

    // @ts-expect-error TS2322
    const date: string = transactionDate;
    let time: string | undefined = transactionTime;
    const type = ((status, revFlag) => {
      // Support status values for both intraday (mixed case) and webhook (ALLCAPS)
      switch (status) {
        case "Authorized":
        case "AUTHORIZATION":
        case "PRE_AUTHORIZATION":
          return revFlag === "N" ? TransactionMessageType.auth : TransactionMessageType.reverse;
        case "Credit":
        case "CREDIT":
          time = undefined; // not "null" because ComdataTransactionInfo.time is optional, not nullable
          return TransactionMessageType.settle;
        case "Posted":
        case "POST":
        case "FORCE POST":
          return TransactionMessageType.settle;
        case "REVERSAL":
          return TransactionMessageType.reverse;
        default:
          return -1;
      }
    })(transactionType, reversalFlag);

    return {
      // @ts-expect-error TS2322
      cardToken,
      // @ts-expect-error TS2322
      idMatchNumber,
      approvalCode: Number(approvalCode),
      status: transactionType as ComDataTransactionStatus,
      // @ts-expect-error TS2322
      reversalFlag,
      // @ts-expect-error TS2322
      type,
      date,
      time,
      amount: Number(amount),
      dateTime: time ? `${date} ${time}` : date,
    };
  }

  static async deleteCustomField(ctx: IContext, fieldProperty: string, orgID?: string) {
    const request = Utils.getLambdaServiceRequest("expenses", 3, 0, "DELETE", "/v3.0/fields", ctx);
    request.body = { fieldProperty };
    if (orgID) _.set(request, "queryParams.orgid", orgID);
    return request.send();
  }

  static async getTripsRelatedExpenses(
    ctx: IContext,
    tripsIds: string[],
  ): Promise<ITripsRelatedExpenses> {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "POST",
      "/v3.0/trips/private",
      ctx,
    );
    request.body = { tripsIds };
    return request.send();
  }

  /**
   * This method is used by expense-verifier and expense-correlator services
   * to identify the expenses that go with a given Webhook transaction log.
   */
  static filterExpensesByTransactions(
    ctx: IContext,
    { summary, expenses, webhooks }: FilterExpensesByTransactionsInput,
  ): IExpense[] {
    const { idMatchNumber, amountDue, postedDateTime } = summary;
    let { approvalCode } = summary;

    // Convert to a number, just in case it isn't (most likely cause is malformed test data)
    approvalCode = Number(approvalCode);

    // This function filters the expenses we were given in order to find the
    // "best match". It was written specifically to identify the primary or
    // "most accurate match" expense for a given transaction, but that also
    // means it will filter out expenses we might later need when spreading
    // level2data among multiple matching expenses (e.g. airfare).
    const fnIsMatch = (expense: IExpense): boolean => {
      if (_.isEmpty(expense?.relatedTransactions)) {
        // Edge case; silence typescript warnings
        return false;
      }
      let isMatch = false;
      for (const transactionInfo of expense.relatedTransactions!) {
        const comdataInfo = Expenses.parseTransactionInfoId(transactionInfo.id);
        const [date, time] = postedDateTime.split(" ", 2);
        ctx.logger.verbose(`filterExpensesByTransactions: comparing data for ${idMatchNumber}`, {
          comdataInfo,
          transactionInfo,
          date,
          approvalCode,
          expenseID: expense.ID,
        });

        // If approvalCode is 0, this is likely a force-post transaction that will have
        // no associated auth txn, and we should rely on the amount for comparison.
        if (!!approvalCode && approvalCode !== 0) {
          let approvalCodePass =
            comdataInfo.approvalCode === approvalCode ||
            (comdataInfo.approvalCode === 0 && comdataInfo.status === "FORCE POST");

          if (!approvalCodePass) {
            ctx.logger.warn(`approvalCode mismatch ${idMatchNumber}`, {
              ExpenseApprovalCode: comdataInfo.approvalCode,
              AC29approvalCode: approvalCode,
              expenseID: expense.ID,
            });
            const matchingWebhook = webhooks.find((wh) => wh.approvalCode === approvalCode);
            const matchingElement = matchingWebhook?.elements?.find(
              (elem) => elem.approvalCode === approvalCode && elem.type === "EXPIRE",
            );
            if (matchingElement) {
              const expenseWebhook = webhooks.find(
                (wh) => wh.approvalCode === comdataInfo.approvalCode,
              );
              if (_.isNil(expenseWebhook)) {
                continue;
              }
              const postedAmount = expenseWebhook.elements
                ?.filter((elem) => elem.type === "POST" || elem.type === "FORCE POST")
                .map((elem) => elem.postedAmount)
                .reduce((part, amount) => part + amount, 0);
              const webhookAmount = Math.round(postedAmount * 100);

              if (
                webhookAmount === comdataInfo.amount &&
                comdataInfo.date === date &&
                comdataInfo.time === time
              ) {
                ctx.logger.info(`New approvalCode found for ${idMatchNumber}`, {
                  newApprovalCode: expenseWebhook.approvalCode,
                  oldApprovalCode: approvalCode,
                  expenseID: expense.ID,
                });

                approvalCodePass = true;
              }
            }
          }

          isMatch =
            approvalCodePass &&
            Number(comdataInfo.type) === Number(transactionInfo.type) &&
            Number(transactionInfo.type) === Number(TransactionMessageType.settle) &&
            comdataInfo.date == date;
        } else {
          isMatch =
            Number(comdataInfo.type) === Number(transactionInfo.type) &&
            Number(transactionInfo.type) === Number(TransactionMessageType.settle) &&
            Number(transactionInfo.amount) === Number(amountDue || 0) &&
            comdataInfo.date == date;
        }
        // Found a match?  No need to look further.
        if (isMatch) {
          return isMatch;
        }
      }
      return isMatch;
    };

    // Filter the list of expenses down to the best match(es)
    return expenses.filter(fnIsMatch);
  }

  static update(expenseID: string, updates: Partial<IExpense>, ctx: IContext): Promise<IExpense> {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "PUT",
      "/v3.0/{expenseID}",
      ctx,
    );
    request.body = updates;
    request.pathParams = {
      expenseID,
    };
    return request.send();
  }

  static updateTypesOfReceipts(
    expenseID: string,
    typesOfReceipts: string[],
    ctx: IContext,
  ): Promise<IExpense> {
    const updates = {
      typesOfReceipts,
      hasReceipts: !_.isEmpty(typesOfReceipts),
    };
    return Expenses.update(expenseID, updates, ctx);
  }
}
