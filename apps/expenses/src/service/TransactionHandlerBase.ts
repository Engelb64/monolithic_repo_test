import _ from "lodash";

import { type ICard } from "@core/cards-sdk";
import {
  Merchants,
  parseMerchantNameAndLocation,
  TransactionMessageType,
  type IExpense,
  type IMerchantData,
  type ITransactionData,
  type ITransactionInfo,
} from "@core/center-sdk";
import { CIDError, Utils, type IContext } from "@core/common";
import { getEventStore, isRetryableError, type IDBEventItem } from "@core/dynamodb";
import { isRetryableMongoError } from "@core/mongo";
import type { i2cMsg } from "@core/processor-client";

import { Expenses } from "./Expenses";
import { RepositoryProvider } from "./repository/RepositoryProvider";
import type { IExpenseDetails, IMatchingExpenses, RecommendationOutput } from "./Types";

export type IExpenseStub = Partial<IExpense> & {
  amount: number;
  card: {
    referenceID: string;
    type: string;
    cardBehavior?: string;
    cardFormat?: string;
    fullName?: string;
    last4?: string;
  };
  dateTime: string;
  isTransactionSettled: boolean;
  relatedTransactions: ITransactionInfo[];
  attendees?: any;
  expenseTypeID?: string;
  isASplit?: boolean;
  isOOP?: boolean;
  isPersonal?: boolean;
  logoUri?: string;
  merchantCategoryCode?: string;
  merchantData?: IMerchantData;
  merchantID?: string;
  merchantName?: string;
  merchantRawName?: string;
  ocrData?: any;
  policyID?: string;
  postedDateTime?: string;
  transactionData?: ITransactionData;
  transactionID?: string;
};

export abstract class TransactionHandlerBase {
  static getMessageType(messageType: string): string {
    return messageType.slice(0, 2); // these can vary in last digits but we aren't interested to that level
  }

  static getMessageTypeString(messageType: string): string | undefined {
    const differentiator: string = TransactionHandlerBase.getMessageType(messageType);
    const typeMap: Record<string, string> = {
      "01": "authorize",
      "02": "settle",
      "04": "reverse",
      "07": "servicefee",
    };

    return typeMap[differentiator];
  }

  public abstract handle(
    notification: i2cMsg.INotifyEventAdvance,
    card: ICard,
    ctx: IContext,
  ): Promise<void>;

  public abstract createExpenseFromTransaction(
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
  ): Promise<IExpense>;

  public abstract findMatchingExpenses(
    orgID: string,
    i2cNotification: i2cMsg.INotifyEventAdvance,
    ctx,
    isRetry?: boolean,
  ): Promise<IMatchingExpenses>;

  public abstract dateTimeToUTC(date: string, time: string): string;

  public canIgnore(notification: i2cMsg.INotifyEventAdvance | null, ctx: IContext): boolean {
    //notification can be null for certain transaction types (like "EXPIRED")
    if (notification === null) {
      return true;
    }

    const transactionType = notification.Transaction.TransactionType;
    const messageType = TransactionHandlerBase.getMessageTypeString(
      notification.Transaction.MessageType,
    );
    ctx.logger.verbose(`Transaction ${messageType} event received.`);

    //
    //NOTE: For reference, check out Worker.handleTransaction() in processor-gateway-ec2/worker.ts.
    //
    if (
      !transactionType ||
      !["00", "01", "20", "22", "27", "50"].includes(transactionType) ||
      !["authorize", "settle", "reverse", "servicefee"].includes(messageType!)
    ) {
      ctx.logger.verbose(
        `Ignoring notification with transaction type ${transactionType}, messageType: ${messageType}.`,
      );
      return true;
    }

    // ignore declined transactions
    const transactionResponseCode = notification.Transaction.TransactionResponseCode;
    if (transactionResponseCode && transactionResponseCode == "61") {
      ctx.logger.verbose(
        `Ignoring notification with transaction responseCode ${transactionResponseCode} (transaction denied).`,
      );
      return true;
    }

    // ignore $0.00 transactions
    if (0 === _.get(notification, "Transaction.TransactionAmount")) {
      ctx.logger.verbose(`Ignoring $0.00 notification with transaction type ${transactionType}.`);
      return true;
    }

    return false;
  }

