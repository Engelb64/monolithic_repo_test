import { createHmac } from "crypto";
import type { SQSRecord } from "aws-lambda";
import { addHours } from "date-fns";
import _ from "lodash";
import type { Document } from "mongodb";
import { v4 } from "uuid";

import { Organizations, ReimbursementStatus, type ReimbursementStatusType } from "@core/center-sdk";
import {
  ApiResponse,
  CIDError,
  isProductionEnvironment,
  Time,
  Utils,
  type Api,
  type IApiResponse,
  type IContext,
  type IPaginatedResponse,
} from "@core/common";
import { EventStoreV1 } from "@core/dynamodb";
import { Trace } from "@core/logger/src/Tracing";
import { stringifyMongo, toMongoUUID } from "@core/mongo";
import { LambdaApi } from "@core/service";
import { QueueType, type SQSClient } from "@core/sqs";

import packageJSON from "../package.json";
import {
  Dwolla,
  type DwollaCancelMessage,
  type DwollaMessageBase,
  type DwollaTransferMessage,
  type OrgSubBatchMessage,
} from "./dwolla";
import type { IDwollaDependencies } from "./lambda";
import { MongoDwollaTransfer, TransferAction } from "./MongoDwollaTransfer";
import { Report } from "./report";
import {
  DwollaEvent,
  type DwollaSecrets,
  type FindDwollaTransferParams,
  type ICreateCustomer,
  type ICreateFundingSource,
  type ICreateWebhookSubscription,
  type ICustomer,
  type IDwollaTransfer,
  type IDwollaWebhookEvent,
  type IFundingSource,
  type IFundingSourceItem,
  type IRequestClientToken,
  type IUpdateCustomer,
  type IUpdateFundingSource,
  type IUpdateWebhookSubscription,
  type IVerifyMicroDeposits,
} from "./types";
import { Users } from "./users";
import { getIdFromLink, isUUID } from "./utils";

export class API extends LambdaApi {
  // @ts-expect-error TS2564
  private baseUrl: string;

  constructor(dependencies: IDwollaDependencies) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("GET", "/v3.0/webhook-subscriptions", API.listWebhookSubscriptions.bind(API));
    this.on("POST", "/v3.0/webhook-subscriptions", API.createWebhookSubscription.bind(API));

    this.on(
      "GET",
      "/v3.0/webhook-subscriptions/{subscriptionId}",
      API.getWebhookSubscription.bind(API),
    );
    this.on(
      "PUT",
      "/v3.0/webhook-subscriptions/{subscriptionId}",
      API.updateWebhookSubscription.bind(API),
    );
    this.on(
      "DELETE",
      "/v3.0/webhook-subscriptions/{subscriptionId}",
      API.deleteWebhookSubscription.bind(API),
    );

    this.on(
      "GET",
      "/v3.0/webhook-subscriptions/{subscriptionId}/webhooks",
      API.listWebhookEvents.bind(API),
    );

    this.on("POST", "/v3.0/client-token", API.getClientToken.bind(API));

    this.on("GET", "/v3.0/business-classifications", API.getBusinessClassifications.bind(API));

    this.on("POST", "/v3.0/customers", API.createCustomer.bind(API));

    this.on("GET", "/v3.0/customers/{customerId}", API.getCustomer.bind(API));
    this.on("PUT", "/v3.0/customers/{customerId}", API.updateCustomer.bind(API));

    this.on(
      "GET",
      "/v3.0/customers/{customerId}/funding-sources",
      API.listFundingSources.bind(API),
    );
    this.on(
      "POST",
      "/v3.0/customers/{customerId}/funding-sources",
      API.createFundingSource.bind(API),
    );

    this.on("GET", "/v3.0/customers/{customerId}/balance", API.getCustomerBalance.bind(API));

    this.on("DELETE", "/v3.0/funding-sources/{fundingSourceId}", API.deleteFundingSource.bind(API));
    this.on("GET", "/v3.0/funding-sources/{fundingSourceId}", API.getFundingSource.bind(API));
    this.on("PUT", "/v3.0/funding-sources/{fundingSourceId}", API.updateFundingSource.bind(API));

    this.on("POST", "/v3.0/transfers", API.transferFunds.bind(API));
    this.on("GET", "/v3.0/transfers/", API.getTransfers.bind(API));
    this.on("POST", "/v3.0/transfers/prepare/{orgId}", API.prepareTransfers.bind(API));
    this.on(
      "POST",
      "/v3.0/transfers/summary-notification/{orgID}",
      API.summarizeTransferNotification.bind(API),
    );
    this.on("POST", "/v3.0/transfers/direct-to-indirect", API.directToIndirect.bind(API));
    this.on("POST", "/v3.0/transfers/process", API.processTransfers.bind(API));
    this.on("DELETE", "/v3.0/transfers", API.deleteAllTransfers.bind(API));

