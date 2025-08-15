import * as _ from "lodash";

import { CardStatus, type ICard } from "@core/cards-sdk";
import {
  Card as CardService,
  Expenses as ExpenseService,
  type IExpense,
  type IExpenseSummary,
  type ILevel2Data,
} from "@core/center-sdk";
import type { ICardTransactionEventEnvelope } from "@core/comdata";
import {
  TransactionType,
  type TTransactionType,
} from "@core/comdata/src/interfaces/TransactionType";
import {
  ApiResponse,
  CIDError,
  S3UtilsV2,
  Time,
  Utils,
  type Api,
  type IContext,
  type IUser,
} from "@core/common";
import type { i2cMsg } from "@core/processor-client";
import type { TripDetailsResponse } from "@core/tmcs";

import { SNSPublisher } from "./SNSPublisher";
import { Toggles } from "./toggles";

type TransactionMessageDetails = {
  MessageType: string;
  ResponseCode: string;
  TransactionType: string;
};

type IRequestBody = {
  amount?: number;
  merchantName?: string;
  merchantNameAndLocation?: string;
};

type SynthExpense = { transactionType?: string } & Partial<IExpense>;

export class Expenses {
  private static allowedCardsFile = "create-expense-allowed-cards.json";
  private static allowedCards: string[] | null = null;
  private static allowedCardsFullDetails: Record<string, Record<string, string>> | null = null;

  static async getAllowedSyntheticExpenseCards(request: Api.IRequest, ctx: IContext) {
    // This endpoint should be inaccessible to anyone except CR creds, but just in case someone
    // accidentally exposes it in permissions.ts, let's make it can't run in prod.
    if (ctx.env == "prod") {
      ctx.logger.error("Attempt to access expenses/allowedcards from invalid environment", {
        request,
      });
      return ApiResponse.forbidden();
    }
    if (!Expenses.allowedCardsFullDetails) {
      const cardReferenceIDs = await Expenses.getAllowedCardReferenceIDsInEnvironment(ctx);
      ctx.logger.verbose("Retrieved card reference IDs", { cardReferenceIDs });

      const cards: Record<string, Record<string, string>> = {};
      for (const cardReferenceID of cardReferenceIDs) {
        try {
          ctx.logger.verbose(`Looking up card for ${cardReferenceID}`);
          const card = await Expenses.getCardByReferenceID(cardReferenceID, ctx);
          ctx.logger.verbose(`Retrieved card for ${cardReferenceID}`, { card });
          if (card) {
            cards[cardReferenceID] = {
              userEmail: "TBD", // to be filled in below
              userID: card.cardholderID,
              orgID: card.orgID,
            };
            try {
              ctx.logger.verbose(`Looking up user ${card.cardholderID}`);
              const user = await Toggles.getUser(ctx, card.cardholderID);
              ctx.logger.verbose(`Retrieved user ${card.cardholderID}`, { user });
              // emailAddress will be 'unknown' if unverified, so prefer loginID
              cards[cardReferenceID]!.userEmail = user?.loginID || user?.emailAddress;
            } catch (error) {
              // @ts-expect-error this needs to be looked at
              cards[cardReferenceID].userEmail = error;
            }
          } else {
            cards[cardReferenceID] = { err: "card return value was empty" };
          }
        } catch (error) {
          // @ts-expect-error this needs to be looked at
          cards[cardReferenceID] = { error };
        }
      }
      Expenses.allowedCardsFullDetails = cards;
    }

    return ApiResponse.ok(Expenses.allowedCardsFullDetails);
  }