  /**
   * If multiple auth events come in for the same Expense then we will aggregate the amounts and add the new
   * TransactionID to the expense so we can find the Expense if a new event comes in that is related to an
   * aggregated event.
   * Steps:
   *   1) Find the matching Expenses based on the correlationID
   *   2) If no Expenses are isTransactionSettled then add the TransactionAmount to the Expense's amount
   *   3) If an Expense is isTransactionSettled then ignore the auth since it came in after the settle
   */
  public abstract onAuthorizationReceived(
    ctx: IContext,
    {
      i2cNotification,
      card,
    }: {
      card: ICard;
      i2cNotification: i2cMsg.INotifyEventAdvance;
    },
  ): Promise<void>;

  /**
   * If multiple settle events come in for the same Expense then we want to do one of two things
   *  1) If there is an existing unsettled Expense then settle it.
   *  2) If there is no existing unsettled Expense then create a new Expense.
   */

  public async onSettlementReceived(
    ctx: IContext,
    {
      i2cNotification,
      card,
    }: {
      card: ICard;
      i2cNotification: i2cMsg.INotifyEventAdvance;
    },
  ): Promise<void> {
    //Determine if an expense was created. If one was, then update it. If not, create now.

    const transactionInfo: ITransactionInfo = TransactionHandlerBase.createTransactionInfo(
      i2cNotification,
      TransactionMessageType.settle,
    );
    const eventStore = getEventStore(ctx);

    await Utils.retry(
      async (error) => {
        const matchingExpenses = await this.findMatchingExpenses(
          ctx.user.orgID,
          i2cNotification,
          ctx,
          !!error,
        );
        if (!matchingExpenses.isUniqueFingerprint) {
          const { TransferID: transferID, TransactionFingerprint: transactionFingerprint } =
            i2cNotification.Transaction;
          ctx.logger.verbose(
            `Ignoring settle transaction event ${transferID}, fingerprint ${transactionFingerprint}`,
          );
          return;
        }

        const events: IDBEventItem[] = [];
        const snapshots: Partial<IExpense>[] = [];
        const expense =
          matchingExpenses.transactionIDMatch &&
          !matchingExpenses.transactionIDMatch.isTransactionSettled
            ? matchingExpenses.transactionIDMatch
            : matchingExpenses.correlationIDMatches?.find((e) => !e.isTransactionSettled);
        if (expense) {
          const cardAcceptor = i2cNotification.Transaction.CardAcceptor;

          // A transactionIDMatch means it matches on idMatchNumber and approvalCode, and isn't posted yet, so let's just settle the unsettled expense
          const event = eventStore.createEvent("settle", expense.orgID!, {
            ID: expense.ID,
            postedDateTime: this.dateTimeToUTC(
              i2cNotification.Transaction.Date,
              i2cNotification.Transaction.Time,
            ),
            merchantRawName: cardAcceptor?.NameAndLocation || cardAcceptor?.MerchantName,
            transactionInfo,
            transactionData: TransactionHandlerBase.getTransactionDataToInject(cardAcceptor),
            merchant: null,
          });

          if (!expense.merchant.ID) {
            // CV3-4716 Try to get the merchant if it does not exist
            ctx.logger.verbose(
              `Merchant ID doesn't exist on the expense ${expense.ID}. Getting merchant...`,
            );
            const merchantData = await TransactionHandlerBase.getMerchantInfoToInject(
              i2cNotification,
              ctx,
            );
            if (merchantData) {
              ctx.logger.verbose("augmenting settled expense with info from Merchant service", {
                merchantData,
              });
              event.data.merchant = merchantData;
            }
          }

          const merchantData = TransactionHandlerBase.getMerchantDataToInject(cardAcceptor);
          if (!_.isEqual(expense?.merchantData, merchantData)) {
            event.data.merchantData = merchantData;
          }

          snapshots.push(expense);
          events.push(event);
        } else {
          // There is no existing expense to settle, so let's create a new one
          const aggregateInfo: {
            authAmount: number;
            authExpenses: IExpense[];
            postAmount: number;
          } = {
            authAmount: 0,
            postAmount: 0,
            authExpenses: [],
          };

          // Reconcile all the related auths and posts by approvalCode
          if (matchingExpenses.correlationIDMatches) {
            for (const expenseItem of matchingExpenses.correlationIDMatches) {
              // @ts-expect-error TS18048
              for (const transactionInfoItem of expenseItem.relatedTransactions) {
                // the transaction id is `${cardToken}|${idMatchNumver}|${approvalCode}|...`
                const idParts = transactionInfoItem.id.split("|");
                const approvalCode: number =
                  transactionInfoItem.amount >= 0 ? Number(idParts[2]) : 0;

                if (approvalCode == Number(i2cNotification.Transaction.AuthorizationCode)) {
                  switch (transactionInfoItem.type) {
                    case TransactionMessageType.auth: // auth
                      aggregateInfo.authAmount += transactionInfoItem.amount;
                      aggregateInfo.authExpenses.push(expenseItem);
                      break;
                    case TransactionMessageType.fee: // fee
                      console.error(
                        "Unhandled transaction type: fee",
                        JSON.stringify(transactionInfoItem),
                      );
                      break;
                    case TransactionMessageType.reverse: // reverse
                      aggregateInfo.authAmount += transactionInfoItem.amount;
                      break;
                    case TransactionMessageType.settle: // settle
                      aggregateInfo.postAmount += transactionInfoItem.amount;
                      break;
                  }
                }
              }
            }
            ctx.logger.verbose(
              `Aggregated auth/post data for ${i2cNotification.Transaction.TransferID}`,
              {
                transactionInfo,
                aggregateInfo,
              },
            );
          }

          const newExpense: IExpense = await this.createExpenseFromTransaction(ctx, {
            notification: i2cNotification,
            transactionInfo,
            card,
          });

          const [authExpense] = aggregateInfo.authExpenses;
          if (authExpense) {
            newExpense.dateTime = authExpense.dateTime;
          }
          const event = eventStore.createEvent("create", ctx.user.orgID, newExpense);
          events.push(event);
          snapshots.push({ ID: newExpense.ID });
        }

        await RepositoryProvider.getInstance(ctx).writeEventsAndSnapshots({
          events,
          snapshots,
          skipRetry: true,
        });
      },
      (ex) => {
        if (isRetryableError(ex) || isRetryableMongoError(ex)) {
          ctx.logger.verbose(
            `First attempt to settle ${i2cNotification.Transaction.TransferID} had a conflict. Trying again...`,
          );
          return true;
        }

        ctx.logger.error("Non-retryable error occurred", {
          error: CIDError.exposeErrorProperties(ex),
        });
        return false;
      },
      2,
    );
  }

