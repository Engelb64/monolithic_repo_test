import * as _ from "lodash";
import * as uuid from "uuid";

import { CardStatus, type ICard } from "@core/cards-sdk";
import {
  AirPNRDataMap,
  BookingType,
  Card,
  CarPNRDataMap,
  EntityType,
  Expenses as ExpenseService,
  HotelPNRDataMap,
  Organizations,
  TMCName,
  TransactionMessageType,
  Users,
  type IComdataTransactionInfo,
  type IExpense,
  type IExpenseSummary,
  type ILevel2Data,
} from "@core/center-sdk";
import type { ICardStatusElement, ICardTransactionElement, IEventHeader } from "@core/comdata";
import { TransactionType } from "@core/comdata/src/interfaces/TransactionType";
import { ApiResponse, Time, Utils, type Api, type IContext, type IUser } from "@core/common";
import { fake } from "@core/fake-data";
import type { AcceptableMonth } from "@core/fake-data/src/Spotnana";
import { MCCGroups, type MCC } from "@core/merchants-sdk";
import { Validators } from "@core/service";
import type { SQSClient } from "@core/sqs";
import { TripDetailsResponseTripStatusEnum, type Pnr, type TripDetailsResponse } from "@core/tmcs";

import { Expenses } from "./expenses";

type OrganizationService = typeof Organizations;

enum Operations {
  expense = "expense",
  spotnana = "spotnana",
  level2 = "level2",
}

enum Scenario {
  perfect = "perfect",
  good = "good",
  manyGoodBookings = "manyGoodBookings",
  manyGoodExpenses = "manyGoodExpenses",
  none = "none",
}

type SyntheticTripDetails = { tripDetails: Partial<TripDetailsResponse> };

type CardStatusWebhookInput = {
  bin?: ICardStatusElement["bin"];
  blockReasonCode?: string;
  cycleAmountLimit?: ICardStatusElement["cardLimits"]["cycleAmountLimit"];
  cycleAmountLimitAvailable?: ICardStatusElement["cardLimits"]["cycleAmountLimit"];
  cycleAmountLimitHold?: ICardStatusElement["cardLimits"]["cycleAmountLimitHold"];
  cycleTransactionLimit?: ICardStatusElement["cardLimits"]["cycleTransactionLimit"];
  cycleTransactionLimitAvailable?: ICardStatusElement["cardLimits"]["cycleTransactionLimitAvailable"];
  cycleTransactionLimitHold?: ICardStatusElement["cardLimits"]["cycleTransactionLimitHold"];
  employeeID?: string;
  expirationDate?: ICardStatusElement["expirationDate"];
  status?: CardStatus;
};

type CardTransactionWebhookInput = {
  cardToken: string;
  orgID: string;
  transactionType: ICardTransactionElement["type"];
  acceptLocation?: ICardTransactionElement["merchant"]["name"];
  acceptorId?: string;
  acquirerID?: string;
  approvalCode?: string | ICardTransactionElement["approvalCode"];
  authorizationTime?: ICardTransactionElement["authorizationTime"];
  bin?: ICardTransactionElement["bin"];
  correctiveAction?: string;
  declineCode?: string;
  declineMessage?: ICardTransactionElement["declineMessage"];
  declineMessge?: string;
  entryDescription?: string;
  entryType?: string;
  expirationDate?: ICardTransactionElement["expirationDate"];
  firstName?: ICardTransactionElement["card"]["cardHolderFirstName"];
  idMatchNumber?: ICardTransactionElement["idMatchNumber"];
  idMatchNumberPrefix?: string;
  lastName?: ICardTransactionElement["card"]["cardHolderLastName"];
  mcc?: ICardTransactionElement["merchant"]["mcc"];
  postControlNumber?: string | ICardTransactionElement["postControlNumber"];
  /** posted amount, in dollars */
  postedAmount?: string | ICardTransactionElement["postedAmount"];
  /** preAuth amount, in dollars */
  preAuthAmount?: string | ICardTransactionElement["preAuthAmount"];
  reversalFlag?: string;
  transactionTime?: ICardTransactionElement["transactionTime"];
};

export class Synthesize {
  /** @deprecated Replaced by webhook methods */
  static async expenseTransaction(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const body = request.requestBody;
    ctx.logger.verbose("Validating request...", { request });
    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.PostExpense,
    );
    if (errors.length !== 0) {
      // Since we only return one partial error to the caller, let's make sure the full details go into the log.
      ctx.logger.error("Invalid request body", { errors });
      return ApiResponse.invalidRequest(errors[0].message);
    }

    const merchantCode = body.merchantCode as string;
    const merchantName = body.merchantName as string;
    const merchantNameAndLocation = body.merchantNameAndLocation as string;
    const mcc = body.mcc as string;
    const cardReferenceID = body.cardReferenceID as string;
    const transactionType = body?.transactionType as string;
    const idMatchNumber = body.idMatchNumber as string;
    const deviceType = body.deviceType as string;
    const transactionCurrency = body?.transactionCurrency as string;
    const amount = body.amount as number;

    if (idMatchNumber && !/UTL[a-zA-Z0-9]{7}/g.test(idMatchNumber)) {
      return ApiResponse.invalidRequest(
        "idMatchNumber must start with UTL and be 10 characters long",
      );
    }

    // Swagger doesn't allow us to say "one or both are required" so claims they are both
    // required, but we actually only either name or nameAndLocation (or both).
    if (!merchantName && !merchantNameAndLocation)
      return ApiResponse.invalidRequest(
        "both merchantName and merchantNameAndLocation are undefined.",
      );

