import * as _ from "lodash";

import type { IComdataCustomerID } from "@core/cards-sdk";
import {
  Expenses as ExpenseService,
  TransactionMessageType,
  type ITransactionInfo,
} from "@core/center-sdk";
import { ApiResponse, getCtx, Utils, type Api, type IContext } from "@core/common";
import type {
  IGetMultiCardTransactionsHistory,
  IMFACardTransactionHistory,
  IMFACardTransactionHistoryTransaction,
  IProcessorProxyClient,
} from "@core/processor-client";

import type { ICardProgramInstance } from "./interfaces/ICardProgramInstance";
import type { IOrganization } from "./interfaces/IOrganization";

import moment = require("moment");
import momentTZ = require("moment-timezone");

type OrgContext = {
  env: string;
  orgID: string;
  orgName: string;
};

type Options = {
  end: string;
  orgID: string;
  start: string;
};

type ExpenseFragment = {
  ID: string;
  amount: number;
  dateTime: string;
  events: any[];
  hasReceipts: boolean;
  isTransactionSettled: boolean;
  postedDateTime: string;
  relatedTransactions: ITransactionInfo[];
  status: string;
  transactionID: string;
};

type IRetrievalTransactionInfo = {
  approvalCode: number;
  idMatchNumber: string;
  reversalFlag: string;
  status: string;
};

export type IFnAggregateParams = {
  ctx: IContext;
  expense: ExpenseFragment;
  transaction: any;
  transactionInfo: any;
};

type TransactionType = {
  amount: number;
  expenses: ExpenseFragment[];
  type: TransactionMessageType | string;
};