  public abstract onReverseReceived(
    messageType: string,
    i2cNotification: i2cMsg.INotifyEventAdvance,
    ctx: IContext,
  ): Promise<void>;

  public static async createExpenseFromStub(
    expenseStub: IExpenseStub,
    notification: i2cMsg.INotifyEventAdvance,
    ctx: IContext,
  ): Promise<IExpense> {
    // try to find the merchant details
    const merchantData = await TransactionHandlerBase.getMerchantInfoToInject(notification, ctx);
    if (merchantData) {
      ctx.logger.verbose("augmenting new expense with info from Merchant service", {
        merchantData,
      });
      expenseStub.merchantID = merchantData.ID;
      expenseStub.merchantName = merchantData.name;
      expenseStub.merchantRawName = merchantData.rawName;
      expenseStub.logoUri = merchantData.logoUri;
    }

    let recommendation: RecommendationOutput = { expenseTypes: null };
    if (
      ctx.user.hasToggle("expense.types.useRecommendationService") &&
      !!expenseStub.merchantName
    ) {
      //Use the ET recommendation service to get a recommendation.
      ctx.logger.verbose(
        "Using the expense type recommendation service to get a recommended expense type...",
      );
      recommendation = await RepositoryProvider.getInstance(ctx).getExpenseTypeRecommender(
        expenseStub.merchantCategoryCode,
        expenseStub.merchantName,
      );
    }

    if (recommendation.expenseTypes?.[0]) {
      const [expenseType] = recommendation.expenseTypes;
      expenseStub.expenseTypeID = expenseType.ID;
      ctx.logger.verbose(`Expense type is ${expenseType.name}.`);
    } else {
      // User will need to select the expense type.
      // @ts-expect-error TS2322
      expenseStub.expenseTypeID = null;
    }

    ctx.logger.verbose("Creating expense from transaction...", { expenseStub });
    const [expense] = await Expenses.createNewExpenseObject(ctx, {
      user: ctx.user,
      body: expenseStub,
      ignorePolicyCheck: true,
    });

    ctx.logger.verbose("Expense type recommendation:", {
      ...recommendation,
      expenseID: expense.ID,
    });

    //If the expense was created from an auth, then set the status to "pendingSettlement"
    //so the apps can show it in read-only mode.
    if (!expenseStub.isTransactionSettled) expense.status = "pendingSettlement";
    if (expenseStub.isPendingSettle) expense.isPendingSettle = "Y";

    return expense;
  }