  static async settleTransaction(request: Api.IRequest, ctx: IContext) {
    const expenseID = request.pathParams?.expenseID;
    const orgID = request.queryParams?.orgID ?? request.queryParams?.orgid; // back compat - all query params should be lowercase
    const { requestBody } = request;
    if (!orgID) return ApiResponse.invalidParameter("orgid");
    if (!expenseID) return ApiResponse.invalidRequest("Path parameter 'expenseID' is undefined");
    const transactionType = "Posted";
    const reversalFlag = "N";

    return await Expenses.sendSettleOrReversalTransactionForExpense({
      orgID,
      expenseID,
      transactionType,
      reversalFlag,
      requestBody,
      ctx,
    });
  }

  static async reverseTransaction(request: Api.IRequest, ctx: IContext) {
    const expenseID = request.pathParams?.expenseID;
    const orgID = request.queryParams?.orgID ?? request.queryParams?.orgid; // back compat - all query params should be lowercase
    const { requestBody } = request;
    if (!orgID) throw ApiResponse.invalidParameter("orgid");
    if (!expenseID) throw ApiResponse.invalidRequest("Path parameter 'expenseID' is undefined.");
    const transactionType = "Authorized";
    const reversalFlag = "Y";

    return await Expenses.sendSettleOrReversalTransactionForExpense({
      orgID,
      expenseID,
      transactionType,
      reversalFlag,
      requestBody,
      ctx,
    });
  }

  private static async sendSettleOrReversalTransactionForExpense(input: {
    ctx: IContext;
    expenseID: string;
    orgID: string;
    requestBody: IRequestBody;
    reversalFlag: string;
    transactionType: string;
  }) {
    const { orgID, expenseID, transactionType, reversalFlag, requestBody, ctx } = input;
    ctx.logger.verbose(`Getting expense ${expenseID}`);
    const expense = await Expenses.getExpenseByID(orgID, expenseID, ctx);
    if (!expense) return ApiResponse.notFound(`Expense with ID ${expenseID} not found.`);
    ctx.logger.verbose(`Expense with ID ${expenseID} retrieved.`);

    const { amount } = requestBody;
    const cardReferenceID = expense.card?.referenceID;
    const settleOrReverseAmount = amount ?? expense.amount;
    const merchantName = requestBody.merchantName ?? expense.merchant?.name;
    const merchantNameAndLocation =
      requestBody.merchantNameAndLocation ?? expense.merchant?.rawName;
    const mcc = expense.merchant?.categoryCode;
    const transferID = expense.transactionID;

    // Make sure we do have transferID
    if (!transferID)
      return ApiResponse.invalidRequest(`Expense ${expenseID} does not have transactionID.`);

    // Make sure we do have cardReferenceID
    if (!cardReferenceID)
      return ApiResponse.invalidRequest(`Expense ${expenseID} does not have card.referenceID.`);

    // Make sure card is allowed to settle a synthetic expense
    if (!(await Expenses.isAllowedToCreateSyntheticExpense(cardReferenceID, ctx))) {
      return ApiResponse.invalidRequest(
        `CardReferenceId ${cardReferenceID} is not allowed to create a synthetic expense.`,
      );
    }

    const notification = await Expenses.getNotification({
      cardReferenceID,
      transactionType,
      amountOriginal: settleOrReverseAmount,
      reversalFlag,
      merchantCodeOriginal: undefined,
      merchantName,
      merchantNameAndLocation,
      mcc,
      transferID,
      ctx,
    });
    if (notification) {
      const type = reversalFlag === "Y" ? "reversal" : "settle";
      ctx.logger.verbose(`Sending ${type} transaction notification`, { notification });
      return await Expenses.publishTransactionNotification(notification, ctx);
    }
    return ApiResponse.notFound("Cannot send reversal/settle notification for expense");
  }