    this.on("GET", "/v3.0/transfer/{transferId}", API.getTransferByID.bind(API));
    this.on("POST", "/v3.0/transfer/payment/{transferId}", API.prepareTransferForPayment.bind(API));
    this.on("GET", "/v3.0/transfer/expense/{expenseID}", API.getTransfersByExpenseID.bind(API));
    this.on("PUT", "/v3.0/transfer/{transferId}", API.updateTransferByID.bind(API));
    this.on(
      "POST",
      "/v3.0/transfer/initiate-retry/{transferId}",
      API.initiateRetryTransferByID.bind(API),
    );
    this.on(
      "POST",
      "/v3.0/transfer/finalize-retry/{transferId}",
      API.finalizeRetryTransferByID.bind(API),
    );

    this.on(
      "GET",
      "/v3.0/funding-sources/{fundingSourceId}/micro-deposits",
      API.getMicroDepositStatus.bind(API),
    );
    this.on(
      "POST",
      "/v3.0/funding-sources/{fundingSourceId}/micro-deposits",
      API.initiateMicroDeposits.bind(API),
    );
    this.on(
      "PUT",
      "/v3.0/funding-sources/{fundingSourceId}/micro-deposits",
      API.verifyMicroDeposits.bind(API),
    );

    this.on("POST", "/v3.0/webhooks", API.handleWebHooks.bind(API));