    if (!mcc) return ApiResponse.invalidRequest("mcc is undefined.");
    if (!amount) return ApiResponse.invalidRequest("amount is undefined.");
    if (!cardReferenceID) return ApiResponse.invalidRequest("cardReferenceID is undefined.");
    if (!transactionType) return ApiResponse.invalidRequest("transactionType is undefined.");

    // Make sure card is allowed to create a synthetic expense
    if (!(await Expenses.isAllowedToCreateSyntheticExpense(cardReferenceID, ctx))) {
      return ApiResponse.invalidRequest(
        `CardReferenceId ${cardReferenceID} is not allowed to create a synthetic expense.`,
      );
    }

    // Construct transferID
    const transferID = idMatchNumber || `UTL${Expenses.getTransferID().toUpperCase()}`;
    const reversalFlag = "N";

    // Build the notification that will trigger the expenses service to create the expense
    const notification = await Expenses.getNotification({
      cardReferenceID,
      transactionType,
      amountOriginal: amount,
      reversalFlag,
      merchantCodeOriginal: merchantCode,
      merchantName,
      merchantNameAndLocation,
      mcc,
      transferID,
      ctx,
      deviceType,
      transactionCurrency,
    });

    ctx.logger.verbose(`Sending ${transactionType} transaction notification`, { notification });
    return await Expenses.publishTransactionNotification(notification, ctx);
  }

  static formatTime = (time?: string): string => {
    const date = time && Date.parse(time) ? new Date(time) : new Date();
    return date.toISOString().replace("T", " ").replace("Z", "000");
  };

  static async getWebhookTransaction(
    request: Api.IRequest,
    ctx: IContext,
    organizationService: OrganizationService,
  ): Promise<IEventHeader<ICardTransactionElement>> {
    const body = request.requestBody as CardTransactionWebhookInput;

    // Fail fast if the card token is not a "test" card.
    if (!body.cardToken.startsWith("TEST-")) {
      throw ApiResponse.forbidden(
        'Synthetic transactions are restricted to test cards only, use card with "TEST-" prefix',
      );
    }

    ctx.logger.verbose("Validating request...", { request });
    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.PostWebhook,
    );
    if (errors.length !== 0) {
      // Since we only return one partial error to the caller, let's make sure the full details go into the log.
      ctx.logger.error("Invalid request body", { errors });
      throw ApiResponse.invalidRequest(`${errors[0].instance} ${errors[0].stack}`);
    }

    const org = await organizationService.getOrganization(body.orgID, ctx);
    if (!org) {
      throw ApiResponse.invalidRequest(`Cannot find org ${body.orgID}`);
    } else if (!org.sandbox) {
      throw ApiResponse.forbidden(
        "Synthetic transactions are restricted to sandbox organizations only",
      );
    }

    const cardProgram = org.cardPrograms.find((program) => program.active && program.comdataID);
    if (!cardProgram?.comdataID?.accountCode || !cardProgram?.comdataID?.customerID) {
      throw ApiResponse.invalidRequest(
        `Cannot find valid/active cardProgram for org "${org.name}" ID: ${org.ID}`,
      );
    }

    const card = await Card.getByReferenceID(ctx, body.cardToken);
    if (!card) {
      throw ApiResponse.invalidRequest(`Cannot find card ${body.cardToken}`);
    }

    const newMatchNumber = () => {
      const prefix = body.idMatchNumberPrefix || "SYN";
      const randomPart = Utils.newID().slice(0, 8).toUpperCase();
      return `${prefix}${randomPart}`;
    };

    const limitInDollars = card.limit / 100;
    const postedAmount =
      (typeof body.postedAmount === "string"
        ? Number.parseFloat(body.postedAmount)
        : body.postedAmount) ??
      (body.transactionType == TransactionType.preAuthorization ||
      body.transactionType == TransactionType.authorization
        ? 0
        : 100);
    const preAuthAmount =
      (typeof body.preAuthAmount === "string"
        ? Number.parseFloat(body.preAuthAmount)
        : body.preAuthAmount) ??
      postedAmount ??
      100;

    if (limitInDollars < postedAmount || limitInDollars < preAuthAmount) {
      throw ApiResponse.invalidRequest(
        `Card limit ${limitInDollars} is less than postedAmount ${postedAmount} or preAuthAmount ${preAuthAmount}`,
      );
    }
    if (!preAuthAmount && !postedAmount) {
      throw ApiResponse.invalidRequest(
        "Please provide at least one non-zero value for postedAmount or preAuthAmount",
      );
    }

    // transactionTime

    const transaction: ICardTransactionElement = {
      idMatchNumber: body.idMatchNumber || newMatchNumber(),
      approvalCode:
        (typeof body.approvalCode === "string"
          ? Number.parseInt(body.approvalCode)
          : body.approvalCode) || 12345,
      bin: "12345",
      transactionTime: Synthesize.formatTime(body.transactionTime),
      authorizationTime: Synthesize.formatTime(body.authorizationTime || body.transactionTime),
      type: body.transactionType,
      postControlNumber:
        (typeof body.postControlNumber === "string"
          ? Number.parseInt(body.postControlNumber)
          : body.postControlNumber) || 0,
      postedAmount,
      preAuthAmount,
      acquirerId: body.acquirerID || "000000",
      card: {
        bin: body.bin || "001122",
        cardHolderFirstName: body.firstName || card.cardholder?.firstName || "CARDHOLDER",
        cardHolderLastName: body.lastName || card.cardholder?.lastName || "SYNTHETIC",
        cardLastFour: card.last4!,
        employeeNumber: card.cardReferenceID,
        misc1: `${ctx.env.toUpperCase()}:${card.cardholderID.slice(0, 9).toUpperCase()}`,
        misc2: card.cardholderID.slice(9).toUpperCase(),
        token: card.cardReferenceID,
      },
      merchant: {
        mcc: body.mcc || "1562",
      },
      pos: {
        acceptLocation: body.acceptLocation || "SYNTHETIC LOCATION",
        acceptorId: body.acceptorId || "268348010213349",
        entryDescription: body.entryDescription || "SYNTHETIC DESCRIPTION",
        entryType:
          (typeof body.entryType === "string" ? Number.parseInt(body.entryType) : body.entryType) ||
          10,
      },
      expirationDate: body.expirationDate || "3012",
      reversalFlag: body.reversalFlag || "N",
    };

    if (body.transactionType === "DECLINE") {
      transaction.declineCode = body.declineCode || "54";
      transaction.declineMessage = body.declineMessage || "CARD IS NOT ACTIVE";
      transaction.correctiveAction =
        body.correctiveAction || "VERIFY CARD STATUS AND ACTIVATE CARD";
    }

    return {
      creationTime: transaction.transactionTime,
      event: "card-transaction-events",
      id: Utils.newID(),
      metadata: {
        change: "card-transaction",
        changeTime: transaction.transactionTime,
        changeType: "UPDATE",
        isRestored: true,
      },
      customer: {
        accountNumber: cardProgram.comdataID.accountCode,
        id: cardProgram.comdataID.customerID,
        accountName: "", // Not necessary for test data
        name: "", // Not necessary for test data
      },
      elements: [transaction],
    };
  }

  static getCardStatusWebhook(
    card: ICard,
    input: CardStatusWebhookInput,
    ctx: IContext,
  ): IEventHeader<ICardStatusElement> {
    const timeNow = new Date().toISOString().replace("T", " ").replace("Z", "000");
    const CardStatusMap = {
      [CardStatus.IssuedInactive]: "BLOCKED",
      [CardStatus.Open]: "ACTIVE",
      [CardStatus.Lost]: "LOST",
      [CardStatus.Stolen]: "STOLEN",
      [CardStatus.NoWithdrawals]: "BLOCKED",
      [CardStatus.Closed]: "PERMANENT BLOCK",
      [CardStatus.LostCardNotCaptured]: "LOST",
      [CardStatus.StolenCardNotCaptured]: "STOLEN",
      [CardStatus.Inactive]: "BLOCKED",
      [CardStatus.Reissued]: null,
      [CardStatus.FraudBlocked]: "FRAUD",
    };

    const [accountCode, customerID] = card.cardProgramInstanceID.split("|");
    if (!accountCode || !customerID) {
      throw ApiResponse.invalidRequest(
        `Card ${card.ID} has a malformed cardProgramInstanceID: ${card.cardProgramInstanceID}`,
      );
    }

    const status =
      (input.status && CardStatusMap[input.status]) || CardStatusMap[card.statusCode] || "BLOCKED";

    const cycleAmountLimit = input.cycleAmountLimit || card.limit / 100 || 10000;
    const cycleAmountLimitAvailable =
      input.cycleAmountLimitAvailable ??
      card.cardLimits?.cycleAmountLimitHold ??
      (card.balance ? card.balance / 100 : 0);
    const cycleTransactionLimit = input.cycleTransactionLimit || 99;
    const cycleTransactionLimitAvailable =
      input.cycleTransactionLimitAvailable ?? cycleTransactionLimit;
    const cycleTransactionLimitHold = input.cycleTransactionLimitHold || 0;

    return {
      creationTime: timeNow,
      event: "card-status-events",
      id: Utils.newID(),
      metadata: {
        change: "card",
        changeTime: timeNow,
        changeType: "UPDATE",
      },
      customer: {
        accountNumber: accountCode,
        id: customerID,
        accountName: "",
        name: "",
      },
      elements: [
        {
          bin: input.bin || "012345",
          cardBlockReasonCode: input.blockReasonCode || "0",
          cardContact: {
            // These are required for the type, but can be ignored
            addressLine1: "",
            addressLine2: "",
            attention: "",
            city: "",
            company: "",
            state: "",
            zip: "",
          },
          cardHolderFirstName: card.cardholder?.firstName || "CARDHOLDER",
          cardHolderLastName: card.cardholder?.lastName || "SYNTHETIC",
          cardLastFour: card.last4,
          cardLimits: {
            cycleAmountLimit,
            cycleAmountLimitAvailable,
            cycleAmountLimitHold: card.cardLimits?.cycleAmountLimitHold || 0,
            cycleAmountLimitUsed: cycleAmountLimit - cycleAmountLimitAvailable,
            cycleTransactionLimit,
            cycleTransactionLimitAvailable,
            cycleTransactionLimitHold,
            cycleTransactionLimitUsed: cycleTransactionLimit - cycleTransactionLimitAvailable,
            // We don't currently use daily limit info, so just pass some bogus defaults
            dailyAmountLimit: 9999,
            dailyAmountLimitAvailable: 9999,
            dailyAmountLimitHold: 0,
            dailyAmountLimitUsed: 0,
            dailyTransactionLimit: 99,
            dailyTransactionLimitAvailable: 99,
            dailyTransactionLimitHold: 0,
            dailyTransactionLimitUsed: 0,
          },
          creationDate: timeNow,
          employeeId: input.employeeID || card.cardReferenceID,
          token: card.cardReferenceID,
          expirationDate: input.expirationDate || card.expirationYYMM || "1230",
          misc1: `${ctx.env.toUpperCase()}:${card.cardholderID.slice(0, 9).toUpperCase()}`,
          misc2: card.cardholderID.slice(9).toUpperCase(),
          modificationTime: timeNow,
          status,
        },
      ],
    };
  }

  static async webhookTransaction(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const data = await Synthesize.getWebhookTransaction(request, ctx, Organizations);
    const { approvalCode, postedAmount, preAuthAmount, type, idMatchNumber } = data.elements[0]!;
    const amount = postedAmount || preAuthAmount;

    ctx.logger.verbose(`Sending ${type} ${idMatchNumber} for ${amount}`);

    const serviceRequest = Utils.getLambdaServiceRequest(
      "transactions",
      3,
      0,
      "POST",
      "/v3.1/card/transaction",
      ctx,
    );
    serviceRequest.body = data;
    await serviceRequest.send();

    return ApiResponse.ok({
      expenseUrl: `/expenses/v3.0?transactionid=${idMatchNumber}&orgid=${request.requestBody.orgID}`,
      idMatchNumber,
      approvalCode,
      type,
      amount,
    });
  }

  static async webhookCardProvision(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const cardToken = request.pathParams?.cardToken;
    if (!cardToken) throw ApiResponse.parameterRequired("cardToken");

    const card = await Utils.retry(
      async () => await Card.getByReferenceID(ctx, cardToken),
      (ex) => ex.statusCode === 500,
      3,
    );

    if (!card) {
      throw ApiResponse.notFound(`Card ${cardToken} is not found.`);
    }

    const [, customerID] = card.cardProgramInstanceID.split("|");
    if (!customerID?.startsWith("TEST-")) {
      ctx.logger.verbose("Trying to provision non-test card", { card });
      throw ApiResponse.forbidden("Synthetic provision is for test cards only");
    }

    const input: CardStatusWebhookInput = {
      employeeID: "CIDP123456789100",
      status: CardStatus.IssuedInactive,
    };
    const data = Synthesize.getCardStatusWebhook(card, input, ctx);
    const serviceRequest = Utils.getLambdaServiceRequest(
      "transactions",
      3,
      0,
      "POST",
      "/v3.1/card/status",
      ctx,
    );
    serviceRequest.body = data;
    await serviceRequest.send();

    return ApiResponse.ok({
      cardUrl: `/cards/v3.0/${cardToken}?orgid=${card.orgID}`,
      cardToken,
      ID: card.ID,
    });
  }

  static async webhookCardStatus(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const cardToken = request.pathParams?.cardToken;
    if (!cardToken) throw ApiResponse.parameterRequired("cardToken");
    if (!cardToken.startsWith("TEST-")) {
      throw ApiResponse.forbidden("Synthetic card status is for test cards only");
    }

    const body = request.requestBody;
    if (body.limit && body.cycleAmountLimit) {
      throw ApiResponse.invalidRequest("Cannot specify both limit and cycleAmountLimit");
    }
    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.PostCardStatusWebhook,
    );
    if (errors.length !== 0) {
      // Since we only return one partial error to the caller, let's make sure the full details go into the log.
      ctx.logger.error("Invalid request body", { errors });
      throw ApiResponse.invalidRequest(`${errors[0].instance} ${errors[0].stack}`);
    }

    if (body.limit && !body.cycleAmountLimit) {
      body.cycleAmountLimit = body.limit;
    }

    const card = await Card.getByReferenceID(ctx, cardToken);
    if (!card) {
      throw ApiResponse.notFound(`Card ${cardToken} is not found.`);
    }

    const data = Synthesize.getCardStatusWebhook(card, body, ctx);
    const serviceRequest = Utils.getLambdaServiceRequest(
      "transactions",
      3,
      0,
      "POST",
      "/v3.1/card/status",
      ctx,
    );
    serviceRequest.body = data;
    await serviceRequest.send();

    return ApiResponse.ok({
      cardUrl: `/cards/v3.0/${card.cardReferenceID}?orgid=${card.orgID}`,
      cardToken: card.cardReferenceID,
      ID: card.ID,
    });
  }

  static async triggerAcxLevel2Data(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const expenseID = request.pathParams?.expenseID;
    if (!expenseID) return ApiResponse.invalidParameter("expenseID");
    const orgID = request.queryParams?.orgID ?? request.queryParams?.orgid; // back compat - all query params should be lowercase
    if (!orgID) return ApiResponse.notFound("orgid");
    const allowInvalid: boolean = _.isEqual(request.queryParams?.allowinvalid ?? "false", "true");

    const errors = Validators.SchemaValidator.validate(
      request.requestBody,
      ctx.params?.OpenAPI.definitions.PostAcxLevel2Data,
    );
    if (errors.length !== 0) {
      // Since we only return one partial error to the caller, let's make sure the full details go into the log.
      ctx.logger.error("Invalid request body", { errors });
      return ApiResponse.invalidRequest(errors[0].message);
    }

    const level2Data: IExpenseSummary["level2Data"] = request.requestBody;

    if (allowInvalid) {
      const numLevel2Types = _.sum([
        // lodash auto-casts boolean to number
        !!level2Data?.airfare,
        !!level2Data?.hotel,
        !!level2Data?.rental,
        !!level2Data?.rail,
      ]);
      if (numLevel2Types > 1) {
        return ApiResponse.invalidRequest(
          "Only one of airfare, hotel, rental, rail can be specified. Enable 'allowinvalid' to override.",
        );
      }
    }

    // TODO: validate format of request.requestBody consistent with IExpenseSummary
    //       Maybe https://github.com/gristlabs/ts-interface-checker ?

    ctx.logger.verbose("Look up expense", { orgID, expenseID });
    const expense = await Expenses.getExpenseByID(orgID, expenseID, ctx);
    if (!expense) {
      ctx.logger.error(`couldn't find expense id ${expenseID} for orgID ${orgID}`);
      return ApiResponse.notFound(`couldn't find expense id ${expenseID} for orgID ${orgID}`);
    }
    ctx.logger.verbose("Found expense", { expense });

    // Find the related POST transaction so we can get the correct date
    let transactionInfo: IComdataTransactionInfo | null = null;
    if (expense.relatedTransactions && expense.relatedTransactions.length > 0) {
      for (const transaction of expense.relatedTransactions) {
        const thisTransactionInfo = ExpenseService.parseTransactionInfoId(transaction.id);
        if (thisTransactionInfo.type === TransactionMessageType.settle) {
          transactionInfo = thisTransactionInfo;
          break;
        }
      }
    }
    if (!transactionInfo) {
      ctx.logger.error(`expense id ${expenseID} doesn't relate to a POST transaction`, { expense });
      return ApiResponse.invalidRequest(
        `expense id ${expenseID} must relate to POST transaction in order to send level2data`,
      );
    }

    const messageBody: IExpenseSummary = {
      // We could add the expense ID here but the point is to replicate what we get
      // from acxscraper, and allow expense-correlator to find/assign the id itself.
      // ID: expense.ID,
      orgID: expense.orgID,
      userID: expense.userID,
      amountDue: expense.amount,
      cardToken: transactionInfo.cardToken,
      // @ts-expect-error TS2322
      last4: expense.card?.last4,
      controlNumber: 1234,
      idMatchNumber: transactionInfo.idMatchNumber,
      internalTransactionNumber: "T1234",
      approvalCode: transactionInfo.approvalCode,
      transactionDateTime: transactionInfo.date, // yes, "date" not "dateTime"
      postedDateTime: `${transactionInfo.date} ${transactionInfo.time}`, // ComData format
      level2Data,
      type: "Debit",
      product: [],
      merchantData: { ...expense.merchant, ...expense.merchantData },
    };

    const sqsClient: SQSClient = (ctx as any).params?.Level2SQS;

    try {
      ctx.logger.verbose("Adding the message to queue:", { messageBody });
      const result = await sqsClient.send(messageBody);
      return ApiResponse.ok({ result, messageBody });
    } catch (error) {
      ctx.logger.error("Enqueue failed", { error });
      return ApiResponse.serverError(error);
    }
  }

  static async spotnanaTrip(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const body = request.requestBody;
    // This endpoint only works with CR creds, so pull orgID from the query params
    const orgID = request.queryParams?.orgID ?? request.queryParams?.orgid; // back compat - all query params should be lowercase
    if (!orgID) return ApiResponse.notFound("orgid");

    ctx.logger.verbose("Validating request", { body });
    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.PostSpotnanaTrip,
    );
    if (errors.length !== 0) {
      // Since we only return one partial error to the caller, let's make sure the full details go into the log.
      ctx.logger.error("Invalid request body", { errors });
      return ApiResponse.invalidRequest(errors[0].message);
    }
    if (body.random && body.tripDetails) {
      // Since we only return one partial error to the caller, let's make sure the full details go into the log.
      let err;
      if (!_.isBoolean(body.random)) {
        err = "Invalid request body: random property must be boolean.";
      }
      err = "Invalid request body: random and tripDetails can't exist on the same body";
      ctx.logger.error(err);
      return ApiResponse.invalidRequest(err);
    }

    ctx.logger.verbose("Checking org for spotnana", { orgID });
    ctx.user.orgID = orgID;
    const org = await Organizations.getOrganization(orgID, ctx);
    if (_.isEmpty(org?.partnerFields?.spotnana?.orgID)) {
      const errMsg = `orgid ${orgID} is not enabled for spotnana`;
      ctx.logger.error(errMsg);
      return ApiResponse.invalidRequest(errMsg);
    }

    let tripDetails: TripDetailsResponse;
    if (body.random) {
      fake.seed(); // re-seed faker with a random value to override the hard-coded test seed.
      tripDetails = fake.travel.spotnana.tripDetailsResponse(body);
    } else {
      ({ tripDetails } = body);
    }

    const syncTime = Time.now();
    const results: unknown[] = [];
    for (const pnr of tripDetails.pnrs) {
      const tripDetailsSyncMsg = {
        orgID: org.ID,
        pnrInfo: pnr,
        lastSyncDateTime: syncTime,
        tmcName: TMCName.spotnana,
        entityType: EntityType.trips,
        externalOrgID: org.partnerFields?.spotnana?.orgID,
        tripID: tripDetails.basicTripInfo.tripId,
      };
      const result = await ctx.params?.TMCTripDetailsSyncClient.send(tripDetailsSyncMsg);
      results.push(result);
    }

    return ApiResponse.ok({ tripDetails, results });
  }

  static async generateMatchingBooking(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const body = request.requestBody;
    // This endpoint only works with CR creds, so pull orgID from the query params
    const orgID = request.queryParams?.orgID ?? request.queryParams?.orgid; // back compat - all query params should be lowercase
    if (!orgID) return ApiResponse.notFound("orgid");

    ctx.logger.verbose("Validating request", { body });
    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.PostBookingMatching,
    );
    if (errors.length !== 0) {
      // Since we only return one partial error to the caller, let's make sure the full details go into the log.
      ctx.logger.error("Invalid request body", { errors });
      return ApiResponse.invalidRequest(errors[0].message);
    }

    const userID = body.userID as string;
    const cardReferenceID = body.cardReferenceID as string; // card must be in allowedCards.json
    const travelerIDs = (body.travelerIDs ?? []) as string[];
    const isOOP = (body.isOOP ?? false) as boolean;
    const isAmountBelowThreshold = (body.isBelowThresholdAmount ?? false) as boolean;
    let operations = body.operations as Operations[];
    const bookingType = body.bookingType as BookingType;
    const scenario = body.scenario as Scenario;

    if (!userID) return ApiResponse.invalidRequest("userID is undefined.");
    if (!isOOP && !cardReferenceID) {
      return ApiResponse.invalidRequest(
        "cardReferenceID is undefined, but it's required for non-OOP expenses.",
      );
    }
    const card = await Card.getByReferenceID(ctx, cardReferenceID);
    if (!card) {
      throw ApiResponse.invalidRequest(`Cannot find card ${cardReferenceID}`);
    }
    if (!card.expirationYYMM) {
      throw ApiResponse.invalidRequest("Test card is not valid. Needs expirationYYMM.");
    }

    if (card.statusCode !== CardStatus.Open) {
      throw ApiResponse.invalidRequest(`Card status is ${card.statusCode}, must be Open`);
    }
    if (!operations && !scenario)
      return ApiResponse.invalidRequest("either operations or scenario is required.");
    if (!bookingType) return ApiResponse.invalidRequest("bookingType is undefined.");

    if (scenario) {
      try {
        operations = Synthesize.getOperations(scenario, isOOP, bookingType);
      } catch (error) {
        return ApiResponse.invalidRequest((error as Error).message);
      }
    }

    if (isOOP && operations.includes(Operations.level2)) {
      return ApiResponse.invalidRequest("level2 operation is not valid for OOP expenses");
    }

    if (
      operations.includes(Operations.level2) &&
      (!operations.includes(Operations.expense) ||
        operations.indexOf(Operations.level2) < operations.indexOf(Operations.expense))
    ) {
      return ApiResponse.invalidRequest("expense should always precede creation level2.");
    }

    const org = await Organizations.getOrganization(orgID, ctx);
    if (!org.partnerFields?.spotnana?.orgID && operations.includes(Operations.spotnana)) {
      return ApiResponse.invalidRequest("org doesn't have spotnana integration");
    }

    fake.seed();
    let expenseObj: IExpense, pnr: Pnr, level2Data: Partial<IExpenseSummary>;
    const user = await Users.getByID_private(userID, ctx);
    // MAYBE: consider using Users.getBatchUser_private as we move to multi-traveler
    if (user?.orgID !== orgID) {
      return ApiResponse.invalidRequest("user orgID doesn't match orgID provided");
    }

    let traveler: IUser | undefined;
    if (travelerIDs.length === 0 || (travelerIDs.length === 1 && travelerIDs[0] === userID)) {
      traveler = user;
    } else if (travelerIDs.length > 1) {
      // be explicit about what scenario(s) we support
      return ApiResponse.invalidRequest("Multi-traveler scenario is not currently supported");
    } else {
      // only 1 traveler
      const [travelerID] = travelerIDs;
      if (!travelerID) {
        return ApiResponse.invalidRequest("travelerID is required to create booking data");
      }
      traveler = await Users.getByID_private(travelerID, ctx);
      if (traveler?.orgID !== orgID) {
        return ApiResponse.invalidRequest("traveler orgID doesn't match orgID provided");
      }
    }
    if (!traveler) {
      return ApiResponse.invalidRequest("travelerID is not valid");
    }

    const { loginID: bookerEmail, firstName: bookerFirstName, lastName: bookerLastName } = user;
    const { loginID: userEmail, firstName: userFirstName, lastName: userLastName } = traveler;
    const cardLast4 = await Synthesize.generateLast4({ ctx, userID, isOOP, cardReferenceID });
    const { ID: mcc, name: merchantName } = Synthesize.getRandomTravelMerchant(bookingType);
    const tolerances = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
      },
      "configure-travel-automation-tolerances",
    );
    if (!tolerances) {
      return ApiResponse.serverError("Unable to load automation tolerances feature flag.");
    }
    if (!tolerances[bookingType]) {
      return ApiResponse.invalidRequest(
        `Unable to find tolerances config for bookingType: ${bookingType}`,
      );
    }
    const tolerance = tolerances[bookingType];
    const minFuzziness = tolerance.percentageAmount / 10;
    const amountFuzziness = fake.number.float({
      min: minFuzziness,
      max: tolerance.percentageAmount * 0.5,
      multipleOf: minFuzziness,
    });

    const overrides: {
      bookerEmail: string;
      bookerFirstName: string;
      bookerLastName: string;
      cardExpiryMonth: AcceptableMonth;
      cardExpiryYear: number;
      cardLast4: string;
      userEmail: string;
      userFirstName: string;
      userLastName: string;
      amount?: number;
      merchantName?: string;
    } = {
      bookerEmail,
      bookerFirstName,
      bookerLastName,
      userEmail,
      userFirstName,
      userLastName,
      cardLast4,
      cardExpiryMonth: Number(card.expirationYYMM!.toString().slice(-2)) as AcceptableMonth,
      cardExpiryYear: Number(card.expirationYYMM!.toString().slice(0, 2)),
    };
    if (isAmountBelowThreshold) {
      overrides.amount = Math.ceil(
        tolerance.incidentalThresholdAmount -
          Math.max(1, Math.floor(Math.random() * (tolerance.incidentalThresholdAmount - 1))),
      );
      ctx.logger.info(`Amount ${overrides.amount} is below threshold`);
    }

    switch (bookingType) {
      case BookingType.airfare:
        pnr = fake.spotnana.createFakeSpotnanaAirPNR(overrides);
        expenseObj = fake.spotnana.convertAirfareSpotnanaPnrToExpense(pnr, userID);
        expenseObj.transactionID = `UTL${fake.number.int({ min: 1000000, max: 9999999 })}`;
        if (scenario && scenario !== Scenario.perfect) {
          expenseObj.amount = Math.ceil(expenseObj.amount - amountFuzziness * expenseObj.amount);
        }
        level2Data = fake.spotnana.convertAirfareSpotnanaExpenseToLevel2(pnr, expenseObj);
        break;
      case BookingType.vehicleRental:
        pnr = fake.spotnana.createFakeSpotnanaCarPNR({ ...overrides, merchantName });
        expenseObj = fake.spotnana.convertVehicleSpotnanaPnrToExpense(pnr, mcc, userID);
        expenseObj.transactionID = `UTL${fake.number.int({ min: 1000000, max: 9999999 })}`;
        if (scenario && scenario !== Scenario.perfect) {
          expenseObj.amount = Math.ceil(expenseObj.amount - amountFuzziness * expenseObj.amount);
        }
        level2Data = fake.spotnana.convertVehicleSpotnanaExpenseToLevel2(pnr, expenseObj);
        break;
      case BookingType.hotel:
        pnr = fake.spotnana.createFakeSpotnanaHotelPNR({ ...overrides, merchantName });
        expenseObj = fake.spotnana.convertHotelSpotnanaPnrToExpense(pnr, mcc, userID);
        expenseObj.transactionID = `UTL${fake.number.int({ min: 1000000, max: 9999999 })}`;
        if (scenario && scenario !== Scenario.perfect) {
          expenseObj.amount = Math.ceil(expenseObj.amount - amountFuzziness * expenseObj.amount);
        }
        level2Data = fake.spotnana.convertHotelSpotnanaExpenseToLevel2(pnr, expenseObj);
        break;
      default:
        return ApiResponse.invalidRequest("bookingType is unsupported.");
    }
    const { level2Data: level2Body, amountDue } = level2Data;
    if (!level2Body) {
      return ApiResponse.invalidRequest("level2 doesn't exist for this expense.");
    }

    // Something in the logic above can occasionally result in an incorrect value
    // for the expense amount. Make sure we keep the override value.
    if (overrides.amount) {
      expenseObj.amount = overrides.amount;
    }

    const amount = (BookingType.hotel ? expenseObj.amount : amountDue)!;
    const synthExpense = Synthesize.createSynthExpense({
      expenseObj,
      amount,
      isOOP,
      cardReferenceID,
    });
    const tripDetails = Synthesize.createTripDetails(pnr);

    ctx.logger.verbose("Generating matching booking", {
      operations,
      synthExpense,
      level2Body,
      tripDetails,
    });

    let expense;
    for (const [i, operation] of operations.entries()) {
      switch (operation) {
        case Operations.expense:
          if (scenario?.startsWith("many") && i === 1) {
            // 'manyGoodExpenses' scenario
            const amountConflicting = Math.floor(
              expenseObj.amount + amountFuzziness * expenseObj.amount,
            );
            const synthExpenseConflicting = Synthesize.createSynthExpense({
              expenseObj,
              amount: amountConflicting,
              isOOP,
              cardReferenceID,
            });
            await Expenses.create({ ctx, body: synthExpenseConflicting, orgID, isOOP, user });
          } else {
            expense = await Expenses.create({ ctx, body: synthExpense, orgID, isOOP, user });
            ctx.logger.verbose("Synth expense was created", { expense });
          }
          break;
        case Operations.level2: {
          const level2 = await Expenses.triggerLevel2({
            ctx,
            expenseID: expense.ID,
            body: level2Body,
            orgID,
          });
          ctx.logger.verbose("Synth level2 data was triggered", { level2 });
          break;
        }
        case Operations.spotnana:
          if (scenario?.startsWith("many") && i === 1) {
            // 'manyGoodBookings' scenario
            const tripDetailsConflicting = Synthesize.createTripDetails(pnr, bookingType);
            await Expenses.triggerSpotnana(ctx, tripDetailsConflicting, orgID);
          } else {
            const spotnanaDetails = await Expenses.triggerSpotnana(ctx, tripDetails, orgID);
            ctx.logger.verbose("Synth spotnana data was triggered", { spotnanaDetails });
          }
          break;
        default:
          return ApiResponse.invalidRequest("Invalid operation");
      }
    }

    const response: {
      expenseID: string;
      level2Data: ILevel2Data;
      spotnanaData: SyntheticTripDetails;
      synthExpense: Partial<IExpense>;
    } = {
      expenseID: expense?.ID,
      synthExpense,
      level2Data: level2Body,
      spotnanaData: tripDetails,
    };
    return ApiResponse.ok(response);
  }

  private static createSynthExpense({
    expenseObj,
    amount,
    isOOP,
    cardReferenceID,
  }: {
    amount: number;
    expenseObj: Partial<IExpense>;
    isOOP: boolean;
    cardReferenceID?: string;
  }): Partial<IExpense> {
    const synthExpense = {
      merchantCode: "",
      merchantName: expenseObj.merchant?.name,
      merchantNameAndLocation: expenseObj.merchant?.rawName,
      mcc: expenseObj.merchant?.categoryCode,
      amount,
      transactionType: "Posted",
      idMatchNumber: expenseObj.transactionID,
      approvalCode: String(fake.number.int({ min: 1, max: 9999 })),
      isOOP,
      cardReferenceID,
    };

    const synthOOPExpense = {
      merchantName: expenseObj.merchant?.name,
      mcc: expenseObj.merchant?.categoryCode,
      amount,
      isOOP,
    };

    return isOOP ? synthOOPExpense : synthExpense;
  }

  private static createTripDetails(pnr: Pnr, bookingType?: BookingType): SyntheticTripDetails {
    if (bookingType) {
      let conflictingNumber: string;
      // manyGood* scenarios
      switch (bookingType) {
        case BookingType.airfare:
          conflictingNumber = pnr.pnrDetails.airPnr?.ticketInfos?.[0]?.ticketNumber
            ? [...pnr.pnrDetails.airPnr.ticketInfos[0].ticketNumber].reverse().join("")
            : fake.helpers.replaceSymbols("##########");
          _.set(pnr, AirPNRDataMap.ticketNumber, conflictingNumber);
          break;
        case BookingType.vehicleRental:
          _.set(pnr, CarPNRDataMap.rentalAgreementNumber, uuid.v4());
          break;
        case BookingType.hotel:
          (conflictingNumber = pnr.pnrDetails.hotelPnr?.reservationInfo?.bookingInfo
            ?.vendorConfirmationNumber
            ? [...pnr.pnrDetails.hotelPnr.reservationInfo.bookingInfo.vendorConfirmationNumber]
                .reverse()
                .join("")
            : fake.helpers.replaceSymbols("##########")),
            _.set(pnr, HotelPNRDataMap.confirmationNumber, conflictingNumber);
          break;
        default:
          throw new Error(`${bookingType} booking type is not supported`);
      }

      if (pnr.basicTripInfo?.tripId)
        pnr.basicTripInfo.tripId = [...pnr.basicTripInfo.tripId].reverse().join("");
      if (pnr.pnrId) pnr.pnrId = [...pnr.pnrId].reverse().join("");
    }

    const tripDetails: SyntheticTripDetails = {
      tripDetails: {
        basicTripInfo: pnr.basicTripInfo,
        pnrs: [pnr],
        tripStatus: TripDetailsResponseTripStatusEnum.COMPLETED,
      },
    };
    return tripDetails;
  }

  private static getRandomTravelMerchant(bookingType: BookingType): MCC {
    switch (bookingType) {
      case BookingType.airfare:
        return fake.helpers.arrayElement(Object.values(MCCGroups.airline.mccs));
      case BookingType.vehicleRental:
        return fake.helpers.arrayElement(Object.values(MCCGroups.carRentals.mccs));
      case BookingType.hotel:
        return fake.helpers.arrayElement(Object.values(MCCGroups.lodging.mccs));
      default:
        throw new Error(`${bookingType} booking type is not supported`);
    }
  }

  private static async generateLast4({
    ctx,
    userID,
    isOOP,
    cardReferenceID,
  }: {
    cardReferenceID: string;
    ctx: IContext;
    isOOP: boolean;
    userID: string;
  }): Promise<string> {
    let cardLast4 = `UTL${fake.number.int({ min: 1001, max: 9999 })}`;
    // Make sure card is allowed to create a synthetic expense
    if (!isOOP) {
      if (!(await Expenses.isAllowedToCreateSyntheticExpense(cardReferenceID, ctx))) {
        throw ApiResponse.invalidRequest(
          `CardReferenceId ${cardReferenceID} is not allowed to create a synthetic expense.`,
        );
      }
      const card = await Card.getByReferenceID(ctx, cardReferenceID);
      if (!card) {
        throw ApiResponse.invalidRequest(`Cannot find card ${cardReferenceID}`);
      }
      cardLast4 = card.last4!;
      if (card.cardholderID !== userID) {
        ctx.logger.info("Card of another user was used to generate booking");
      }
    }
    return cardLast4;
  }

  private static getOperations(
    scenario: Scenario,
    isOOP: boolean,
    bookingType: BookingType,
  ): Operations[] {
    const L1_L2_S = [Operations.expense, Operations.level2, Operations.spotnana];
    const L1_S = [Operations.expense, Operations.spotnana];
    const S_S_L1 = [Operations.spotnana, Operations.spotnana, Operations.expense];
    const L1_L1_S = [Operations.expense, Operations.expense, Operations.spotnana];
    const L1 = [Operations.expense];
    const S = [Operations.spotnana];
    const S_S = [Operations.spotnana, Operations.spotnana];
    const NONE = [];
    let operations: Operations[];

    switch (scenario) {
      case Scenario.perfect:
        if (bookingType === BookingType.airfare || bookingType === BookingType.vehicleRental) {
          operations = isOOP ? S : L1_L2_S;
        } else if (bookingType === BookingType.hotel && isOOP) {
          operations = S;
        } else {
          throw new Error("perfect match is not supported for this booking type");
        }
        break;
      case Scenario.good:
        if (bookingType === BookingType.airfare || bookingType === BookingType.vehicleRental) {
          operations = isOOP ? S : L1_S;
        } else {
          operations = isOOP ? S : L1_L2_S;
        }
        break;
      case Scenario.manyGoodExpenses:
        operations = isOOP ? S : L1_L1_S;
        break;
      case Scenario.manyGoodBookings:
        operations = isOOP ? S_S : S_S_L1;
        break;
      case Scenario.none:
        operations = isOOP ? NONE : L1;
    }
    return operations;
  }
}