  public static async getNotification(input: {
    amountOriginal: number;
    cardReferenceID: string;
    ctx: IContext;
    mcc: string | null | undefined;
    merchantName: string;
    merchantNameAndLocation: string;
    reversalFlag: string;
    transactionType: string;
    transferID: string;
    deviceType?: string;
    merchantCodeOriginal?: string;
    transactionCurrency?: string;
  }): Promise<i2cMsg.INotifyEventAdvance> {
    const {
      cardReferenceID,
      transactionType,
      amountOriginal,
      reversalFlag,
      merchantCodeOriginal,
      merchantName,
      merchantNameAndLocation,
      mcc,
      transferID,
      ctx,
      deviceType,
    } = input;
    let amount = amountOriginal;
    let merchantCode = merchantCodeOriginal;
    ctx.logger.verbose(`Getting card by referenceID ${cardReferenceID}`);
    const card = await Expenses.getCardByReferenceID(cardReferenceID, ctx);

    if (!card) {
      throw new Error(`Card with referenceID ${cardReferenceID} not found.`);
    }
    ctx.logger.verbose(`Card ${cardReferenceID} retrieved.`);

    const now = Expenses.getTimeInTimeZone(new Date(), "America/Chicago");
    const notificationEventId = Expenses.getTransferID();
    const authorizationCode = 123456;
    const [transactionDate] = now.toISOString().split("T");
    const transactionTime = now.getHours() + ":" + now.getMinutes() + ":" + now.getSeconds();
    const transactionMessageDetails = Expenses.convertTransactionType(
      transactionType,
      reversalFlag,
    );
    if (!transactionMessageDetails) {
      throw new CIDError(`Invalid transactionType '${transactionType}'`);
    }

    // Ensure that amount is negative for transactionType "Credit" or reversal
    if ((transactionType === "Credit" || reversalFlag === "Y") && amount > 0) {
      amount = -amount;
    }

    if (!merchantCode) {
      // Wasn't provided a code?  Let's just make one up.
      merchantCode = Expenses.hashStringToCode(merchantNameAndLocation || merchantName);
    }

    const notification: i2cMsg.INotifyEventAdvance = {
      Header: {
        Id: Utils.newID(),
        UserId: card.cardholderID,
        Password: "",
        MessageCreationDateTime: Time.now(),
      },
      Transaction: {
        MessageType: transactionMessageDetails.MessageType,
        Date: transactionDate ?? "",
        Time: transactionTime,
        Additional: {
          Data1: "",
          Data2: "",
        },
        CardAcceptor: {
          MerchantCode: merchantCode,
          NameAndLocation: merchantNameAndLocation,
          MerchantName: merchantName,
          MerchantAddressLine1: "address line 1",
          MerchantAddressLine2: "address line 2",
          MerchantCity: "SEATTLE",
          MerchantState: "WA",
          MerchantZipCode: "85034-3802",
          MCC: mcc ?? undefined,
          EntryDescription: "SYNTHETIC",
          DeviceType: deviceType ?? "80", //  "80" should map to CardPresence.CardPresent
          AcquirerId: "SYNTHETIC",
        },
        TransactionId: `${cardReferenceID}|${transferID}|${authorizationCode}|${transactionType}|${reversalFlag}|${transactionDate}|${transactionTime}|${amount}`,
        TransactionType: transactionMessageDetails.TransactionType,
        RequestedAmount: -amount,
        RequestedAmountCurrency: undefined, // CorPay doesn't (yet) include valid data here
        TransactionAmount: -amount,
        TransactionCurrency: undefined, // CorPay doesn't (yet) include valid data here
        TransactionResponseCode: transactionMessageDetails.ResponseCode,
        InterchangeFee: 0,
        PANEntryMode: "SYNTHETIC", // identical to CardAcceptor.EntryDescription
        AuthorizationCode: String(authorizationCode),
        NetworkId: "Comdata",
        TransferID: transferID,
        NotificationEventId: notificationEventId,
      },
      Card: {
        CardNo: `5XXXXXXXXXXX${card.last4}`,
        CardStatus: CardStatus.Open,
        CardProgramID: card.cardProgramInstanceID,
        CardReferenceID: card.cardReferenceID,
        CustomerId: Expenses.getCustomerID(card.cardProgramInstanceID),
        LastName: "Name Placeholder",
      },
    };

    return notification;
  }