// CV3-6264 adapter until we migrate entire service to cid-common
const asNewCtx = (ctx: IContext): IContext => {
  const newCtx = getCtx(ctx.user, ctx.logger, ctx.config, ctx.params, ctx.requestID);
  newCtx.alias = ctx.alias;
  return newCtx;
};
export class MissingExpenseChecker {
  private static async validateTransactionHistoryForCardProgram(input: {
    creditProgram: ICardProgramInstance;
    ctx: IContext;
    history: IMFACardTransactionHistory;
    options: Options;
    orgContext: OrgContext;
  }) {
    const { orgContext, options, creditProgram, history, ctx } = input;
    const transactions = history.transactions as IMFACardTransactionHistoryTransaction[];
    const { comdataID } = creditProgram;
    ctx.logger.verbose(
      `${transactions.length} transactions retrieved for accountCode ${comdataID?.accountCode} for date range ${options.start} - ${options.end}`,
    );

    const idMatches: Record<string, Record<number, TransactionType>> = {};

    for (const transaction of transactions) {
      const dateTime = transaction.postedDate
        ? String(transaction.postedDate)
        : String(transaction.transactionDate);

      if (!idMatches[transaction.transID]) {
        const expenses: ExpenseFragment[] = await MissingExpenseChecker.getExpensesByTransactionID(
          orgContext.orgID,
          transaction.transID,
          ctx,
        );
        const txAmount: number = transaction.amount;
        const transactionInfo = MissingExpenseChecker.parseRetrievalReferenceNo(
          transaction.retrievalReferenceNo,
        );

        const meta = {
          accountCode: comdataID?.accountCode,
          customerId: comdataID?.customerID,
          cardToken: transaction.cardReferenceID,
          idMatchNumber: transaction.transID,
          approvalCode: transactionInfo.approvalCode,
          reversalFlag: transactionInfo.reversalFlag,
          amount: txAmount,
          transactionStatus: transactionInfo.status,
          messageType: transaction.messageType,
          transactionType: transaction.transactionType,
          transactionDate: dateTime,
        };

        expenses.forEach((expense: ExpenseFragment) => {
          for (const relatedTransaction of expense.relatedTransactions) {
            const relatedTransactionInfo = ExpenseService.parseTransactionInfoId(
              relatedTransaction.id,
            );
            if (idMatches[relatedTransactionInfo.idMatchNumber]) {
              const idMatch = idMatches[relatedTransactionInfo.idMatchNumber] ?? [];
              if (idMatch[relatedTransactionInfo.approvalCode]) {
                const expenseTransaction = idMatch[relatedTransactionInfo.approvalCode];
                if (!expenseTransaction) throw new Error("Transaction not found");
                if (
                  !MissingExpenseChecker.fnAggregate({
                    ctx,
                    expense,
                    expenseTransaction,
                    relatedTransaction,
                  } as unknown as IFnAggregateParams)
                ) {
                  break;
                }
              } else {
                idMatch[relatedTransactionInfo.approvalCode] = {
                  amount: relatedTransaction.amount,
                  type: relatedTransaction.type,
                  expenses:
                    relatedTransaction.type === TransactionMessageType.settle ? [expense] : [],
                };
              }
            } else {
              idMatches[relatedTransactionInfo.idMatchNumber] = {
                [relatedTransactionInfo.approvalCode]: {
                  amount: relatedTransaction.amount,
                  type: relatedTransaction.type,
                  expenses:
                    relatedTransaction.type === TransactionMessageType.settle ? [expense] : [],
                },
              };
            }
          }
        });

        // Updated Logic
        if (transaction.messageType === "0200") {
          const approvalMatches = idMatches[transaction.transID];
          const relatedTransaction = approvalMatches
            ? approvalMatches[transactionInfo.approvalCode]
            : null;

          if (relatedTransaction && relatedTransaction.type === TransactionMessageType.settle) {
            ctx.logger.verbose(`relatedTransaction found and type is ${relatedTransaction.type}`);
            let expenseAmount = 0;

            relatedTransaction.expenses.forEach((e) => (expenseAmount += e.amount));

            if (relatedTransaction.amount === txAmount && txAmount === expenseAmount) {
              ctx.logger.verbose(
                `MATCH FOUND, accountCode:${meta.accountCode}, customerId:${meta.customerId}, cardToken:${meta.cardToken}, idMatchNumber:${meta.idMatchNumber}, approvalCode:${meta.approvalCode}, dateTime:${dateTime}, transaction amount:${transaction.amount}`,
              );

              const expenseIDs: string[] = [];

              relatedTransaction.expenses.forEach((e) =>
                expenseIDs.push(`${e.ID}: ${e.postedDateTime}`),
              );

              if (approvalMatches) delete approvalMatches[meta.approvalCode];
            } else {
              ctx.logger.error(
                `WRONG AMOUNT, accountCode:${meta.accountCode}, customerId:${meta.customerId}, cardToken:${meta.cardToken}, idMatchNumber:${meta.idMatchNumber}, approvalCode:${meta.approvalCode}, dateTime:${dateTime}, txAmount:${txAmount}, relatedTransaction.amount:${relatedTransaction.amount}, total expenses: ${expenses.length}, expenseAmount: ${expenseAmount}`,
              );

              relatedTransaction.expenses.forEach((e) =>
                ctx.logger.error(
                  `Expense ID: ${e.ID} amount: ${MissingExpenseChecker.dollarify(
                    e.amount,
                  )}, status:${e.status}, hasReceipts:${e.hasReceipts}, isTransactionSettles:${
                    e.isTransactionSettled
                  }, events.count:${e.events.length}`,
                ),
              );
              ctx.logger.verbose("Transaction", { transaction });
            }
          } else {
            let found = false;
            if (approvalMatches) {
              for (const approvalCode in approvalMatches) {
                const candidate = approvalMatches[approvalCode];
                if (
                  candidate?.type === TransactionMessageType.settle &&
                  candidate.amount === txAmount
                ) {
                  ctx.logger.verbose(
                    `MATCH FOUND, accountCode:${meta.accountCode}, customerId:${
                      meta.customerId
                    }, cardToken:${meta.cardToken}, idMatchNumber:${
                      meta.idMatchNumber
                    }, approvalCode:${
                      meta.approvalCode
                    }, dateTime:${dateTime}, txAmount(in dollars):${MissingExpenseChecker.dollarify(
                      txAmount,
                    )}`,
                  );

                  const expenseIDs: string[] = [];

                  candidate.expenses.forEach((e) => expenseIDs.push(e.ID));

                  delete approvalMatches[approvalCode];
                  found = true;
                }
              }
            }

            if (!found && txAmount != 0) {
              ctx.logger.error(
                `MISSING EXPENSE, accountCode:${meta.accountCode}, customerId:${meta.customerId}, cardToken:${meta.cardToken}, idMatchNumber:${meta.idMatchNumber}, approvalCode:${meta.approvalCode}, dateTime:${dateTime}, txAmount:${txAmount}`,
              );
              ctx.logger.verbose("Transaction", { transaction });
            }
          }
        }
      }
    }
  }

