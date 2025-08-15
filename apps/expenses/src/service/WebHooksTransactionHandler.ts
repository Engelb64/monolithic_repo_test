import _ from "lodash";
import momentTZ from "moment-timezone";

import { type ICard } from "@core/cards-sdk";
import {
  parseMerchantNameAndLocation,
  TransactionMessageType,
  type IAdjustAmountForAuth,
  type IAdjustAmountForReversal,
  type IExpense,
  type ITransactionInfo,
} from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import { isRetryableError } from "@core/dynamodb/src/DynamoDBClient";
import { isRetryableMongoError } from "@core/mongo";
import type { i2cMsg } from "@core/processor-client";

import { Expenses } from "./Expenses";
import { RepositoryProvider } from "./repository/RepositoryProvider";
import { TransactionHandlerBase, type IExpenseStub } from "./TransactionHandlerBase";
import type { IMatchingExpenses } from "./Types";

/**
 * CorPay (ComData) Webhooks
 */
export class WebHooksTransactionHandler extends TransactionHandlerBase {
  private static instance: WebHooksTransactionHandler;

  public static getInstance() {
    if (!WebHooksTransactionHandler.instance) {
      WebHooksTransactionHandler.instance = new WebHooksTransactionHandler();
    }

    return WebHooksTransactionHandler.instance;
  }

  public async handle(
    notification: i2cMsg.INotifyEventAdvance,
    card: ICard,
    ctx: IContext,
  ): Promise<void> {
    const messageType = TransactionHandlerBase.getMessageTypeString(
      notification.Transaction.MessageType,
    );

    switch (messageType) {
      case "authorize":
        {
          await this.onAuthorizationReceived(ctx, {
            i2cNotification: notification,
            card,
          });
        }
        break;
      case "settle":
        {
          // Once started a settle notification should happen as fast as possible, try to avoid a lambda handoff by
          // assuring there is still a reasonable amount of time left before the lambda gets recycled.
          // @ts-expect-error TS18048
          const lifetime = ctx.lambdaContext.getRemainingTimeInMillis();
          if (lifetime < 20000) {
            ctx.logger.verbose(
              `Lambda lifetime is only ${lifetime} ms, not handling ${messageType} notification here.`,
            );
            // Throw and hope for a fresh lambda to pick up the retry
            throw "SHUT_DOWN";
          }
          await this.onSettlementReceived(ctx, {
            i2cNotification: notification,
            card,
          });
        }
        break;
      case "reverse":
        {
          await this.onReverseReceived(messageType, notification, ctx);
        }
        break;
    }
  }