  private static toWebhookTransactionType(transactionType: string): TTransactionType {
    switch (transactionType) {
      case "Authorized":
        return TransactionType.authorization;

      case "Posted":
        return TransactionType.post;

      case "Credit":
        return TransactionType.credit;

      case "Declined":
        return TransactionType.decline;
      default:
        throw new Error("Invalid transaction type provided");
    }
  }

  /** @deprecated Replaced by webhook methods */
  private static notificationToWebhook(ctx: IContext, notification: i2cMsg.INotifyEventAdvance) {
    const { Transaction, Card, Header } = notification;
    const {
      CardAcceptor,
      TokenExpirationDate,
      RequestedAmountCurrency: requestedAmountCurrency,
      TransactionCurrency: transactionCurrency,
      TransactionId: transactionId,
    } = Transaction;
    const [accountNumber] = (Card?.CardProgramID || "").split("|");
    const [
      ,
      transferID,
      authorizationCode,
      transactionType,
      reversalFlag,
      transactionDate,
      transactionTime,
      amount,
    ] = transactionId.split("|");

    if (
      !Card?.CardReferenceID ||
      !transactionType ||
      !authorizationCode ||
      !amount ||
      !transferID ||
      !reversalFlag
    )
      throw new Error("required parameter is missing");

    const webhook: ICardTransactionEventEnvelope = {
      env: ctx.env,
      userID: Header.UserId,
      cardToken: Card?.CardReferenceID,
      contentType: "application/json",
      content: {
        type: Expenses.toWebhookTransactionType(transactionType),
        approvalCode: Number.parseInt(authorizationCode),
        preAuthAmount: Number.parseInt(amount) / 100,
        postControlNumber: 0,
        postedAmount: Number.parseInt(amount) / 100,
        idMatchNumber: transferID,
        reversalFlag,
        transactionTime: `${transactionDate} ${transactionTime}`,
        authorizationTime: `${transactionDate} ${transactionTime}`,
        expirationDate: String(TokenExpirationDate),
        acquirerId: CardAcceptor?.AcquirerId ?? "",
        requestedAmountCurrency,
        transactionCurrency,
        card: {
          employeeNumber: Card.CardReferenceID,
          token: Card.CardReferenceID,
          cardHolderFirstName: "Firstname",
          cardHolderLastName: "Lastname",
          cardLastFour: Card?.CardNo ? Card?.CardNo.replace("5XXXXXXXXXXX", "") : "1234",
          misc1: "",
          misc2: "",
        },
        merchant: {
          // @ts-expect-error TS2322
          mcc: CardAcceptor?.MCC,
          name: CardAcceptor?.MerchantName,
          address: {
            addressLine1: CardAcceptor?.MerchantAddressLine1 ?? "",
            addressLine2: CardAcceptor?.MerchantAddressLine2,
            city: CardAcceptor?.MerchantCity ?? "",
            state: CardAcceptor?.MerchantState ?? "",
            country: "USA",
            zip: CardAcceptor?.MerchantZipCode ?? "",
          },
        },
        pos: {
          acceptorId: CardAcceptor?.MerchantCode ?? "",
          acceptLocation: CardAcceptor?.NameAndLocation ?? "",
          entryType: Number.parseInt(CardAcceptor?.DeviceType || "0"),
          entryDescription: CardAcceptor?.EntryDescription ?? "",
        },
      },
      customer: {
        id: Card?.CustomerId ?? "",
        accountNumber: accountNumber ?? "",
        name: "Synthetic",
        accountName: "Synthetic",
      },
    };

    return webhook;
  }