  private static async getTransactionHistoryForCardProgram(input: {
    creditProgram: ICardProgramInstance;
    ctx: IContext;
    options: Options;
    orgID: string;
  }): Promise<IMFACardTransactionHistory> {
    const { orgID, options, creditProgram, ctx } = input;
    const { comdataID } = creditProgram;

    if (comdataID?.accountCode == null) {
      throw `No accountCode found for org ${orgID}`;
    } else {
      const transactionOptions: IGetMultiCardTransactionsHistory = {
        dateFrom: options.start,
        dateTo: options.end,
        includeFeeTransactions: true,
        includePreAuth: false,
        includeSettled: true,
        includeSharingBalanceCards: true,
        includeSupplementaryCards: true,
      };

      return MissingExpenseChecker.getTransactionHistory(creditProgram, transactionOptions, ctx);
    }
  }

  public static async checkExpenses(request: Api.IRequest, ctx: IContext) {
    const orgID = request.pathParams?.orgID;

    if (!orgID) {
      return ApiResponse.parameterRequired("orgID");
    }

    const now = moment.utc();
    const end = now.toISOString();
    const start = moment(now).subtract(3, "days").toISOString();
    const options = { orgID, start, end };
    ctx.logger.verbose(`Triggering expense consistency checker script for orgID ${orgID}.`);

    let comdataID: IComdataCustomerID | null = null;

    ctx.user.orgID = orgID;
    const org: IOrganization = await MissingExpenseChecker.getOrganization(options.orgID, ctx);
    if (!org) {
      return ApiResponse.notFound(`Could not find organization with ID ${options.orgID}`);
    }

    ctx.logger.verbose(`Organization with ID ${options.orgID} retrieved.`, { org });
    const orgContext: OrgContext = {
      env: ctx.env,
      orgID: org.ID,
      orgName: org.name,
    };

    if (!org.cardPrograms) {
      return ApiResponse.invalidRequest(`No cardPrograms found for the orgID ${options.orgID}`);
    }

    const creditPrograms = org.cardPrograms.filter((o) => o.active && !!o.comdataID);

    for (const creditProgram of creditPrograms) {
      if (comdataID != null && comdataID.accountCode != creditProgram.comdataID?.accountCode) {
        ctx.logger.error("Different account codes for same org");
      }
      if (creditProgram.comdataID) {
        ({ comdataID } = creditProgram);
      }

      if (comdataID?.accountCode == null) {
        ctx.logger.warn(`No accountCode found for org ${org.ID}`);
      } else {
        try {
          const history: IMFACardTransactionHistory =
            await MissingExpenseChecker.getTransactionHistoryForCardProgram({
              orgID: org.ID,
              options,
              creditProgram,
              ctx,
            });
          await MissingExpenseChecker.validateTransactionHistoryForCardProgram({
            orgContext,
            options,
            creditProgram,
            history,
            ctx,
          });
          ctx.logger.verbose(
            `Expense consistency checker finished for org ${orgContext.orgID} cardProgram: ${comdataID.accountCode}`,
          );
        } catch (error) {
          ctx.logger.error(
            `Error validating expenses for org ${orgID} cardProgram: ${comdataID.accountCode}`,
            { error },
          );
          // try next card program
        }
      }
    }
    ctx.logger.verbose(`Expense consistency checker finished for org ${orgContext.orgID}`);

    return ApiResponse.noContent();
  }