  public async onAuthorizationReceived(
    ctx: IContext,
    {
      i2cNotification,
      card,
    }: {
      card: ICard;
      i2cNotification: i2cMsg.INotifyEventAdvance;
    },
  ): Promise<void> {
    const value = _.get(i2cNotification, "Transaction.TransactionAmount")!;

    // ignore zero-dollar auths
    if (value) {
      await Utils.retry(
        async (error) => {
          const matchingExpenses = await this.findMatchingExpenses(
            ctx.user.orgID,
            i2cNotification,
            ctx,
          );
          if (matchingExpenses.isUniqueTxID || error) {
            if (!matchingExpenses.isUniqueFingerprint) {
              const { TransferID: transferID, TransactionFingerprint: transactionFingerprint } =
                i2cNotification.Transaction;
              ctx.logger.verbose(
                `Ignoring authorization transaction event ${transferID}, fingerprint ${transactionFingerprint}`,
              );
              return;
            }

            const transactionInfo = TransactionHandlerBase.createTransactionInfo(
              i2cNotification,
              TransactionMessageType.auth,
            );

            // Let expense be either the parent Expense, or the first unsettled Expense
            let expense: IExpense;
            if (matchingExpenses.transactionIDMatch) {
              expense = matchingExpenses.transactionIDMatch;

              // In this scenario the new auth amount should supersede the old auth amount, so compute the difference as the adjustment amount
              transactionInfo.amount -= expense.amount;
            } else {
              expense = _.find(
                matchingExpenses.correlationIDMatches,
                (e) => !e.isTransactionSettled,
              )!;
            }
            //let expense = matchingExpenses.transactionIDMatch || <IExpense>_.find(matchingExpenses.correlationIDMatches, e => !e.isTransactionSettled);
            if (expense) {
              const cardAcceptor = i2cNotification.Transaction.CardAcceptor;

              const data: IAdjustAmountForAuth = {
                ID: expense.ID,
                transactionInfo,
              };

              const transactionData =
                TransactionHandlerBase.getTransactionDataToInject(cardAcceptor);
              if (!_.isEqual(expense?.transactionData, transactionData)) {
                data.transactionData = transactionData;
              }

              // query merchant service for the name and update the record if it needs info
              const merchantFieldData = await TransactionHandlerBase.getMerchantInfoToInject(
                i2cNotification,
                ctx,
              );
              if (merchantFieldData) {
                data.merchantName = merchantFieldData.name;
              } else if (!expense.merchant.name) {
                // @ts-expect-error TS18048
                if (cardAcceptor.MerchantName) {
                  // @ts-expect-error TS18048
                  data.merchantName = cardAcceptor.MerchantName;
                } else {
                  const parsed = parseMerchantNameAndLocation(cardAcceptor?.NameAndLocation);
                  data.merchantName = parsed.name;
                }
              }

              // Prefer the raw name we got from the event over what we might already have assigned
              // @ts-expect-error TS18048
              const rawName = cardAcceptor.NameAndLocation || cardAcceptor.MerchantName;
              if (rawName && rawName != expense.merchant.rawName) {
                data.merchantRawName = rawName;
              }

              const merchantData = TransactionHandlerBase.getMerchantDataToInject(cardAcceptor);
              if (!_.isEqual(expense?.merchantData, merchantData)) {
                data.merchantData = merchantData;
              }

              await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
                orgID: ctx.user.orgID,
                eventType: "adjustAmount",
                data,
                snapshot: expense,
              });
            } else {
              ctx.logger.verbose("Creating expense from authorization transaction now...");
              const createdExpense: IExpense = await this.createExpenseFromTransaction(ctx, {
                notification: i2cNotification,
                transactionInfo,
                card,
              });
              await Expenses.writeCreateEvent(createdExpense, ctx);
              return;
            }
          }
        },
        (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
      );
    }
  }

  public async createExpenseFromTransaction(
    ctx: IContext,
    {
      notification,
      transactionInfo,
      card,
    }: {
      card: ICard;
      notification: i2cMsg.INotifyEventAdvance;
      transactionInfo: ITransactionInfo;
    },
  ): Promise<IExpense> {
    const authDateTime = this.dateTimeToUTC(
      notification.Transaction.Date,
      notification.Transaction.Time,
    );
    let postedDateTime: string | undefined = undefined;
    const isTransactionSettled: boolean = transactionInfo.type != TransactionMessageType.auth;
    if (isTransactionSettled) {
      postedDateTime = authDateTime;
    }

    const cardAcceptor = notification.Transaction.CardAcceptor;

    const expenseStub: IExpenseStub = {
      // @ts-expect-error TS18048
      amount: -notification.Transaction.TransactionAmount,
      card: {
        type: "credit",
        // @ts-expect-error TS18048
        referenceID: notification.Card.CardReferenceID,
        // @ts-expect-error TS18048
        last4: notification.Card.CardNo.slice(-4),
        cardFormat: card.cardFormat ?? "physical",
        cardBehavior: card.cardBehavior ?? "standard",
        fullName: `${card.firstName ?? ctx.user.firstName} ${card.lastName ?? ctx.user.lastName}`,
      },
      // currencyCode: notification.Transaction.TransactionCurrency, // Webhook data does not include valid currency
      dateTime: authDateTime,
      postedDateTime,
      isTransactionSettled,
      merchantCategoryCode: cardAcceptor?.MCC,
      merchantName: cardAcceptor?.MerchantName || cardAcceptor?.NameAndLocation, // this will hopefully be prettied up later
      merchantRawName: cardAcceptor?.NameAndLocation || cardAcceptor?.MerchantName, // this should remain like this
      transactionID: notification.Transaction.TransferID, //Only used for creation
      transactionData: TransactionHandlerBase.getTransactionDataToInject(cardAcceptor),
      merchantData: TransactionHandlerBase.getMerchantDataToInject(cardAcceptor),
      relatedTransactions: [transactionInfo],
    };

    if (!isTransactionSettled) {
      // Why does typescript think isPendingSettle is of type undefined?
      (expenseStub.isPendingSettle as unknown as boolean) = true;
    }
    return await TransactionHandlerBase.createExpenseFromStub(expenseStub, notification, ctx);
  }

  public dateTimeToUTC(date: string, time: string): string {
    const dateTime: string = time ? `${date} ${time}` : date;
    return momentTZ(dateTime).tz("America/Chicago", true).toISOString();
  }

  /**
   * A reversal is mostly relevent when it cancels an auth. There are multiple scenarios in which we receive a reversal:
   *  1) Full-Reversal of an Auth: We want to delete the Expense
   *  2) Partial-Reversal of an Auth: In this scenario the Expense has a Settle associated with it, so the Reversal can be ignored.
   */
  public async onReverseReceived(
    messageType: string,
    notification: i2cMsg.INotifyEventAdvance,
    ctx: IContext,
  ) {
    if (ctx.env != "dev") {
      // If not the dev environment then sleep to give the auth a chance to complete.
      // * we do not sleep in the dev environment because unit tests use env == dev
      await Utils.wait(5000);
    }

    const tryAgain = false;
    await Utils.retry(
      async () => {
        const matchingExpenses = await this.findMatchingExpenses(ctx.user.orgID, notification, ctx);

        if (matchingExpenses.isUniqueTxID || tryAgain) {
          if (!matchingExpenses.isUniqueFingerprint) {
            const { TransferID: transferID, TransactionFingerprint: transactionFingerprint } =
              notification.Transaction;
            ctx.logger.verbose(
              `Ignoring reverse transaction event ${transferID}, fingerprint ${transactionFingerprint}`,
            );
            return;
          }

          const expense =
            matchingExpenses.transactionIDMatch ||
            matchingExpenses.correlationIDMatches.find((e) => !e.isTransactionSettled);
          if (expense) {
            const transactionInfo = TransactionHandlerBase.createTransactionInfo(
              notification,
              TransactionMessageType.reverse,
            );
            ctx.logger.verbose("Expense found for credit reversal.", { expense });
            const cardAcceptor = notification.Transaction.CardAcceptor;
            const data: IAdjustAmountForReversal = {
              ID: expense.ID,
              postedDateTime: `${notification.Transaction.Date}T${notification.Transaction.Time}.000Z`,
              merchantName:
                cardAcceptor?.MerchantName ||
                cardAcceptor?.NameAndLocation ||
                expense.merchant.name ||
                expense.merchant.rawName,
              transactionInfo,
            };
            await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
              orgID: ctx.user.orgID,
              eventType: "adjustAmount",
              data,
              snapshot: expense,
            });
          } else {
            //No expense was created, so there's nothing to reverse.
            ctx.logger.verbose("No Expense found for credit reversal. Ignoring.");
            return;
          }
        }
      },
      (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
    );
  }

  /**
   * Find any existing expenses to settle or reverse. For Comdata, a settle cannot be reversed, so only return expenses
   * where isTransactionSettled == false.
   * Find expenses that match on CorrelationId or TransactionID/ApprovalCode
   * For Comdata, a settle cannot be reversed, so only return expenses where isTransactionSettled == false.
   *
   * Returns an IMatchingExpenses where:
   *  - transactionIDMatch is the expense that matched on TransactionID/AuthorizationCode
   *  - correlationIDMatches contains the remaining elements (if any) match on CorrelationID, but not on TransactionID/AuthorizationCode
   */
  // eslint-disable-next-line max-params
  public async findMatchingExpenses(
    orgID: string,
    notification: i2cMsg.INotifyEventAdvance,
    ctx: IContext,

    _isRetry?: boolean,
  ): Promise<IMatchingExpenses> {
    const matchingExpenses: IMatchingExpenses = {
      // @ts-expect-error TS2322
      transactionIDMatch: null,
      correlationIDMatches: [],
      isUniqueTxID: true,
      isUniqueFingerprint: true,
    };

    // A synthetic transaction is one that is injected manually to correct an expense
    const isSynthetic: boolean = notification.Transaction.NotificationEventId.startsWith("CID-");

    if (isSynthetic) {
      // For synthetic transactions, don't bother with trying to correlate them on TransferID or TransactionId, just
      // assume they're unique.
      ctx.logger.verbose(
        "CID transaction notification received, assuming it's unique and unrelated to anything",
        { notification },
      );
    } else {
      const correlationID = notification.Transaction.TransferID;

      ctx.logger.verbose(`Getting Expenses with the same correlationID: ${correlationID}`);

      const expenses: IExpense[] = await RepositoryProvider.getInstance(ctx).getByCorrelationID(
        orgID,
        // @ts-expect-error TS2345
        correlationID,
      );

      // @ts-expect-error TS18048
      const exactMatchId = `${notification.Card.CardReferenceID}|${notification.Transaction.TransferID}|${notification.Transaction.AuthorizationCode}|`;
      // @ts-expect-error TS2322
      matchingExpenses.transactionIDMatch = _(expenses).find(
        (e) =>
          !e.isTransactionSettled &&
          // @ts-expect-error TS2769
          _(e.relatedTransactions).some((r) => r.id && r.id.startsWith(exactMatchId)),
      );
      matchingExpenses.correlationIDMatches = expenses.filter(
        (e) => e.card?.referenceID === notification.Card?.CardReferenceID,
      );

      const fingerprint = notification.Transaction.TransactionFingerprint;

      if (fingerprint) {
        const fingerprintMatch = _(expenses).find((e) =>
          _(e.relatedTransactions).some((r) => r.fingerprint === fingerprint),
        );
        matchingExpenses.isUniqueFingerprint = !fingerprintMatch;
      }
    }

    return matchingExpenses;
  }
}