  /** @deprecated Replaced by webhook methods */
  public static async publishTransactionNotification(
    notification: i2cMsg.INotifyEventAdvance,
    ctx: IContext,
  ) {
    const notificationPublisher = SNSPublisher.getInstance(ctx);

    // getCardByReferenceID has already been called at least once to build the notification
    // but we need the orgID in order to look up the expense later.
    const cardReferenceID = notification.Card?.CardReferenceID;
    if (!cardReferenceID) throw new Error("cardReferenceID is required to get cards");

    ctx.logger.verbose(`Looking up card for ${cardReferenceID}`);
    let card: ICard;
    try {
      card = await Expenses.getCardByReferenceID(cardReferenceID, ctx);
      ctx.logger.verbose(`Retrieved card for ${cardReferenceID}`, { card });
    } catch (error) {
      ctx.logger.error("publishTransactionNotification failed to retrieve card info", {
        error,
        errorStr: String(error),
        notification,
      });
      return ApiResponse.serverError(error);
    }

    try {
      const message = Expenses.notificationToWebhook(ctx, notification);
      const response = await notificationPublisher.publish(
        message,
        notification.Transaction.TransactionType ?? "",
      );
      ctx.logger.verbose("Successfully sent webhook transaction notification!", { response });

      // Wait a couple seconds for the expenses service to create the expense
      await Utils.wait(2 * 1000);

      let expense;
      const transactionInfo = ExpenseService.parseTransactionInfoId(
        notification.Transaction.TransactionId,
      );

      const retryFunc = async (): Promise<IExpense | null> => {
        try {
          const result = await ExpenseService.get(
            ctx,
            { transactionid: transactionInfo.idMatchNumber },
            card.orgID,
          );
          // Now that we can synthesize expenses with the same transaction id, this
          // might have returned more than one match. Do our best to return the most
          // recent expense (hopefully the one we just created).
          const expenses = _.get(result, "items", []).sort((a, b) => {
            return a.dateTime > b.dateTime ? -1 : 1;
          });
          return expenses[0] || null;
        } catch (error) {
          // @ts-expect-error TS18046
          if (error.statusCode === 404) {
            // Not found? Trigger the retry loop.
            return null;
          }
          throw error;
        }
      };

      try {
        expense = await Utils.retryWithDelay(retryFunc, true, 5);
      } catch (error) {
        expense = {
          err: CIDError.exposeErrorProperties(error),
          transactionID: transactionInfo.idMatchNumber,
          orgID: card.orgID,
        };
      }

      const result = {
        deprecated: "THIS METHOD IS DEPRECATED AND REPLACED BY /v3.0/synthetic/webhook",
        transactionID: notification.Transaction.TransactionId,
        expense,
        notification,
      };
      return ApiResponse.ok(result);
    } catch (error) {
      ctx.logger.error("Failed to send transaction notification", {
        error,
        errorStr: String(error),
        notification,
      });
      return ApiResponse.serverError(error);
    }
  }

  public static async isAllowedToCreateSyntheticExpense(
    cardReferenceID: string,
    ctx: IContext,
  ): Promise<boolean> {
    ctx.logger.verbose(
      "Checking if provided cardReferenceId is allowed to create a synthetic expense...",
    );
    try {
      const cards = await Expenses.getAllowedCardReferenceIDsInEnvironment(ctx);
      if (cards.includes(cardReferenceID)) {
        ctx.logger.verbose(
          `CardReferenceId ${cardReferenceID} is allowed to create a synthetic expense.`,
        );
        return true;
      }
      ctx.logger.verbose(
        `CardReferenceId ${cardReferenceID} does not exist in the ${Expenses.allowedCardsFile}`,
      );
      return false;
    } catch (error) {
      ctx.logger.error(`Failed to retrieve ${Expenses.allowedCardsFile} from S3.`, { error });
      return false;
    }
  }

  private static async getCardByReferenceID(
    cardReferenceID: string,
    ctx: IContext,
  ): Promise<ICard> {
    try {
      const card = await CardService.getByReferenceID(ctx, cardReferenceID);
      if (!card) {
        throw ApiResponse.notFound();
      }
      return card;
    } catch (error) {
      ctx.logger.error(`Error occurred while getting card ${cardReferenceID}`, { error });
      throw error;
    }
  }