  private static async getOrganization(orgID: string, ctx: IContext): Promise<IOrganization> {
    const request = Utils.getLambdaServiceRequest(
      "organizations",
      3,
      0,
      "GET",
      "/v3.0/{organizationID}/private",
      ctx,
    );

    request.pathParams = { organizationID: orgID };
    const org: IOrganization = await request.send();

    return org;
  }

  private static async getTransactionHistory(
    cardProgram: ICardProgramInstance,
    options: IGetMultiCardTransactionsHistory,
    ctx: IContext,
  ): Promise<IMFACardTransactionHistory> {
    const client: IProcessorProxyClient =
      ctx.params?.Processor.ProcessorProxyClientFactory.getInstance(cardProgram.comdataID);

    return await client.getTransactionsMultiAccounts(asNewCtx(ctx), cardProgram, options);
  }

  static async getExpensesByTransactionID(
    orgID: string,
    transactionID: string,
    ctx: IContext,
  ): Promise<ExpenseFragment[]> {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "GET",
      "/v3.0/search/{orgID}/private",
      ctx,
    );

    const startDate = moment().utc().subtract(4, "days").format();
    const endDate = moment().utc().add(1, "day").startOf("day").format();

    request.queryParams = {
      limit: -1,
      daterange: `${startDate},${endDate}`,
      transactionid: transactionID,
    };
    request.pathParams = { orgID };
    try {
      const expenses = await request.send();
      if (expenses) {
        ctx.logger.verbose(
          `Expenses with transactionID ${transactionID} for dates ${startDate} - ${endDate} received for orgID: ${orgID}`,
          `${expenses.length} expense(s)`,
        );

        return expenses;
      }
    } catch (error) {
      ctx.logger.verbose(`Error when getting expenses by transactionID ${transactionID}`, {
        error,
      });
    }
    return [];
  }

  static parseRetrievalReferenceNo(retrievalReferenceNo: string): IRetrievalTransactionInfo {
    const parts: string[] = retrievalReferenceNo.split("|");
    return {
      approvalCode: Number(parts[1]),
      idMatchNumber: parts[0] ?? "",
      reversalFlag: parts[2] ?? "",
      status: parts[3] ?? "",
    };
  }

  static fnAggregate({ ctx, expense, transaction, transactionInfo }: IFnAggregateParams) {
    switch (transactionInfo.type) {
      case TransactionMessageType.auth:
        if (transaction.type !== TransactionMessageType.settle) {
          transaction.amount += transactionInfo.amount;
        }
        return true;
      case TransactionMessageType.fee:
        ctx.logger.error("Unhandled transaction type: fee", { transactionInfo });
        return true;
      case TransactionMessageType.reverse:
        transaction.amount += transactionInfo.amount;
        return true;
      case TransactionMessageType.settle:
        if (transaction.type === TransactionMessageType.settle) {
          transaction.amount += transactionInfo.amount;
        } else {
          transaction.amount = transactionInfo.amount;
        }
        transaction.type = transactionInfo.type;
        transaction.expenses.push(expense);
        return false;
    }
  }

  static getComdataDateTime(date: string): string {
    const dateTime = momentTZ(date).tz("America/Chicago", true).toISOString();
    return dateTime;
  }

  static dollarify: (pennies: number) => string = (pennies) => {
    const p: string = pennies.toString();
    return `$${p.slice(0, -2)}.${p.slice(-2)}`.replace("$.", "$0.").replace("$-.", "$-0.");
  };
}