    this.on("POST", "/v3.0/report", API.getReimbursementReportItems.bind(API));
  }

  async onEventBridgeEvent(event: { action?: string }, ctx: IContext): Promise<IApiResponse> {
    switch (event?.action) {
      case "dwollaReimbursementBatchEvent": {
        try {
          const response = await Dwolla.findAndProcessReimbursementEnabledOrgs(ctx);
          if (ApiResponse.isUnexpectedError(response)) {
            throw response;
          }
          ctx.logger.verbose("success: find and process reimbursement enabled orgs");
          return ApiResponse.noContent();
        } catch (ex) {
          ctx.logger.error("Failed to find and process reimbursement enabled orgs.", {
            error: CIDError.exposeErrorProperties(ex),
          });
          const response = ApiResponse.fromError(ex);
          if (ApiResponse.isUnexpectedError(response)) {
            throw response;
          }
          return response;
        }
      }
      default:
        ctx.logger.warn(`The action ${event?.action ?? "[UNDEFINED]"} is not supported.`, {
          event,
        });
        return ApiResponse.notImplemented();
    }
  }

  protected async onQueuedMessageEvent(record: SQSRecord, ctx: IContext): Promise<IApiResponse> {
    const msgBody = _.get(record, "body", {} as any);
    const body = typeof msgBody === "string" ? JSON.parse(msgBody) : msgBody;

    const wrappedEnvelopedBody = _.get(body, "body", null);
    const envelopedBody: any = _.isString(wrappedEnvelopedBody)
      ? JSON.parse(wrappedEnvelopedBody)
      : wrappedEnvelopedBody;

    switch (body.type) {
      case QueueType.DwollaOrgSubBatch: {
        const message = envelopedBody as OrgSubBatchMessage;
        const { batchID, orgID } = message;
        ctx.user.orgID = orgID;
        ctx.logger.verbose("Processing reimbursement enabled org sub batch", {
          body: message,
        });

        // If we are not in production, simulate the process endpoint
        if (!isProductionEnvironment(ctx)) {
          await Dwolla.processTransfers(ctx);
        }

        await Dwolla.prepareTransfers(ctx, { orgID, batchID, targetDateTime: Time.now() });
        return ApiResponse.noContent();
      }
      case QueueType.DwollaTransfer: {
        const { action } = envelopedBody as DwollaMessageBase;

        if (action === TransferAction.Cancel) {
          const { params } = envelopedBody as DwollaCancelMessage;
          const { orgID } = params;
          ctx.user.orgID = orgID;
          return Dwolla.prepareTransfers(ctx, {
            orgID,
            batchID: Utils.newID(),
            status: "Payment Error",
          });
        }

        const { transfer: params } = envelopedBody as DwollaTransferMessage;
        ctx.user.orgID = params.orgID;
        const response = await Dwolla.transferFunds(params, ctx);
        switch (response.statusCode) {
          case 429:
            break;
          case 200:
          case 201: {
            const transferId = response.body;
            ctx.logger.verbose(`Initiated Dwolla transfer succeeded (${response.statusCode})`, {
              transferId,
            });
            return ApiResponse.created(null);
          }
          default: {
            ctx.logger.error("onQueuedMessageEvent::dwolla-transfer", { params, res: response });
            const { body: resBody, statusCode } = response;
            const errors = resBody?._embedded?.errors;
            const updateSet: Record<string, any> = {
              status: "Payment Error",
              errorDetails: {
                code: resBody?.code || resBody?.message || statusCode || "unknown error",
                errorDateTime: new Date(),
              },
            };

            if (statusCode === 504) {
              updateSet.errorDetails.code = "Timeout";
              updateSet.errorDetails.description = "Request timed out, try again later.";
            }

            if (errors) {
              const [topError] = errors;
              updateSet.errorDetails = {
                code: topError?.code,
                description: topError?.message,
                explanation: topError?.path,
                errorDateTime: new Date(),
              };
            }
            try {
              const mongo = new MongoDwollaTransfer(ctx);
              // Save to mongo, but we don't need the response value here.
              await mongo.updateTransferByID(params.ID as string, updateSet);
            } catch (err) {
              // We can't re-throw the exception here because we don't want
              // to re-process the event after calling transferFunds() above.
              const error = CIDError.exposeErrorProperties(err);
              ctx.logger.error(String(error), { error });
              Trace.exception(error, { transferID: params.ID ?? "[BLANK ID]", updateSet });
            }
          }
        }
        return response;
      }
      default:
        ctx.logger.error("Unknown queue source", { record });
        break;
    }

    return ApiResponse.notImplemented();
  }

  public static async createWebhookSubscription(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    return Dwolla.createWebhookSubscription(request.requestBody as ICreateWebhookSubscription, ctx);
  }

  public static async deleteWebhookSubscription(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const id = request?.pathParams?.subscriptionId;

    // @ts-expect-error TS2345
    if (!isUUID(id)) {
      return ApiResponse.invalidParameter("subscriptionId");
    }

    // @ts-expect-error TS2345
    return Dwolla.deleteWebhookSubscription(id, ctx);
  }

  public static async getWebhookSubscription(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const id = request?.pathParams?.subscriptionId;

    // @ts-expect-error TS2345
    if (!isUUID(id)) {
      return ApiResponse.invalidParameter("subscriptionId");
    }

    // @ts-expect-error TS2345
    return Dwolla.getWebhookSubscription(id, ctx);
  }

  public static async listWebhookSubscriptions(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    return Dwolla.listWebhookSubscriptions(ctx);
  }

  public static async updateWebhookSubscription(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const id = request?.pathParams?.subscriptionId;

    // @ts-expect-error TS2345
    if (!isUUID(id)) {
      return ApiResponse.invalidParameter("subscriptionId");
    }

    return Dwolla.updateWebhookSubscription(
      // @ts-expect-error TS2345
      id,
      request.requestBody as IUpdateWebhookSubscription,
      ctx,
    );
  }

  public static async listWebhookEvents(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const id = request?.pathParams?.subscriptionId;

    // @ts-expect-error TS2345
    if (!isUUID(id)) {
      return ApiResponse.invalidParameter("subscriptionId");
    }

    // @ts-expect-error TS2345
    return Dwolla.listWebhookEvents(id, ctx);
  }

  public static async handleWebHooks(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    try {
      const webhook = request.requestBody as IDwollaWebhookEvent;

      const signature = request.headers["X-Request-Signature-SHA-256"];
      if (!signature) {
        ctx.logger.verbose("No signature found in request headers");
        return ApiResponse.invalidRequest("No signature found");
      }
      // @ts-expect-error TS18048
      const secrets = await ctx.params.SecretsUtils.get<DwollaSecrets>(
        ctx,
        `${ctx.env}-dwolla-api`,
      );
      const body = JSON.stringify(request.requestBody);
      // @ts-expect-error TS18047
      const hash = createHmac("sha256", secrets.webhookSignSecret).update(body).digest("hex");
      const isSignatureValid = signature === hash;
      if (!isSignatureValid) {
        ctx.logger.verbose("Signature from headers could not be validated against secret");
        return ApiResponse.invalidRequest("Invalid signature");
      }

      let status: ReimbursementStatusType | undefined = undefined;
      let fundingSourceId = "";

      const customerId = getIdFromLink(webhook._links, "customer");

      const customer: ICustomer = await Dwolla.getCustomer(customerId, ctx).then(
        (res) => res.body as ICustomer,
      );

      ctx.logger.info("Dwolla Webhook received", { webhook, customer });

      switch (webhook.topic) {
        // Webhooks for transfer status
        case DwollaEvent.CUSTOMER_TRANSFER_CREATED:
          status = ReimbursementStatus.pendingPayment;
          break;
        case DwollaEvent.CUSTOMER_TRANSFER_COMPLETED:
          status = ReimbursementStatus.paidDirect;
          break;
        case DwollaEvent.CUSTOMER_BANK_TRANSFER_CANCELLED:
        case DwollaEvent.CUSTOMER_TRANSFER_CANCELLED:
          status = ReimbursementStatus.paymentCancelled;
          break;
        case DwollaEvent.CUSTOMER_BANK_TRANSFER_CREATION_FAILED:
        case DwollaEvent.CUSTOMER_BANK_TRANSFER_FAILED:
        case DwollaEvent.CUSTOMER_TRANSFER_FAILED:
          status = ReimbursementStatus.paymentError;
          break;

        // Webhooks for funding sources
        case DwollaEvent.CUSTOMER_FUNDING_SOURCE_ADDED:
        case DwollaEvent.CUSTOMER_FUNDING_SOURCE_UPDATED:
        case DwollaEvent.CUSTOMER_MICRODEPOSITS_ADDED:
        case DwollaEvent.CUSTOMER_MICRODEPOSITS_COMPLETED:
        case DwollaEvent.CUSTOMER_MICRODEPOSITS_FAILED:
          fundingSourceId = getIdFromLink(webhook._links, "resource");
          break;
        case DwollaEvent.CUSTOMER_FUNDING_SOURCE_VERIFIED:
        case DwollaEvent.CUSTOMER_FUNDING_SOURCE_REMOVED:
        case DwollaEvent.CUSTOMER_FUNDING_SOURCE_UNVERIFIED: {
          fundingSourceId = getIdFromLink(webhook._links, "resource");
          const [orgID, userID] = customer.correlationId.split(".");
          const isOrgUpdate = !userID || userID === "undefined";
          let entityType: string;
          let id: string;

          if (isOrgUpdate) {
            // add/remove funding source from org
            entityType = "organization";
            // @ts-expect-error TS2322
            id = orgID;
          } else {
            // add/remove funding source from user
            entityType = "user";
            id = userID;
          }

          // @ts-expect-error TS2345
          const eventStore = EventStoreV1.GetEventStore(entityType, "ID", null, null, ctx);
          const eventType =
            webhook.topic === DwollaEvent.CUSTOMER_FUNDING_SOURCE_VERIFIED
              ? "addFundingSource"
              : "removeFundingSource";
          const data = { ID: id, fundingSource: { id: fundingSourceId } };

          ctx.logger.info("Dwolla Webhook data", { data });

          await Utils.retry(
            async () => {
              // @ts-expect-error TS2345
              const event = eventStore.createEvent(eventType, orgID, data);
              await eventStore.writeEvent(event, ctx);
            },
            (ex) => ex.code === "ConditionalCheckFailedException",
          );
          break;
        }
      }
      let fundingSource: IFundingSourceItem;
      // @ts-expect-error TS2322
      let originalTransfer: IDwollaTransfer = null;
      if (fundingSourceId) {
        fundingSource = await Dwolla.getFundingSource(fundingSourceId, ctx).then((res) => res.body);
        ctx.logger.info(
          `Dwolla fundingSource retrieved (
					${fundingSourceId})`,
          {
            id: fundingSource.id,
            bankAccountType: fundingSource.bankAccountType,
            bankName: fundingSource.bankName,
            name: fundingSource.name,
          },
        );
      } else {
        fundingSource = {} as any;
      }

      if (status) {
        const transactionID = getIdFromLink(webhook._links, "resource");
        const transfer = await Dwolla.getTransfer(transactionID, ctx);
        const eventTimestamp: Date = new Date(webhook.timestamp);
        const [orgID, , transferID] = transfer.correlationId.split(".");
        ctx.user.orgID = orgID;
        const mongo = new MongoDwollaTransfer(ctx);
        const updateSet: Record<string, any> = {
          status,
          transactionID: toMongoUUID(transactionID),
          lastStatusEventDateTime: eventTimestamp,
        };
        const updateFilter: Document = {
          $set: updateSet,
        };

        if (["Paid - Direct", "Pending Payment"].includes(status)) {
          // The event that signifies that the recipient was paid is the event where the customerId is the transfer's destination customerId
          const transferCustomerId = getIdFromLink(webhook._links, "customer");
          const destinationCustomerId = getIdFromLink(transfer._links, "destination");

          if (transferCustomerId !== destinationCustomerId) {
            ctx.logger.verbose(
              `Ignoring paid ${status} since it's not to the destination customer`,
            );
            return ApiResponse.noContent();
          }
          ctx.logger.verbose("handleWebHooks: - transferCustomerId & destinationCustomerId", {
            transferCustomerId,
            destinationCustomerId,
          });

          if (status === "Paid - Direct") {
            updateSet.paymentDateTime = new Date(webhook.timestamp);
          }
        } else if ("Payment Error" === status) {
          const failure = await Dwolla.getTransferFailure(transactionID, ctx);
          updateSet.errorDetails = {
            code: failure.code,
            description: failure.description,
            explanation: failure.explanation,
            errorDateTime: new Date(webhook.timestamp),
          };
        }

        const condition: Document = {
          $or: [
            { lastStatusEventDateTime: null },
            { lastStatusEventDateTime: { $lte: eventTimestamp } },
          ],
        };

        await mongo
          .updateByID(transferID, updateFilter, condition)
          .then((result) => {
            const logDetails = {
              result,
              updateFilter: stringifyMongo(updateFilter),
              condition: stringifyMongo(condition),
            };
            if (result.matchedCount === 1) {
              if (result.modifiedCount === 1) {
                ctx.logger.info(`Status updated for transfer ${transferID}`, logDetails);
              } else {
                ctx.logger.warn(`Status updated ignored for transfer ${transferID}`, logDetails);
              }
            } else {
              ctx.logger.warn(`Transfer ${transferID} not found for status webhook`, logDetails);
            }
          })
          .catch((err) => {
            const error = CIDError.exposeErrorProperties(err);
            ctx.logger.error(String(err), {
              error,
              transferID,
              updateFilter: stringifyMongo(updateFilter),
            });
            return ApiResponse.serverError(error);
          });

        if (transferID) {
          originalTransfer = await mongo.findOneTransferByID(transferID);
        }
      }

      // Publishing SNS event for Email, User, and Org services
      await Dwolla.publishDwollaEvent(
        webhook,
        customer,
        fundingSource,
        originalTransfer,
        ctx,
      ).catch((ex) =>
        ctx.logger.error("Failed to publish event for notifications", {
          error: CIDError.exposeErrorProperties(ex),
        }),
      );

      return ApiResponse.noContent();
    } catch (err) {
      throw ApiResponse.invalidRequest(err as object);
    }
  }

  public static async getClientToken(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const { requestBody } = request;

    return Dwolla.getClientToken(requestBody as IRequestClientToken, ctx);
  }

  public static getBusinessClassifications(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    return Dwolla.getBusinessClassifications(ctx);
  }

  public static async createCustomer(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const { requestBody } = request;
    if (!requestBody) {
      return ApiResponse.requestBodyRequired();
    }
    const customerType = requestBody.type;
    const params: ICreateCustomer = {
      correlationId: `${ctx.user.orgID}.${ctx.user.ID}.${v4()}`,
    } as any;

    const requiredProperties: string[] = ["firstName", "lastName", "email"];
    const optionalProperties: string[] = [];
    switch (customerType) {
      case "business": {
        requiredProperties.push(
          ...[
            "type",
            "dateOfBirth",
            "ssn",
            "address1",
            "city",
            "state",
            "postalCode",
            "businessName",
            "businessType",
            "businessClassification",
          ],
        );
        optionalProperties.push(...["address2", "doingBusinessAs", "website", "phone"]);
        switch (requestBody.businessType) {
          case "soleProprietorship":
            optionalProperties.push("ein");
            break;
          case "corporation":
          case "llc":
          case "partnership":
            requiredProperties.push("ein");
            break;
          default:
            return ApiResponse.invalidRequest(
              `Invalid business type, ${requestBody.businessType}, in the messageBody`,
            );
        }
        break;
      }
      case "personal":
        requiredProperties.push(
          ...["type", "address1", "city", "state", "postalCode", "dateOfBirth", "ssn"],
        );
        optionalProperties.push(...["address2", "phone"]);
        break;
      case "unverified":
        // unverified-customer does not require a type property
        optionalProperties.push(...["businessName"]);
        break;
    }

    const error = API.CopyProperties(
      requiredProperties,
      requestBody as Record<string, any>,
      params,
      true,
    );
    if (error) {
      return ApiResponse.invalidParameter(error);
    }

    return Dwolla.createCustomer(params, ctx);
  }

  public static async getCustomer(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const id = request.pathParams?.customerId;

    // @ts-expect-error TS2345
    if (!isUUID(id)) {
      return ApiResponse.invalidParameter("customerId");
    }

    // @ts-expect-error TS2345
    return Dwolla.getCustomer(id, ctx);
  }

  public static async updateCustomer(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const id = request.pathParams?.customerId;
    const { requestBody } = request;

    // @ts-expect-error TS2345
    if (!isUUID(id)) {
      return ApiResponse.invalidParameter("customerId");
    }
    if (!requestBody) {
      return ApiResponse.requestBodyRequired();
    }

    const params: IUpdateCustomer = {};
    // @ts-expect-error TS2345
    return Dwolla.updateCustomer(id, params, ctx);
  }

  public static async createFundingSource(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const id = request.pathParams?.customerId;

    // @ts-expect-error TS2345
    if (!isUUID(id)) {
      return ApiResponse.invalidParameter("customerId");
    }

    const requiredProperties: string[] = [
      "routingNumber",
      "accountNumber",
      "bankAccountType",
      "name",
    ];
    const params: ICreateFundingSource = {} as any;
    const error = API.CopyProperties(requiredProperties, request.requestBody, params, true);
    if (error) {
      return ApiResponse.invalidParameter(error);
    }

    // @ts-expect-error TS2345
    return Dwolla.createFundingSource(id, params, ctx);
  }

  public static async getFundingSource(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const id = request.pathParams?.fundingSourceId;

    if (!(id && isUUID(id))) {
      return ApiResponse.invalidParameter("id");
    }

    return Dwolla.getFundingSource(id, ctx);
  }

  public static async listFundingSources(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const id = request.pathParams?.customerId;

    if (!(id && isUUID(id))) {
      return ApiResponse.invalidParameter("customerId");
    }

    return Dwolla.listFundingSources(id, ctx);
  }

  public static async updateFundingSource(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const id = request.pathParams?.fundingSourceId;
    const { requestBody } = request;

    if (!(id && isUUID(id))) {
      return ApiResponse.invalidParameter("fundingSourceId");
    }

    if (!requestBody) {
      return ApiResponse.requestBodyRequired();
    }

    const requiredProperties: string[] = ["id", "name"];
    const params = {} as IUpdateFundingSource;
    const error = API.CopyProperties(
      requiredProperties,
      requestBody as Record<string, any>,
      params,
      true,
    );
    if (error) {
      return ApiResponse.invalidParameter(error);
    }

    return Dwolla.updateFundingSource(id, params, ctx);
  }

  public static async deleteFundingSource(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const id = request.pathParams?.fundingSourceId;

    if (!(id && isUUID(id))) {
      return ApiResponse.invalidParameter("fundingSourceId");
    }

    return Dwolla.deleteFundingSource(id, ctx);
  }

  public static async getCustomerBalance(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const id = request.pathParams?.customerId;

    if (!(id && isUUID(id))) {
      return ApiResponse.invalidParameter("customerId");
    }

    const res = await Dwolla.listFundingSources(id, ctx);
    if (res.statusCode === 200) {
      const fundingSurces = res.body as IFundingSourceItem[];
      // @ts-expect-error TS2322
      const balanceFundingSource: IFundingSourceItem = fundingSurces.find(
        (f) => f.type === "balance" && f.removed === false,
      );
      if (balanceFundingSource) {
        const fsResponse = await Dwolla.getFundingSource(balanceFundingSource.id, ctx);
        const fundingSource = fsResponse.body as IFundingSource;
        const amount = fundingSource.balance;
        return ApiResponse.ok(amount);
      } else {
        return ApiResponse.notFound();
      }
    } else {
      return res;
    }
  }

  public static async getReimbursementReportItems(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const orgIDs = request.requestBody?.orgIDs;
    const reportType = request.requestBody?.reportType;

    const from = request.requestBody?.dateTimeRangeFrom
      ? new Date(request.requestBody?.dateTimeRangeFrom)
      : new Date("2023-05-01T00:00:00"); // Earliest Time as AC specified in CV3-23199

    const to = request.requestBody?.dateTimeRangeTo
      ? new Date(request.requestBody?.dateTimeRangeTo)
      : new Date(Date.now());

    try {
      switch (reportType) {
        case "expenses": {
          ctx.logger.verbose("Getting Expenses for report");
          const expenses = await Report.getExpensesForReport(ctx, { orgIDs, from, to });
          return ApiResponse.ok(expenses);
        }
        case "users": {
          ctx.logger.verbose("Getting Users for report");
          const users = await Report.getUsersForReport(orgIDs, ctx);
          return ApiResponse.ok(users);
        }
        default: {
          ctx.logger.error("No reportType specified");
          return ApiResponse.ok("reportType not specified");
        }
      }
    } catch (err) {
      return ApiResponse.serverError(err);
    }
  }

  public static async getTransfers(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const limit = Number(request.queryParams?.limit) || 50;

    const offset = Number(request.queryParams?.offset) || 0;

    const params: Required<FindDwollaTransferParams> = {
      offset,
      limit,
      pipeline: [],
    };

    if (request.queryParams) {
      for (const param of ["startDate", "endDate", "status", "search", "batchID"]) {
        const value = request.queryParams[param];
        if (value) {
          params.pipeline!.push({ [param]: param === "batchID" ? toMongoUUID(value) : value });
        }
      }
    }

    params.pipeline.push({ expiresOn: null });

    const mongo = new MongoDwollaTransfer(ctx);
    const { transfers, transfersCount } = await mongo.findTransfers(params);

    const paginatedResponse: IPaginatedResponse<any> = {
      items: transfers,
      pagination: {
        first: null,
        limit,
        next: null,
        offset: offset.toString(),
        pages: Math.ceil(transfersCount / limit),
        previous: null,
        previousOffset: null,
        totalItems: transfersCount,
      },
    } as any;

    const res = ApiResponse.ok(paginatedResponse);

    if (res.statusCode === 200) {
      const body = res.body!;
      const total = body.pagination.totalItems;
      // @ts-expect-error TS2345
      const url = new URL(request.requestURI);

      url.searchParams.set("limit", limit.toString());

      // set the first page url
      url.searchParams.set("offset", "0");
      body.pagination.first = url.toString();

      // set the next page url
      if (total > offset + limit) {
        url.searchParams.set("offset", (offset + limit).toString());
        body.pagination.next = url.toString();
      }

      // set previous page url
      if (offset > 0) {
        const previousOffset = (offset >= limit ? offset - limit : 0).toString();
        url.searchParams.set("offset", previousOffset);
        body.pagination.previous = url.toString();
        body.pagination.previousOffset = previousOffset;
      }
    }

    return res;
  }

  public static async getTransferByID(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const transferID = request.pathParams?.transferId;
    const mongo = new MongoDwollaTransfer(ctx);
    // @ts-expect-error TS2345
    const transfer = await mongo.findOneTransferByID(transferID);
    return ApiResponse.ok(transfer);
  }

  public static async getTransfersByExpenseID(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const expenseID = request.pathParams?.expenseID;

    const mongo = new MongoDwollaTransfer(ctx);
    // @ts-expect-error TS2345
    const transfer = await mongo.findTransfersByExpenseID(expenseID);
    return ApiResponse.ok(transfer);
  }

  public static async prepareTransferForPayment(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const transferID = request.pathParams?.transferId;
    // @ts-expect-error TS2345
    const transfer = await Dwolla.findLatestEligibleExpenses(transferID, ctx);

    if (!transfer) {
      return ApiResponse.notFound();
    }

    const mongo = new MongoDwollaTransfer(ctx);
    // @ts-expect-error TS2345
    await mongo.updateByID(transferID, {
      $set: {
        expenses: transfer.expenses.map((e) => {
          return {
            ID: mongo.transformer.toUUIDKeyField(e.ID),
            amount: e.amount,
          };
        }),
        totalAmount: transfer.totalAmount,
      },
    });
    return ApiResponse.ok(transfer);
  }

  public static async directToIndirect(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const { orgID } = ctx.user;
    const batchID = Utils.newID();

    return Dwolla.prepareTransfers(ctx, { orgID, batchID, status: "Payment Error" });
  }

  public static async initiateRetryTransferByID(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    // @ts-expect-error TS18048
    const transferID = request.pathParams.transferId;
    // @ts-expect-error TS2345
    const transfer = await Dwolla.findLatestEligibleExpenses(transferID, ctx);
    const { orgID, lastName, firstName, ID } = ctx.user;

    if (!transfer) {
      return ApiResponse.notFound();
    }

    if (
      !["Payment Error", "Payment Cancelled"].includes(transfer.status) ||
      !!transfer.retriedByTransferID
    ) {
      return ApiResponse.invalidRequest("Transfer is not eligible for retry");
    }

    const spenderDetail = await Users.getUserDetails(
      orgID,
      transfer.spender.userID.toString(),
      ctx,
    );
    const destinationFundingSource = spenderDetail?.dwollaIntegration?.fundingSources[0];
    if (!destinationFundingSource) {
      return ApiResponse.invalidRequest("Spender is missing funding source.");
    }
    transfer.destinationFundingSourceId = destinationFundingSource.id;

    const org = await Organizations.getOrganization(orgID, ctx);
    if (!org?.partnerFields?.dwolla?.isDirectReimbursable) {
      return ApiResponse.invalidRequest("Organization is not opted into direct payments.");
    }
    const sourceFundingSource = org?.partnerFields?.dwolla?.fundingSources[0];
    if (!sourceFundingSource) {
      return ApiResponse.invalidRequest("Organization is missing funding source.");
    }
    transfer.sourceFundingSourceId = sourceFundingSource.id;

    if (!org.partnerFields.dwolla.fundingSources) transfer.status = "Payment Requested";
    transfer.createdBy = {
      firstName,
      lastName,
      userID: ID,
    };
    transfer.status = "Payment Requested";
    transfer.expiresOn = addHours(new Date(), 1).toISOString();
    transfer.ID = v4();
    transfer.retryOf = {
      // @ts-expect-error TS2322
      transferID,
      createdDateTime: transfer.createdDateTime,
      retryCount: (transfer.retryOf?.retryCount || 0) + 1,
    };
    delete transfer.errorDetails;

    const dateTime = new Date().toString();
    transfer.createdDateTime = dateTime;
    transfer.updatedDateTime = dateTime;

    if (transfer.lastStatusEventDateTime) {
      delete transfer.lastStatusEventDateTime;
    }

    const mongo = new MongoDwollaTransfer(ctx);
    const obj = await mongo.createTransfer(transfer);
    ctx.logger.verbose("Persisted transfer retry to Mongo:", { obj });

    return ApiResponse.ok(transfer);
  }

  public static async finalizeRetryTransferByID(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const transferID = request.pathParams?.transferId;
    if (!transferID) {
      ctx.logger.error("Cannot run finalizeRetryTransferByID with blank transferID", {
        pathParams: request.pathParams,
      });
      return ApiResponse.noContent();
    }

    const mongo = new MongoDwollaTransfer(ctx);
    const transfer: IDwollaTransfer = await mongo.findOneTransferByID(transferID);

    await mongo.withTransaction(async () => {
      try {
        const updateFilter = {
          $set: {
            createdBy: {
              firstName: ctx.user.firstName,
              lastName: ctx.user.lastName,
              userID: mongo.transformer.toStringKeyField(ctx.user.ID),
            },
            expiresOn: null,
          },
        };

        await mongo.updateByID(transferID, updateFilter);

        const originalTransferID = transfer.retryOf?.transferID;
        const originalTransfer: IDwollaTransfer =
          // @ts-expect-error TS2345
          await mongo.findOneTransferByID(originalTransferID);
        ctx.logger.verbose("originalTransfer:", { originalTransfer });

        // @ts-expect-error TS2345
        await mongo.updateByID(originalTransferID, {
          $set: {
            retriedByTransferID: mongo.transformer.toUUIDKeyField(transferID),
          },
        });
        ctx.logger.info("updated originalTransfer with retryByTransferID:", { transferID });

        //sending one SQS for user, then also one summary email to admin for notifications
        const sqsClient: SQSClient = (ctx as any).params?.DwollaTransferClient;
        await sqsClient.send({
          action: TransferAction.Make,
          transfer,
        });

        await Dwolla.summarizeTransferNotification(
          ctx?.user?.orgID,
          new Set([DwollaEvent.CUSTOMER_TRANSFER_CREATED]),
          ctx,
          originalTransfer?.batchID,
        );
      } catch (err) {
        const error = CIDError.exposeErrorProperties(err);
        ctx.logger.error("Error in finalizeRetryTransferByID", { error });
        throw error;
      }
    });
    return ApiResponse.noContent();
  }

  public static async updateTransferByID(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const transferID = request.pathParams!.transferId!;
    const updates = request.requestBody;

    try {
      const mongo = new MongoDwollaTransfer(ctx);
      const response = await mongo.updateTransferByID(transferID, updates);
      return ApiResponse.ok(response);
    } catch (err) {
      const error = CIDError.exposeErrorProperties(err);
      ctx.logger.error(String(error), { error });
      throw ApiResponse.serverError(err);
    }
  }

  public static async deleteTransferByID(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const transferID = request.pathParams!.transferID!;

    const mongo = new MongoDwollaTransfer(ctx);
    await mongo.deleteTransferByID(transferID);
    return ApiResponse.noContent();
  }

  public static async deleteAllTransfers(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const mongo = new MongoDwollaTransfer(ctx);
    await mongo.deleteAllTransfers();
    return ApiResponse.noContent();
  }

  public static async transferFunds(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const { requestBody } = request;
    const { queryParams } = request;
    const isBalance = Utils.asBool(_.get(queryParams, "balance", "false"));

    return Dwolla.transferFunds(requestBody as IDwollaTransfer, ctx, isBalance);
  }

  public static async prepareTransfers(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const { orgId: orgID } = request.pathParams ?? {};
    if (!orgID) {
      throw ApiResponse.invalidParameter("orgId");
    }

    const { batchID, targetdatetime: targetDateTime } = request.queryParams ?? {};

    let isoDateTime: string | undefined;
    if (targetDateTime) {
      try {
        isoDateTime = Time.parseDateTime(targetDateTime, "UTC")?.toISO();
      } catch {
        ctx.logger.warn("received a malformed targetdatetime", { targetDateTime });
      }
    }

    return Dwolla.prepareTransfers(ctx, {
      orgID,
      batchID: batchID ?? Utils.newID(),
      targetDateTime: isoDateTime ?? Time.now(),
    });
  }

  public static async processTransfers(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    return Dwolla.processTransfers(ctx);
  }

  public static async getMicroDepositStatus(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const id = request.pathParams?.fundingSourceId;

    // @ts-expect-error TS2345
    if (!isUUID(id)) {
      return ApiResponse.invalidParameter("fundingSourceId");
    }

    // @ts-expect-error TS2345
    return Dwolla.getMicroDepositStatus(id, ctx);
  }

  public static async initiateMicroDeposits(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const id = request.pathParams?.fundingSourceId;

    // @ts-expect-error TS2345
    if (!isUUID(id)) {
      return ApiResponse.invalidParameter("fundingSourceId");
    }

    // @ts-expect-error TS2345
    return Dwolla.initiateMicroDeposits(id, ctx);
  }

  public static async verifyMicroDeposits(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const id = request.pathParams?.fundingSourceId;
    if (!id || !isUUID(id)) {
      return ApiResponse.invalidParameter("fundingSourceId");
    }

    const body = request.requestBody as {
      amount1: string;
      amount2: string;
      currencyCode?: string;
    };
    if (!body) {
      return ApiResponse.requestBodyRequired();
    }

    const { amount1, amount2, currencyCode } = body;

    // TODO: We might have to get the user's organization record and grab the currency from there
    const currency = currencyCode || "USD";

    const requestBody: IVerifyMicroDeposits = {
      amount1: {
        value: amount1,
        currency,
      },
      amount2: {
        value: amount2,
        currency,
      },
    };
    return await Dwolla.verifyMicroDeposits(id, requestBody, ctx);
  }

  // eslint-disable-next-line max-params
  private static CopyProperties(
    requiredProperties: string[],
    source: Record<string, any>,
    dest: Record<string, any>,
    required: boolean,
  ): string | null {
    for (const name of requiredProperties) {
      if (source[name]) {
        dest[name] = source[name];
      } else if (required) {
        return name;
      }
    }

    return null;
  }

  public static async summarizeTransferNotification(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const orgID = request.pathParams?.orgID;
    if (!orgID) {
      return ApiResponse.parameterRequired("orgID");
    }
    await Dwolla.summarizeTransferNotification(
      orgID,
      new Set([
        DwollaEvent.CUSTOMER_TRANSFER_CREATED,
        DwollaEvent.CUSTOMER_TRANSFER_COMPLETED,
        DwollaEvent.CUSTOMER_TRANSFER_FAILED,
      ]),
      ctx,
    );
    return ApiResponse.noContent();
  }
}
