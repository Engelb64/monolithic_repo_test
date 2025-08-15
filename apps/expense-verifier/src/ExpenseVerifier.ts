import {
  Expenses as ExpenseService,
  TransactionMessageType,
  WebhookTransactions,
  type IExpense,
  type IExpenseSummary,
  type ITransactionInfo,
  type IWebhook,
} from "@core/center-sdk";
import { FeatureTogglesV2, type IContext } from "@core/common";

import type { ExpenseRepository } from "./repository/ExpenseRepository";
import { RepositoryProvider } from "./repository/RepositoryProvider";

export type IVerificationSummary = Record<string, IExpenseSummary[]>;

export class ExpenseVerifier {
  private static _instance: ExpenseVerifier;

  public static instance(): ExpenseVerifier {
    if (!ExpenseVerifier._instance) {
      ExpenseVerifier._instance = new ExpenseVerifier();
    }
    return ExpenseVerifier._instance;
  }

  public async verify(ctx: IContext, verificationSummary: IVerificationSummary): Promise<void> {
    let expensesReader: ExpenseRepository | undefined = undefined;

    for (const summaryKey in verificationSummary) {
      let totalAmount = 0;
      const summaries = verificationSummary[summaryKey];

      summaries?.forEach((summary) => {
        if (summary.amountDue) {
          totalAmount += summary.amountDue;
        }
      });

      // @ts-expect-error TS18048
      const [summary] = summaries;

      const {
        approvalCode,
        idMatchNumber,
        cardToken,
        postedDateTime,
        orgID = "",
        amountDue,
      }: IExpenseSummary = summary;

      try {
        const fnIsMatch: (
          transaction: ITransactionInfo,
          webhooks?: IWebhook[],
          checkAC?: boolean,
        ) => boolean =
          !!approvalCode && approvalCode !== 0
            ? (transactionInfo: ITransactionInfo, webhooks?: IWebhook[], checkAC?: boolean) => {
                // For Credit tranactions, strip the time off of the date time.
                const {
                  approvalCode: comdataApprovalCode,
                  status: comdataStatus,
                  amount: comdataAmount,
                  date: comdataDate,
                  time: comdataTime,
                  cardToken: comdataCardToken,
                  type: comdataType,
                } = ExpenseService.parseTransactionInfoId(transactionInfo.id);
                const [date, time] = postedDateTime.split(" ");
                ctx.logger.info(`Comparing data for ${idMatchNumber}`, {
                  comdataInfo: { comdataApprovalCode, comdataStatus },
                  date,
                });

                let approvalCodePass =
                  comdataApprovalCode === approvalCode ||
                  (comdataApprovalCode === 0 && comdataStatus === "FORCE POST");

                if (!approvalCodePass) {
                  ctx.logger.info(`approvalCode mismatch ${idMatchNumber}`, {
                    ExpenseApprovalCode: comdataApprovalCode,
                    AC29approvalCode: approvalCode,
                  });
                  const matchingWebhook = webhooks?.find((wh) => wh.approvalCode === approvalCode);
                  const matchingElement = matchingWebhook?.elements?.find(
                    // 1. We often see EXPIRE events, followed by POSTs with changed approvalCode
                    (elem) =>
                      (elem.approvalCode === approvalCode && elem.type === "EXPIRE") ||
                      // 2. And sometimes we can see POSTs with 0 postedAmount, also followed by POST with amount and new approvalCode
                      (elem.approvalCode === approvalCode &&
                        elem.type.includes("POST") &&
                        elem.postedAmount === 0),
                  );
                  // 3. Seeing one of those means that we have to look for new approvalCode
                  if (matchingElement) {
                    const expenseWebhook = webhooks?.find(
                      (wh) => wh.approvalCode === comdataApprovalCode,
                    );
                    const postedAmount = (expenseWebhook?.elements || []).reduce((acc, elem) => {
                      let total = acc;
                      if (["POST", "FORCE POST"].includes(elem?.type)) {
                        total = acc + elem.postedAmount || 0;
                      }
                      return total;
                    }, 0);
                    const webhookAmount = Math.round(postedAmount * 100);

                    if (
                      webhookAmount === comdataAmount &&
                      comdataDate === date &&
                      comdataTime === time
                    ) {
                      ctx.logger.info(`New approvalCode found for ${idMatchNumber}`, {
                        newApprovalCode: expenseWebhook?.approvalCode,
                        oldApprovalCode: approvalCode,
                      });

                      approvalCodePass = true;
                    }
                  }
                }

                if (!approvalCodePass) {
                  ctx.logger.warn(`ALERT: approvalCode mismatch for ${idMatchNumber}`, { summary });
                }

                return (
                  (approvalCodePass || !checkAC) &&
                  comdataCardToken === cardToken &&
                  comdataType === transactionInfo.type &&
                  (comdataType === TransactionMessageType.settle ||
                    comdataType === TransactionMessageType.reverse) &&
                  comdataDate == date
                );
              }
            : (transactionInfo: ITransactionInfo) => {
                const {
                  cardToken: comdataCardToken,
                  type: comdataType,
                  date: comdataDate,
                } = ExpenseService.parseTransactionInfoId(transactionInfo.id);
                const date = postedDateTime.slice(0, 10);
                ctx.logger.info(`Comparing data for ${idMatchNumber}`, {
                  comdataInfo: { comdataCardToken, comdataType, comdataDate },
                  date,
                });
                return (
                  comdataCardToken === cardToken &&
                  comdataType === transactionInfo.type &&
                  (comdataType === TransactionMessageType.settle ||
                    comdataType === TransactionMessageType.reverse) &&
                  comdataDate == date &&
                  transactionInfo.amount === amountDue
                );
              };

        if (!expensesReader) {
          ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx);
          ctx.user.hasToggle = (toggleName: string): boolean =>
            Boolean(ctx.user?.toggles?.includes(toggleName));

          expensesReader = RepositoryProvider.getInstance(ctx);
        }

        const expenses: IExpense[] = await expensesReader.getExpensesByTransactionID(
          ctx,
          orgID,
          idMatchNumber,
        );

        const txTypes = ["Authorized", "Fee", "Reversal", "Posted"];
        const convertFromMongoTxType = (txInfo: ITransactionInfo): ITransactionInfo => {
          if (typeof txInfo.type !== "number") {
            txInfo.type = txTypes.indexOf(txInfo.type.toString());
          }

          return txInfo;
        };

        let webhooks: IWebhook[] = [];
        try {
          webhooks = await WebhookTransactions.getWebhooksByTransactionID(ctx, idMatchNumber);
        } catch (e) {
          ctx.logger.error(`Could not get webhook transactions for ${idMatchNumber}`, { error: e });
        }
        let expenseAmount = 0;
        for (const expense of expenses) {
          if (expense.relatedTransactions?.length) {
            for (const txInfo of expense.relatedTransactions) {
              if (fnIsMatch(convertFromMongoTxType(txInfo), webhooks, true)) {
                expenseAmount += txInfo.amount;
                break;
              }
            }
          }
        }

        // if amount did not match with strict approvalCode check - we try again without approvalCode
        // because approvalCodes not always match
        if (expenseAmount < totalAmount) {
          expenseAmount = 0;
          for (const expense of expenses) {
            if (expense.relatedTransactions?.length) {
              for (const txInfo of expense.relatedTransactions) {
                if (fnIsMatch(convertFromMongoTxType(txInfo), webhooks, false)) {
                  expenseAmount += txInfo.amount;
                  break;
                }
              }
            }
          }
        }

        if (expenseAmount === totalAmount) {
          ctx.logger.info("Expense total match Comdata AC29/30", {
            orgID,
            idMatchNumber,
            approvalCode,
            amountDue,
            expenseAmount,
            postedDateTime,
          });
        } else {
          ctx.logger.error("Expense total does not match Comdata AC29/30", {
            orgID,
            idMatchNumber,
            approvalCode,
            amountDue,
            expenseAmount,
            postedDateTime,
          });
        }
      } catch (error) {
        ctx.logger.error("Error verifying expense total", {
          orgID,
          idMatchNumber,
          approvalCode,
          amountDue,
          postedDateTime,
          ex: error,
        });
      }
    }
  }
}