  static async getExpenseByID(orgID: string, expenseID: string, ctx: IContext): Promise<IExpense> {
    try {
      return ExpenseService.getByID(ctx, {
        expenseID,
        orgID,
      });
    } catch (error) {
      ctx.logger.error(`Error occurred while getting expense ${expenseID}`, { error });
      throw error;
    }
  }

  static convertTransactionType(
    transactionType: string,
    reversalFlag: string,
  ): TransactionMessageDetails {
    switch (transactionType) {
      case "Authorized": {
        const isPartial: boolean = reversalFlag == "P";
        const isReversal: boolean = reversalFlag != "N";
        // Comdata is sending Partial Reversals with the full Authorized amount. Map these to an appropriate ResponseCode that the
        // transaction handler in the Expense service will ignore. We can treat these as regular reversals if Comdata fixed the issue.
        return {
          TransactionType: "00",
          MessageType: isReversal ? "0400" : "0100",
          ResponseCode: isPartial ? "13" : "00",
        };
      }
      case "Posted":
        return {
          TransactionType: "00",
          MessageType: "0200",
          ResponseCode: "00",
        };
      case "Credit":
        return {
          TransactionType: "20",
          MessageType: "0200",
          ResponseCode: "00",
        };
      case "Declined":
        return {
          TransactionType: "00",
          MessageType: "0100",
          ResponseCode: "61",
        };
      default:
        console.log("Unknown transaction type");
        throw new Error("Unknown operator action");
    }
  }

  private static async getAllowedCardReferenceIDsInEnvironment(ctx: IContext): Promise<string[]> {
    // Fill the cache if we need to
    if (!Expenses.allowedCards) {
      let cards: Record<string, string[]>;
      try {
        const configBucket = process.env.CID_CONFIG_BUCKET;
        if (!configBucket) {
          throw ApiResponse.serverError(
            "CID_CONFIG_BUCKET environment variable must be set to get cards.",
          );
        }
        cards = await new S3UtilsV2(ctx).readJSONFile(configBucket, Expenses.allowedCardsFile);
        ctx.logger.verbose(`Retrieved ${Expenses.allowedCardsFile} file`);
      } catch (error) {
        ctx.logger.error(`Failed to retrieve ${Expenses.allowedCardsFile} config`, { error });
        throw error;
      }
      const allCards = cards[ctx.env];
      if (allCards) Expenses.allowedCards = allCards;
    }
    if (!Expenses.allowedCards) {
      throw new Error(`No cards exists in environment, ${ctx.env}`);
    }
    return Expenses.allowedCards;
  }

  private static getCustomerID(cardProgramInstanceID: string) {
    const programID = cardProgramInstanceID.split("|");
    return programID[1];
  }

  public static getTransferID() {
    const id: number = Date.now() - 1577836800000;
    return id.toString(36);
  }

  private static getTimeInTimeZone(date: Date, timeZone: string): Date {
    const invdate = new Date(
      date.toLocaleString("en-US", {
        timeZone,
      }),
    );
    const diff = date.getTime() - invdate.getTime();
    return new Date(date.getTime() - diff);
  }

  // stable hash for converting merchant names to CardAcceptorId (aka MerchantCode)
  // https://stackoverflow.com/questions/7616461/generate-a-hash-from-string-in-javascript-jquery
  private static hashStringToCode(str: string): string {
    return String(
      Math.abs(
        [...str].reduce((prevHash, currVal) => {
          const char = currVal?.codePointAt(0);
          if (char) Math.trunc((prevHash << 5) - prevHash + char);
          return prevHash;
        }, 0),
      ),
    );
  }