  public static createTransactionInfo(
    i2cNotification: i2cMsg.INotifyEventAdvance,
    type: TransactionMessageType,
  ): ITransactionInfo {
    const transactionInfo: ITransactionInfo = {
      id: i2cNotification.Transaction.TransactionId,
      type,
      // @ts-expect-error TS18048
      amount: -i2cNotification.Transaction.TransactionAmount,
    };

    if (i2cNotification.Transaction.TransactionResponseCode) {
      transactionInfo.responseCode = i2cNotification.Transaction.TransactionResponseCode;
    }

    if (i2cNotification.Transaction.TransactionFingerprint) {
      transactionInfo.fingerprint = i2cNotification.Transaction.TransactionFingerprint;
    }

    if (i2cNotification.Transaction.RetrievalReferenceNo) {
      transactionInfo.postControlNumber = i2cNotification.Transaction.RetrievalReferenceNo;
    }

    return transactionInfo;
  }

  public static async getMerchantInfoToInject(
    i2cNotification: i2cMsg.INotifyEventAdvance,
    ctx: IContext,
  ): Promise<IExpenseDetails["merchant"] | null> {
    // try to find the merchant details
    const cardAcceptor = i2cNotification.Transaction.CardAcceptor;
    if (!cardAcceptor) {
      return null;
    }
    const transID =
      i2cNotification?.Transaction?.TransferID ??
      i2cNotification?.Transaction?.RetrievalReferenceNo;
    const rawName = cardAcceptor?.NameAndLocation || cardAcceptor?.MerchantName; // Prefer the longer name variant for rawName
    const merchantQueryResponse = await Merchants.getMerchants(ctx, transID, cardAcceptor).catch(
      (ex) => {
        ctx.logger.warn(`failed to locate merchant for '${rawName}'`, { ex });
      },
    );
    if (merchantQueryResponse && !_.isEmpty(merchantQueryResponse.items)) {
      const merchantCandidates = merchantQueryResponse.items;
      const [chosenOne] = merchantCandidates; // returned in order of match quality
      if (!chosenOne) {
        return null;
      }
      const cleanName = chosenOne.name?.trim() || chosenOne.friendlyName?.trim();
      if (!cleanName) {
        return null;
      }
      ctx.logger.verbose(`located merchant to match '${rawName}': '${cleanName}`);
      // This will eventually be used to write/overwrite merchant data inside of a new or existing expense
      ctx.logger.verbose(
        `preparing to augment expense with first match of ${merchantCandidates.length} merchants`,
        { merchantCandidates },
      );
      return {
        ID: chosenOne.ID,
        name: cleanName,
        rawName,
        // merchant service might have returned a different mcc for consolidated
        // merchants, so let's prefer the original one if we have it.
        categoryCode: cardAcceptor.MCC || chosenOne.merchantCategoryCode || "",
        logoUri: chosenOne.logoUri,
      };
    }

    return null;
  }

  public static getMerchantDataToInject(cardAcceptor?: i2cMsg.ICardAcceptor): IMerchantData {
    if (_.isEmpty(cardAcceptor)) {
      return {};
    }
    const parsed = parseMerchantNameAndLocation(cardAcceptor.NameAndLocation);
    return {
      name: cardAcceptor.MerchantName || parsed.submerchantName || parsed.name,
      location: parsed.location || "",
      code: cardAcceptor.MerchantCode,
      addressLine1: cardAcceptor.MerchantAddressLine1,
      addressLine2: cardAcceptor.MerchantAddressLine2,
      city: cardAcceptor.MerchantCity,
      state: cardAcceptor.MerchantState,
      zip: cardAcceptor.MerchantZipCode,
    };
  }

  public static getTransactionDataToInject(cardAcceptor?: i2cMsg.ICardAcceptor): ITransactionData {
    if (_.isEmpty(cardAcceptor)) {
      return {};
    }
    return {
      cardPresence: Expenses.getCardPresence(cardAcceptor?.DeviceType),
      entryDescription: cardAcceptor.EntryDescription,
      deviceType: cardAcceptor.DeviceType,
      acquirerID: cardAcceptor.AcquirerId,
    };
  }
}