  static async create(input: {
    body: SynthExpense;
    ctx: IContext;
    isOOP: boolean;
    orgID: string;
    user: IUser;
  }): Promise<IExpense | null> {
    const { ctx, body, orgID, isOOP, user } = input;
    if (isOOP) ctx.user = user;
    const request = isOOP
      ? Utils.getLambdaServiceRequest("expenses", 3, 0, "POST", "/v3.0", ctx, {
          httpOptions: { timeout: 10000 },
        })
      : Utils.getLambdaServiceRequest("utils", 3, 0, "POST", "/v3.0/synthetic/expense", ctx, {
          httpOptions: { timeout: 40000 },
        });
    if (!isOOP) {
      request.pathParams.orgid = orgID;
      body.transactionType = body.transactionType || "Authorized";
    }
    request.body = body;
    const response = await request.send();

    if (isOOP) return response;

    // We can return here if the request was able to return an expense.
    if (!_.isEmpty(response.expense) && _.isEmpty(response.expense.err)) {
      return response.expense;
    }
    // But there is a chance that it was not able find the expense details before timing out, in which
    // case we have to do that now.
    const transactionInfo = ExpenseService.parseTransactionInfoId(response.transactionID);
    return await Expenses.waitForExpense({
      ctx,
      idMatchNumber: transactionInfo.idMatchNumber,
      orgID,
    });
  }

  /**
   * Expense.create might not be able to wait long enough for the expense to be created, so we might need to
   * do so on our own. This queries `expenses` several times with a delay until it gets a result or gives up.
   */
  private static async waitForExpense(input: {
    ctx: IContext;
    idMatchNumber: string;
    orgID: string;
    numQueries?: number;
  }): Promise<IExpense | null> {
    const { ctx, idMatchNumber, orgID, numQueries = 5 } = input;
    let numQueriesBeforeGivingUp = numQueries;
    if (!numQueriesBeforeGivingUp || numQueriesBeforeGivingUp < 1) {
      numQueriesBeforeGivingUp = 5;
    }
    const retryFunc = async (): Promise<IExpense | null> => {
      try {
        const result = await ExpenseService.get(ctx, { transactionid: idMatchNumber }, orgID);
        // Now that we can synthesize expenses with the same transaction id, this
        // might have returned more than one match. Do our best to return the most
        // recent expense (hopefully the one we just created).
        const expenses = (result.items || []).sort((a, b) => {
          return a.dateTime > b.dateTime ? -1 : 1;
        });
        return expenses[0] || null;
      } catch (error) {
        // @ts-expect-error TS18046
        if (error.statusCode === 404) {
          // Not found? Trigger the retry loop.
          return null;
        }
        throw error;
      }
    };

    try {
      return await Utils.retryWithDelay(retryFunc, true, numQueriesBeforeGivingUp);
    } catch {
      return null;
    }
  }

  static async triggerLevel2(input: {
    body: ILevel2Data;
    ctx: IContext;
    expenseID: string;
    orgID: string;
  }): Promise<IExpenseSummary> {
    const { ctx, expenseID, body, orgID } = input;
    const request = Utils.getLambdaServiceRequest(
      "utils",
      3,
      0,
      "POST",
      "/v3.0/synthetic/acxlevel2data/{expenseID}",
      ctx,
      {
        httpOptions: { timeout: 40000 },
      },
    );
    request.pathParams = { expenseID };
    request.queryParams = { orgid: orgID };
    request.body = body;
    const response = await request.send();
    return response.messageBody;
  }

  static async triggerSpotnana(ctx: IContext, body, orgID: string): Promise<TripDetailsResponse> {
    const request = Utils.getLambdaServiceRequest(
      "utils",
      3,
      0,
      "POST",
      "/v3.0/synthetic/spotnana/trip",
      ctx,
      {
        httpOptions: { timeout: 40000 },
      },
    );
    request.queryParams = { orgid: orgID };
    request.body = body;
    const response = await request.send();
    return response.tripDetails;
  }
}
