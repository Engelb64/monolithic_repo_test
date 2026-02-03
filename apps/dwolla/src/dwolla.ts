/* eslint-disable promise/prefer-await-to-then */
import { subDays } from "date-fns";
import type * as dwolla from "dwolla-v2";
import _ from "lodash";
import { v4 as uuid4 } from "uuid";

import {
  NotificationType,
  Organizations,
  ReimbursementStatus,
  TUserWithReimbursementExpenses,
  type IOrganization,
  type ReimbursementStatusType,
  type TReimbursementExpense,
} from "@core/center-sdk";
import { ApiResponse, CIDError, Utils, type IContext } from "@core/common";
import { MAX_DELAY_SECONDS, MSG_CADENCE_SECONDS, type SQSClient } from "@core/sqs";

import { DwollaEventHandler } from "./dwollaEventHandler";
import { MongoDwollaTransfer, MongoNotification, TransferAction } from "./MongoDwollaTransfer";
import {
  DwollaEvent,
  EmailNotificationType,
  overlapDwollaEvents,
  type DwollaSecrets,
  type ExpenseFinderResponse,
  type ICreateCustomer,
  type ICreateFundingSource,
  type ICreateWebhookSubscription,
  type ICustomer,
  type IDeleteFundingSource,
  type IDwollaPayment,
  type IDwollaTransfer,
  type IDwollaWebhookEvent,
  type IErrorDetails,
  type IEventData,
  type IFundingSourceItem,
  type IRequestClientToken,
  type IUpdateCustomer,
  type IUpdateFundingSource,
  type IUpdateWebhookSubscription,
  type IUserDetails,
  type IVerifyMicroDeposits,
  type TDwollaEvent,
  type Transfer,
  type TransferType,
} from "./types";
import { Users } from "./users";
import { composeTransferMetaData, getIdFromPath, penniesToDollars } from "./utils";

export type ITransferQueryParams = {
  limit: number;
  offset: number;
  endDate?: string;
  search?: string;
  startDate?: string;
  status?: string;
};
export type OrgSubBatchMessage = {
  batchID: string;
  orgID: string;
};
export type DwollaMessageBase = {
  action: TransferAction;
};
export type DwollaTransferMessage = DwollaMessageBase & {
  transfer: IDwollaTransfer;
};
export type DwollaCancelMessage = DwollaMessageBase & {
  params: {
    orgID: string;
  };
};

export class Dwolla {
  private static _dwollaClient: dwolla.Client;
  private static _baseUrl: string;

  public static getDwollaClient: (ctx: IContext) => Promise<dwolla.Client> = async (
    ctx: IContext,
  ) => {
    if (!Dwolla._dwollaClient) {
      // @ts-expect-error TS18048
      const secrets = await ctx.params.SecretsUtils.get<DwollaSecrets>(
        ctx,
        `${ctx.env}-dwolla-api`,
      );
      Dwolla._baseUrl =
        // @ts-expect-error TS18047
        secrets.environment === "sandbox"
          ? "https://api-sandbox.dwolla.com"
          : "https://api.dwolla.com";
      // @ts-expect-error TS18048
      Dwolla._dwollaClient = ctx.params.DwollaClient({
        // @ts-expect-error TS18047
        key: secrets.apiKey,
        // @ts-expect-error TS18047
        secret: secrets.apiSecret,
        // @ts-expect-error TS18047
        environment: secrets.environment,
      });
    }

    return Dwolla._dwollaClient;
  };

  public static extractUnpaidTransfers(
    batchID: string,
    transfers: TUserWithReimbursementExpenses[],
  ): Transfer[] {
    const unpaidTransfers: Transfer[] = [];
    for (const transfer of transfers) {
      const unpaidExpenses: TReimbursementExpense[] = transfer.expenses.filter(
        (expense) =>
          // legacy data without reimbursementStatus
          !expense.reimbursementStatus || // TODO: Delete this some time after 2025-11-01
          // modern data
          expense.reimbursementStatus === ReimbursementStatus.unpaid,
      );
      if (unpaidExpenses.length > 0) {
        unpaidTransfers.push({ ...transfer, batchID, expenses: unpaidExpenses });
      }
    }
    return unpaidTransfers;
  }

  public static async findAndProcessReimbursementEnabledOrgs(ctx: IContext): Promise<ApiResponse> {
    const getOrgs = async () => {
      return await Organizations.getOrganizationsPrivate(ctx, {
        limit: -1,
        skip: 0,
        returnOnlyIDs: false,
        status: "active",
      });
    };

    try {
      const batchID = Utils.newID();

      const orgs = (await Utils.retryWithDelay(getOrgs, true, 3)) as IOrganization[];

      const orgsWithReimbursementEnabled = orgs
        .filter((elem) => elem?.partnerFields?.dwolla?.wasDirectPolicyEverSelected === true)
        .map((elem) => elem.ID);
      const sqsClient = ctx.params?.DwollaOrgSubBatchClient as SQSClient;

      let msgDelay = 0;

      for (const orgWithReimbursementEnabled of orgsWithReimbursementEnabled) {
        try {
          ctx.logger.info(
            `Adding reimbursement enabled org ID to queue: ${orgWithReimbursementEnabled}`,
            { delay: msgDelay },
          );
          const delay = msgDelay;
          const msg: OrgSubBatchMessage = {
            orgID: orgWithReimbursementEnabled,
            batchID,
          };
          await sqsClient.send(msg, undefined, delay);
          // await Utils.wait(delayIndex * 500);
          if (msgDelay >= MAX_DELAY_SECONDS) {
            msgDelay = 5;
          } else {
            msgDelay += MSG_CADENCE_SECONDS;
          }
        } catch (err) {
          ctx.logger.error("Enqueue to dwolla queue failed", {
            error: CIDError.exposeErrorProperties(err),
          });
          return ApiResponse.serverError();
        }
      }
      return ApiResponse.noContent();
    } catch (err) {
      ctx.logger.error("error in findAndProcessReimbursementEnabledOrgs", {
        error: CIDError.exposeErrorProperties(err),
      });
      return ApiResponse.serverError(err);
    }
  }

  public static async getClientToken(
    params: IRequestClientToken,
    ctx: IContext,
  ): Promise<ApiResponse> {
    try {
      const client = await Dwolla.getDwollaClient(ctx);
      const res = await client.post(`${Dwolla._baseUrl}/client-tokens`, params);
      return ApiResponse.ok({ token: res.body.token });
    } catch (ex) {
      return Dwolla.GetErrorResponse(ctx, "getClientToken()", ex);
    }
  }

  public static async getCustomerToken(
    id: string,
    tokenType: string,
    ctx: IContext,
  ): Promise<ApiResponse> {
    try {
      const client = await Dwolla.getDwollaClient(ctx);
      const res = await client.post(`${Dwolla._baseUrl}/customers/${id}/${tokenType}`);
      return ApiResponse.ok({ token: res.body.token });
    } catch (ex) {
      return Dwolla.GetErrorResponse(ctx, `getCustomerToken(${id})`, ex);
    }
  }

  public static getBusinessClassifications(ctx: IContext): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.get(`${Dwolla._baseUrl}/business-classifications`))
      .then((res) => {
        const classifications: any = res.body._embedded["business-classifications"];
        const result = classifications.map((i) => ({
          id: i.id,
          name: i.name,
          industries: i._embedded["industry-classifications"] || [],
        }));
        return Dwolla.GetSuccessResponse({
          status: res.status,
          headers: res.headers,
          body: result,
        });
      })
      .catch((ex) => Dwolla.GetErrorResponse(ctx, "getBusinessClassifications()", ex));
  }

  public static async createWebhookSubscription(
    params: ICreateWebhookSubscription,
    ctx: IContext,
  ): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.post(`${Dwolla._baseUrl}/webhook-subscriptions`, params))
      .then((res) => Dwolla.GetSuccessResponse(res))
      .catch((ex) => Dwolla.GetErrorResponse(ctx, "createWebHookSubscription()", ex));
  }

  public static async deleteWebhookSubscription(id: string, ctx: IContext): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.delete(`${Dwolla._baseUrl}/webhook-subscriptions/${id}`))
      .then((res) => Dwolla.GetSuccessResponse(res))
      .catch((ex) => Dwolla.GetErrorResponse(ctx, `deleteWebHookSubscription(${id})`, ex));
  }

  public static async getWebhookSubscription(id: string, ctx: IContext): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.get(`${Dwolla._baseUrl}/webhook-subscriptions/${id}`))
      .then((res) => Dwolla.GetSuccessResponse(res))
      .catch((ex) => Dwolla.GetErrorResponse(ctx, `getWebHookSubscription(${id})`, ex));
  }

  public static async listWebhookEvents(id: string, ctx: IContext): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.get(`${Dwolla._baseUrl}/webhook-subscriptions/${id}/webhooks`))
      .then((res) => {
        const items: any[] = res.body._embedded.webhooks;
        const events: any[] = items.map((i) => {
          return {
            id: i.id,
            topic: i.topic,
            accountId: i.accountId,
            eventId: i.eventId,
            subscriptionId: i.subscriptionId,
            attempts: i.attempts.map((j) => {
              const body = JSON.parse(j.request.body);
              return {
                id: j.id,
                request: {
                  timestamp: j.request.timestamp,
                  url: j.request.url,
                  body,
                },
              };
            }),
          };
        });
        return Dwolla.GetSuccessResponse({
          status: res.status,
          headers: res.headers,
          body: events,
        });
      })
      .catch((ex) => Dwolla.GetErrorResponse(ctx, `listWebHookEvents(${id})`, ex));
  }

  public static async listWebhookSubscriptions(ctx: IContext): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.get(`${Dwolla._baseUrl}/webhook-subscriptions`))
      .then((res) =>
        Dwolla.GetSuccessResponse({
          status: res.status,
          headers: res.headers,
          body: res.body._embedded["webhook-subscriptions"],
        }),
      )
      .catch((ex) => Dwolla.GetErrorResponse(ctx, "listWebHookSubscriptions()", ex));
  }

  public static async updateWebhookSubscription(
    id: string,
    params: IUpdateWebhookSubscription,
    ctx: IContext,
  ): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.post(`${Dwolla._baseUrl}/webhook-subscriptions/${id}`, params))
      .then((res) => Dwolla.GetSuccessResponse(res))
      .catch((ex) => Dwolla.GetErrorResponse(ctx, `updateWebHookSubscription(${id})`, ex));
  }

  public static async createCustomer(params: ICreateCustomer, ctx: IContext): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.post(`${Dwolla._baseUrl}/customers/`, params))
      .then((res) => Dwolla.GetSuccessResponse(res))
      .catch((ex) => Dwolla.GetErrorResponse(ctx, "createCustomer()", ex));
  }

  public static async getCustomer(id: string, ctx: IContext): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.get(`${Dwolla._baseUrl}/customers/${id}`))
      .then((res) => Dwolla.GetSuccessResponse(res))
      .catch((ex) => Dwolla.GetErrorResponse(ctx, `getCustomer(${id})`, ex));
  }

  public static async updateCustomer(
    id: string,
    params: IUpdateCustomer,
    ctx: IContext,
  ): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.post(`${Dwolla._baseUrl}/customers/${id}`, params))
      .then((res) => Dwolla.GetSuccessResponse(res))
      .catch((ex) => Dwolla.GetErrorResponse(ctx, `updateCustomer(${id})`, ex));
  }

  public static async createFundingSource(
    id: string,
    params: ICreateFundingSource,
    ctx: IContext,
  ): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.post(`${Dwolla._baseUrl}/customers/${id}/funding-sources`, params))
      .then((res) => Dwolla.GetSuccessResponse(res))
      .catch((ex) => Dwolla.GetErrorResponse(ctx, `createFundingSource(${id})`, ex));
  }

  public static async deleteFundingSource(id: string, ctx: IContext): Promise<ApiResponse> {
    const requestBody: IDeleteFundingSource = {
      removed: true,
    };

    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.post(`${Dwolla._baseUrl}/funding-sources/${id}`, requestBody))
      .then((res) => Dwolla.GetSuccessResponse(res))
      .catch((ex) => Dwolla.GetErrorResponse(ctx, `deleteFundingSource(${id})`, ex));
  }

  public static async getFundingSource(id: string, ctx: IContext): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.get(`${Dwolla._baseUrl}/funding-sources/${id}`))
      .then((res) => Dwolla.GetSuccessResponse(res))
      .catch((ex) => Dwolla.GetErrorResponse(ctx, `getFundingSource(${id})`, ex));
  }

  public static async listFundingSources(id: string, ctx: IContext): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.get(`${Dwolla._baseUrl}/customers/${id}/funding-sources`))
      .then((res) => {
        const body = res.body as any;
        const fundingSources: [] = body._embedded["funding-sources"];
        return Dwolla.GetSuccessResponse({
          status: res.status,
          headers: res.headers,
          body: fundingSources,
        });
      })
      .catch((ex) => Dwolla.GetErrorResponse(ctx, `listFundingSources(${id})`, ex));
  }

  public static async updateFundingSource(
    id: string,
    params: IUpdateFundingSource,
    ctx: IContext,
  ): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.post(`${Dwolla._baseUrl}/funding-sources/${id}`, params))
      .then((res) => Dwolla.GetSuccessResponse(res))
      .catch((ex) => Dwolla.GetErrorResponse(ctx, `updateFundingSource(${id})`, ex));
  }

  public static async getMicroDepositStatus(id: string, ctx: IContext): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.get(`${Dwolla._baseUrl}/funding-sources/${id}/micro-deposits`))
      .then((res) => Dwolla.GetSuccessResponse(res))
      .catch((ex) => Dwolla.GetErrorResponse(ctx, `getMicroDepositStatus(${id})`, ex));
  }

  public static async initiateMicroDeposits(id: string, ctx: IContext): Promise<ApiResponse> {
    return Dwolla.getDwollaClient(ctx)
      .then((client) => client.post(`${Dwolla._baseUrl}/funding-sources/${id}/micro-deposits`))
      .then((res) => Dwolla.GetSuccessResponse(res))
      .catch((ex) => Dwolla.GetErrorResponse(ctx, `initiateMicroDeposits(${id})`, ex));
  }

  public static async verifyMicroDeposits(
    id: string,
    params: IVerifyMicroDeposits,
    ctx: IContext,
  ): Promise<ApiResponse> {
    // TODO: We might have to get the user's organization record and grab the currency from there

    return Dwolla.getDwollaClient(ctx)
      .then((client) =>
        client.post(`${Dwolla._baseUrl}/funding-sources/${id}/micro-deposits`, params),
      )
      .then((res) => Dwolla.GetSuccessResponse(res))
      .catch((ex) => Dwolla.GetErrorResponse(ctx, `verifyMicroDeposits(${id})`, ex));
  }

  public static async getTransfer(transferID: string, ctx: IContext): Promise<any> {
    try {
      const client = await Dwolla.getDwollaClient(ctx);
      const res = await client.get(`${Dwolla._baseUrl}/transfers/${transferID}`);
      return res.body;
    } catch (ex) {
      return Dwolla.GetErrorResponse(ctx, "getTransfer()", ex);
    }
  }

  public static async getTransferFailure(transferID: string, ctx: IContext): Promise<any> {
    try {
      const client = await Dwolla.getDwollaClient(ctx);
      const res = await client.get(`${Dwolla._baseUrl}/transfers/${transferID}/failure`);
      return res.body;
    } catch (ex) {
      return Dwolla.GetErrorResponse(ctx, "getTransfer()", ex);
    }
  }

  public static async transferFunds(
    params: IDwollaTransfer,
    ctx: IContext,
    isBalance = false,
  ): Promise<ApiResponse<any>> {
    try {
      const client = await Dwolla.getDwollaClient(ctx);
      const req = {
        _links: {
          source: {
            href: `${Dwolla._baseUrl}/funding-sources/${params.sourceFundingSourceId}`,
          },
          destination: {
            href: `${Dwolla._baseUrl}/funding-sources/${params.destinationFundingSourceId}`,
          },
        },
        amount: {
          currency: params.currencyCode || "USD",
          value: penniesToDollars(params.totalAmount as number),
        },
        clearing: {
          source: "standard",
        },
        correlationId: `${params.orgID}.${params.spender.userID}.${params.ID}`,
        metadata: isBalance ? undefined : composeTransferMetaData(params.expenses, ctx),
      };
      if ("isStandardClearing" in params && !params.isStandardClearing) {
        // @ts-expect-error TS2790
        delete req.clearing;
      }
      ctx.logger.info("Request: ", { req });
      const response = await client.post(`${Dwolla._baseUrl}/transfers`, req, {
        "Idempotency-Key": params.ID as string,
      });

      return Dwolla.GetSuccessResponse(response);
    } catch (ex) {
      return Dwolla.GetErrorResponse(ctx, "transferFunds()", ex);
    }
  }

  public static async processTransfers(ctx: IContext): Promise<ApiResponse> {
    const client = await Dwolla.getDwollaClient(ctx);
    let response = null;
    const maxCalls = 5;
    let totalTransfers = 0;
    try {
      for (let i = 0; i < maxCalls; i++) {
        await Utils.wait(2000);
        // @ts-expect-error TS2322
        response = await client.post(`${Dwolla._baseUrl}/sandbox-simulations`);
        ctx.logger.verbose(
          // @ts-expect-error TS18047
          `Successfully processed ${response.body.total} transfers for simulation`,
          { response },
        );
        // @ts-expect-error TS18047
        const { total } = response.body;
        totalTransfers += total;
        if (total === 0) {
          break;
        }
      }
    } catch (err) {
      Dwolla.GetErrorResponse(ctx, "sandbox-simulations", err);
    }

    ctx.logger.verbose(`process endpoint total transfers is ${totalTransfers}`);
    // @ts-expect-error TS2698
    return Dwolla.GetSuccessResponse({ ...response, total: totalTransfers });
  }

  public static async setDirectReimbursement(
    orgID: string,
    isDirectReimbursable: boolean,
    ctx: IContext,
  ) {
    try {
      const lambdaRequest = Utils.getLambdaServiceRequest(
        "organizations",
        3,
        0,
        "PATCH",
        "/v3.0/{organizationID}/dwolla",
        ctx,
      );

      lambdaRequest.pathParams = { organizationID: orgID };
      lambdaRequest.body = { isDirectReimbursable };

      await lambdaRequest.send();
    } catch (err) {
      const error = CIDError.exposeErrorProperties(err);
      ctx.logger.error("Failed to update direct reimbursement status.", { error });
      throw error;
    }
  }

  public static async prepareTransfers(
    ctx: IContext,
    {
      orgID,
      batchID,
      targetDateTime,
      status,
    }: {
      batchID: string;
      orgID: string;
      status?: ReimbursementStatusType;
      targetDateTime?: string;
    },
  ): Promise<ApiResponse> {
    // Lazy user lookup, including cache
    const userDetails: Record<string, IUserDetails> = {};
    const getUserDetails = async (userID: string) => {
      userDetails[userID] ??= await Users.getUserDetails(orgID, userID, ctx);
      return userDetails[userID]!;
    };

    // connect to expenseFinder, gather info
    try {
      // If status is not provided, only Unpaid will be returned.
      // Search all statuses so we can notify the FM of events they're interested in.
      const searchStatuses: ReimbursementStatusType[] = [
        ReimbursementStatus.unpaid,
        ReimbursementStatus.paymentRequested,
        ReimbursementStatus.pendingPayment,
        ReimbursementStatus.paymentCancelled,
        ReimbursementStatus.paidDirect,
        ReimbursementStatus.paidIndirect,
        ReimbursementStatus.paymentError,
      ];

      const request = Utils.getLambdaServiceRequest(
        "expenses",
        3,
        0,
        "GET",
        "/v3.0/reimbursement/{orgID}",
        ctx,
      );
      request.pathParams = { orgID };
      request.queryParams = {
        status: searchStatuses.join(","),
      };

      if (targetDateTime) {
        request.queryParams.targetdatetime = targetDateTime;
      }

      const expenseFinder: ExpenseFinderResponse = await request.send();

      // debugging
      ctx.logger.verbose("Got past the expense query for org:", {
        orgID,
        numExpenses: expenseFinder?.data?.length ?? 0,
      });

      // Return 404 if we got an unexpectedly null response (not simply an empty array)
      const transfers = expenseFinder?.data;
      if (!transfers) {
        return ApiResponse.notFound();
      }

      let totalUnpaidTransfers = 0;
      if (transfers.length) {
        const summarizeDwollaEvents = new Set<TDwollaEvent>([
          DwollaEvent.CUSTOMER_TRANSFER_COMPLETED,
          DwollaEvent.CUSTOMER_TRANSFER_FAILED,
        ]);

        // TODO: switch this to verbose after FIR-266 is closed
        ctx.logger.info("Transfers to be processed:", { transfers });

        // Extract the unpaid transfers so we can send them to Dwolla for reimbursement.
        const unpaidTransfers = Dwolla.extractUnpaidTransfers(batchID, transfers);

        if (unpaidTransfers.length > 0) {
          summarizeDwollaEvents.add(DwollaEvent.CUSTOMER_TRANSFER_CREATED);
          const org = await Organizations.getOrganization(orgID, ctx);
          const maxExpenseAmount = org?.partnerFields?.dwolla?.maxExpenseAmount || 1000000;

          // iterate through each user as a set of transfers
          for (const transfer of unpaidTransfers) {
            const type: TransferType = "fullyPaid";

            const user = await getUserDetails(transfer.userID);

            for (const [expenses, total] of Dwolla.getTransferExpenses(
              transfer.expenses,
              maxExpenseAmount,
            )) {
              const result = await Dwolla.persistTransfer(
                ctx,
                type,
                orgID,
                total,
                transfer,
                expenses,
                org,
                user,
                status,
              );
              if (result) {
                totalUnpaidTransfers++;
              }
            }
          }
        } else {
          ctx.logger.info("ExpenseFinder found no eligible expenses for reimbursement for org", {
            orgID,
          });
        }

        //send notification to FM to summarize the payment notifications
        ctx.logger.info("Sending notification to FM to summarize the payment notifications", {
          batchID,
        });
        await Dwolla.summarizeTransferNotification(orgID, summarizeDwollaEvents, ctx, batchID);
      }

      const prepareTransfersSummary = { batchID, orgID, totalTransfers: totalUnpaidTransfers };
      if (totalUnpaidTransfers > 0) {
        ctx.logger.info("Summary of transfers prepared", { prepareTransfersSummary });
      }

      return ApiResponse.ok(prepareTransfersSummary);
    } catch (err) {
      ctx.logger.error("ExpenseFinder error:", {
        orgID,
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  // eslint-disable-next-line max-params
  public static async persistTransfer(
    ctx: IContext,
    type: TransferType,
    orgID: string,
    total: number,
    transferItem: Transfer,
    expenses: IDwollaPayment[],
    org: IOrganization,
    user: IUserDetails,
    requestedStatus: ReimbursementStatusType = ReimbursementStatus.paymentRequested,
  ): Promise<any> {
    // Sanity check. Unwanted data should already have been stripped out but we REALLY
    // don't want to reimburse someone more than once.
    const paidExpenses: TReimbursementExpense[] = transferItem.expenses.filter(
      (expense) => expense.reimbursementStatus !== ReimbursementStatus.unpaid,
    );
    if (paidExpenses.length > 0) {
      ctx.logger.error(
        `persistTransfer called with ${paidExpenses.length} already-paid expenses!`,
        { transferItem },
      );
      throw new Error(`persistTransfer called with ${paidExpenses.length} already-paid expenses!`);
    }

    const dwollaPayee = user.dwollaIntegration;
    const dwollaPayer = org?.partnerFields?.dwolla;

    let errorDetails: IErrorDetails | null = null;

    const dateTime = new Date().toString();

    let status = requestedStatus;

    // Existing generic error?
    if (status === ReimbursementStatus.paymentError) {
      errorDetails = {
        code: "Policy Error",
        description: "An error occurred processing this payment",
        errorDateTime: dateTime,
      };
    }

    // More specific error, possibly overriding a more existing generic message
    if (!dwollaPayer?.isDirectReimbursable) {
      errorDetails = {
        code: "Invalid",
        description:
          "The reimbursements policy changed to Indirect before this expense was processed for ACH.",
        errorDateTime: dateTime,
      };
      status = ReimbursementStatus.paymentError;
    } else if (!(dwollaPayer?.fundingSources?.length > 0)) {
      errorDetails = {
        code: "Invalid",
        description: "This organization does not have a verified bank account connected to Center.",
        errorDateTime: dateTime,
      };
      status = ReimbursementStatus.paymentError;
    } else if (
      !(
        dwollaPayee &&
        dwollaPayee.externalID &&
        !!dwollaPayee.fundingSources &&
        dwollaPayee.fundingSources.length > 0
      )
    ) {
      errorDetails = {
        code: "Invalid",
        description: "This user does not have a verified bank account connected to Center.",
        errorDateTime: dateTime,
      };
      status = ReimbursementStatus.paymentError;
    }

    const transfer: IDwollaTransfer = {
      ID: uuid4(),
      type,
      orgID,
      status,
      currencyCode: "USD",
      totalAmount: total,
      spender: {
        firstName: user.firstName,
        lastName: user.lastName,
        prefix: "",
        userID: transferItem.userID,
        avatar: {
          color: user.avatarBackgroundColor || "",
          uri: user.avatarURI || "",
        },
      },
      createdBy: {
        firstName: ctx.user.firstName,
        lastName: ctx.user.lastName,
        userID: ctx.user.ID,
      },
      createdDateTime: dateTime,
      updatedDateTime: dateTime,
      expenses,
      sourceFundingSourceId: dwollaPayer?.fundingSources.at(-1)?.id || null,
      destinationFundingSourceId: dwollaPayee?.fundingSources.at(-1)?.id || null,
      batchID: transferItem.batchID,
      isStandardClearing: !dwollaPayer?.isNextDayPaymentAllowed,
    };

    if (errorDetails) {
      transfer.errorDetails = errorDetails;
    }

    if (status !== ReimbursementStatus.paymentRequested) {
      transfer.lastStatusEventDateTime = dateTime;
    }

    try {
      ctx.user.orgID = orgID;
      const mongo = new MongoDwollaTransfer(ctx);

      if (status === ReimbursementStatus.paymentRequested) {
        const result = await mongo.queryForDuplicatePayments(expenses, ctx);
        if (result.length > 0) {
          ctx.logger.error("Payment Error - Duplicate Payout Detected", {
            transfer: result,
            expenses,
          });
          return null;
        }
      }

      const createdTransfer = await mongo.createTransfer(transfer);
      ctx.logger.verbose("Persisted transfer to Mongo, sending SQS message with object:", {
        transfer,
      });
      const sqsClient = ctx.params?.DwollaTransferClient as SQSClient;
      if (createdTransfer.status === ReimbursementStatus.paymentRequested) {
        const msg: DwollaTransferMessage = {
          action: TransferAction.Make,
          transfer: createdTransfer,
        };
        await sqsClient.send(msg);
      }
      // expense reimbursement status will be injected on GET based on state of transfer, no need to update here
      return createdTransfer;
    } catch (err) {
      return Dwolla.GetErrorResponse(
        ctx,
        "Mongo.createTransfer()",
        err,
        ctx.params?.IsUnitTest ? { transfer } : undefined,
      );
    }
  }

  public static *getTransferExpenses(
    transferExpenses: IDwollaPayment[],
    maxAmount: number,
  ): IterableIterator<[IDwollaPayment[], number]> {
    const expenses = _.cloneDeep(transferExpenses);

    // Handle all items with amounts that exceed the maxAmount
    const invalidExpenses: IDwollaPayment[] = _.remove(expenses, (e) => e.amount > maxAmount);
    for (const e of invalidExpenses) {
      yield [[e], e.amount];
    }

    // Pack all the remaining items in to sets totaling maxAmount or less
    while (expenses.length > 0) {
      let amount = 0;
      const batch = _.remove(expenses, (e) => {
        const newAmount = amount + e.amount;
        if (newAmount <= maxAmount) {
          amount = newAmount;
          return true;
        }
        return false;
      });
      yield [batch, amount];
    }
  }

  private static GetSuccessResponse(response: dwolla.Response): ApiResponse {
    const { status, headers } = response;
    let { body } = response;

    const apiHeaders: Record<string, string> = {};
    if (headers) {
      headers.forEach((value, key) => {
        if (["content-type", "x-request-id", "date"].includes(key)) apiHeaders[key] = value;
      });
    }

    if (status === 201 && !body) {
      body = getIdFromPath(response.headers.get("location")!);
    } else if (body && typeof body === "object") {
      body = Dwolla.FixHyphens(structuredClone(body));
    }

    return new ApiResponse(status, body, false, apiHeaders);
  }

  private static GetErrorResponse(
    ctx: IContext,
    methodName: string,
    err: any,
    details?: any,
  ): ApiResponse {
    const error = Array.isArray(err)
      ? err.length === 1
        ? CIDError.exposeErrorProperties(err[0])
        : err.map((e) => CIDError.exposeErrorProperties(e))
      : CIDError.exposeErrorProperties(err);
    if (typeof err["status"] === "number") {
      ctx.logger.warn(`Failed calling "${methodName}"`, { error });
      return Dwolla.GetSuccessResponse(err);
    }

    ctx.logger.error(methodName, { error, details });
    return ApiResponse.serverError(error);
  }

  private static FixHyphens(body: Record<string, any>): Record<string, any> {
    for (const name in body) {
      const value = body[name];
      if (name.includes("-")) {
        const parts = name.split("-");
        let [newName] = parts;
        for (let i = 1; i < parts.length; i++) {
          if (parts?.[i]) {
            newName += (parts[i]?.slice(0, 1).toUpperCase() ?? "") + (parts[i]?.slice(1) ?? "");
          }
        }
        if (newName) {
          body[newName] = value;
          delete body[name];
        }
      }

      if (typeof value === "object") {
        if (Array.isArray(value)) {
          value.forEach((v) => this.FixHyphens(v));
        } else {
          Dwolla.FixHyphens(value);
        }
      }
    }
    return body;
  }

  private static async getOrgNotificationRecipients(
    orgID: string,
    ctx: IContext,
  ): Promise<IUserDetails[]> {
    ctx.user.orgID = orgID;
    const orgNotifications = await MongoNotification.getOrgNotificationByOrgID(ctx);
    const recipients = orgNotifications.find(
      ({ type, isEnabled }) => isEnabled && type === EmailNotificationType.REIMBURSEMENTS,
    )?.recipients;
    if (!recipients) {
      return [];
    }

    const userDetailsPromises = recipients.map((userId) =>
      Users.getUserDetails(orgID, userId, ctx),
    );
    return await Promise.all(userDetailsPromises);
  }

  // eslint-disable-next-line max-params
  static async publishDwollaEvent(
    webhook: IDwollaWebhookEvent,
    customer: ICustomer,
    fundingSource: IFundingSourceItem,
    transfer: IDwollaTransfer,
    ctx: IContext,
  ) {
    ctx.logger.info(`publishDwollaEvent reached: ${webhook.topic}`, {
      webhook,
      customer,
      fundingSource,
      transfer,
    });
    try {
      if (!customer.correlationId) {
        ctx.logger.info("Skip event: no correlationId on customer record");
        return;
      }
      const [orgID, defaultUserID] = customer.correlationId.split(".");
      if (!orgID) return;

      // Cache org notifcation recipients in case we have to call it twice
      let orgNotificationRecipients: IUserDetails[] | undefined = undefined;
      const getOrgNotificationRecipients = async () => {
        orgNotificationRecipients ??= await this.getOrgNotificationRecipients(orgID, ctx);
        return orgNotificationRecipients;
      };

      // If there is a userID, then this notification is about a spender (even if that
      // spender happens to be an FM). Otherwise, it relates to the org's customer and should
      // be sent to an FM.
      let notificationType = defaultUserID ? NotificationType.SP : NotificationType.FM;

      let users: IUserDetails[] = [];
      let userID = defaultUserID;
      if (transfer) {
        ({ userID } = transfer.spender);
        notificationType = NotificationType.SP;
      }

      if (!transfer && customer.type === "business") {
        users = [...(await getOrgNotificationRecipients())];
      }

      if (userID && !users.length) {
        const user = await Users.getUserDetails(orgID, userID, ctx);
        users.push(user);
      }

      // Should we also notify the FM about this event?
      const fmUsers = overlapDwollaEvents.has(webhook.topic)
        ? await getOrgNotificationRecipients()
        : [];

      if (!users.length) {
        ctx.logger.info(
          fmUsers.length
            ? `Skip event: no users found for notification (${fmUsers.length} fmUsers will also not be notified)`
            : "Skip event: no users found for notification",
        );
        return;
      }

      const organization = await Organizations.getOrganization(orgID, ctx);
      const dwollaHandler = new DwollaEventHandler({
        users,
        organization,
        timestamp: webhook.timestamp,
        fundingSource,
        transfer,
        notificationType,
        fmUsers,
      });
      await dwollaHandler.publish(webhook.topic, ctx);
    } catch (err) {
      const error = CIDError.exposeErrorProperties(err);
      ctx.logger.error("Error in querying email notification", { error });
      throw error;
    }
  }

  // returns the datetime to look back to when looking back for transfers over the last day
  private static getNotificationQueryRange() {
    const hourOfTheDay = Number(process.env.DWOLLA_TRANSFER_POLLING_TIME || "11");
    const today = new Date();

    today.setUTCHours(hourOfTheDay);
    today.setUTCMinutes(0);
    today.setUTCSeconds(0);
    today.setUTCMilliseconds(0);

    return { from: subDays(today, 1), to: today };
  }

  /**
   * summarizeTransferNotification looks back over 24 hours, adds up the amounts of the transfers
   * it finds and then sends out emails to spenders and FMs detailing transfers that were created,
   * succeeded or failed.
   *
   * If a batchID is provided, it will also include events from that batch. This is helpful when
   * preparing transfers, since non-retry expenses which are pending will have already been send
   * out.
   *
   * Note: See note in mongo.sumTransfersRange about behavior of batchID.
   *
   * @param orgID the organization ID to query
   * @param dwollaEvents an array of the DwollaEvents to include
   * @param ctx the IContext for the request
   * @param batchID an optional batch ID which, if provided, will include the given batch of transfers
   */
  // eslint-disable-next-line max-params
  static async summarizeTransferNotification(
    orgID: string,
    dwollaEvents: Set<TDwollaEvent>,
    ctx: IContext,
    batchID?: string,
  ) {
    try {
      const organization = await Organizations.getOrganization(orgID, ctx);
      if (!organization) {
        ctx.logger.error("summarizeTransferNotification called with unrecognized orgID", {
          orgID,
          batchID,
        });
        return undefined;
      }

      // FIXME: unit test needs to mock this to return data
      const users = await this.getOrgNotificationRecipients(orgID, ctx);
      if (!users?.length) {
        ctx.logger.warn(
          "summarizeTransferNotification called but org has no notification recipients",
          { batchID },
        );
        return undefined;
      }

      const dwollaPayer = organization.partnerFields?.dwolla;
      const fundingSourceId = dwollaPayer?.fundingSources.at(-1)?.id;
      const fundingSourceResponse = fundingSourceId
        ? await Dwolla.getFundingSource(fundingSourceId, ctx)
        : undefined;
      if (ApiResponse.isUnexpectedError(fundingSourceResponse)) {
        throw fundingSourceResponse;
      }
      const fundingSource =
        fundingSourceResponse && fundingSourceId
          ? (fundingSourceResponse.body as IFundingSourceItem)
          : undefined;

      const mongo = new MongoDwollaTransfer(ctx);
      const { from, to } = Dwolla.getNotificationQueryRange();
      const transfers = await mongo.sumTransfersRange(orgID, { batchID, from, to });
      // TODO: switch this to verbose after FIR-266 is closed
      ctx.logger.info("transfers to summarize", { batchID, from, to, dwollaEvents, transfers });

      // Lazy-load the FM users
      let fmUsers: IUserDetails[] | undefined = undefined;
      const getFMUsers = async (dwollaEvent: string) => {
        if (overlapDwollaEvents.has(dwollaEvent)) {
          fmUsers ??= await this.getOrgNotificationRecipients(orgID, ctx);
          return fmUsers;
        }
        return undefined;
      };

      const dwollaHandlerData: IEventData = {
        users,
        organization,
        fundingSource,
        timestamp: new Date().toISOString(),
        notificationType: NotificationType.FM,
      };

      if (dwollaEvents.has(DwollaEvent.CUSTOMER_TRANSFER_CREATED)) {
        const pendingTotalBatchedTransferAmount = transfers
          .filter(
            (transfer) =>
              transfer.status === ReimbursementStatus.paymentRequested ||
              transfer.status === ReimbursementStatus.pendingPayment,
          )
          .reduce((acc, curr) => acc + curr.totalAmount, 0);

        // TODO: switch this to verbose after FIR-266 is closed
        ctx.logger.info("pendingTotalBatchedTransferAmount:", {
          pendingTotalBatchedTransferAmount,
        });

        if (pendingTotalBatchedTransferAmount) {
          const dwollaHandler = new DwollaEventHandler({
            ...dwollaHandlerData,
            fmUsers: await getFMUsers(DwollaEvent.CUSTOMER_TRANSFER_CREATED),
            transfer: {
              totalAmount: pendingTotalBatchedTransferAmount,
              currencyCode: "USD",
            },
          });
          await dwollaHandler.publish(DwollaEvent.CUSTOMER_TRANSFER_CREATED, ctx);
        }
      }

      if (dwollaEvents.has(DwollaEvent.CUSTOMER_TRANSFER_COMPLETED)) {
        const successfulTotalBatchedTransferAmount =
          transfers.find((transfer) => transfer.status === ReimbursementStatus.paidDirect)
            ?.totalAmount || 0;

        // TODO: switch this to verbose after FIR-266 is closed
        ctx.logger.info("successfulTotalBatchedTransferAmount:", {
          successfulTotalBatchedTransferAmount,
        });

        if (successfulTotalBatchedTransferAmount) {
          const dwollaHandler = new DwollaEventHandler({
            ...dwollaHandlerData,
            fmUsers: await getFMUsers(DwollaEvent.CUSTOMER_TRANSFER_COMPLETED),
            transfer: {
              totalAmount: successfulTotalBatchedTransferAmount,
              currencyCode: "USD",
            },
          });
          ctx.logger.verbose("dwollaHandlerData:", { dwollaHandlerData });
          await dwollaHandler.publish(DwollaEvent.CUSTOMER_TRANSFER_COMPLETED, ctx);
        }
      }

      if (dwollaEvents.has(DwollaEvent.CUSTOMER_TRANSFER_FAILED)) {
        const unsuccessfulTotalBatchedTransferAmount =
          transfers.find(
            (transfer) =>
              transfer.status === ReimbursementStatus.paymentError ||
              transfer.status === ReimbursementStatus.paymentCancelled,
          )?.totalAmount || 0;

        // TODO: switch this to verbose after FIR-266 is closed
        ctx.logger.info("unsuccessfulTotalBatchedTransferAmount:", {
          unsuccessfulTotalBatchedTransferAmount,
        });

        if (unsuccessfulTotalBatchedTransferAmount) {
          const dwollaHandler = new DwollaEventHandler({
            ...dwollaHandlerData,
            fmUsers: await getFMUsers(DwollaEvent.CUSTOMER_TRANSFER_FAILED),
            transfer: {
              totalAmount: unsuccessfulTotalBatchedTransferAmount,
              currencyCode: "USD",
            },
          });
          await dwollaHandler.publish(DwollaEvent.CUSTOMER_TRANSFER_FAILED, ctx);
        }
      }
    } catch (err) {
      const error = CIDError.exposeErrorProperties(err);
      ctx.logger.error("Error in querying email notification", { error });
      throw error;
    }
  }

  public static async findLatestEligibleExpenses(
    transferID: string,
    ctx: IContext,
  ): Promise<IDwollaTransfer> {
    const mongo = new MongoDwollaTransfer(ctx);
    const transfer: IDwollaTransfer = await mongo.findOneTransferByID(transferID);

    if (!transfer) {
      // @ts-expect-error TS2322
      return null;
    }

    const { orgID } = ctx.user;
    const { userID } = transfer.spender;

    try {
      const expenseFinderRequest = Utils.getLambdaServiceRequest(
        "expenses",
        3,
        0,
        "GET",
        "/v3.0/reimbursement/{orgID}",
        ctx,
      );
      expenseFinderRequest.pathParams = { orgID };
      expenseFinderRequest.queryParams =
        transfer.status === ReimbursementStatus.paymentCancelled
          ? { userID, status: ReimbursementStatus.paymentCancelled }
          : { userID, status: ReimbursementStatus.paymentError };
      const expenseFinder = await expenseFinderRequest.send();
      const transfers: Transfer[] = expenseFinder.data;
      ctx.logger.info(
        `User's ${
          transfer.status === ReimbursementStatus.paymentCancelled
            ? ReimbursementStatus.paymentCancelled
            : ReimbursementStatus.paymentError
        } transfers:`,
        { transfers },
      );
      if (transfers.length > 0) {
        const expenses = _.intersectionWith(
          // @ts-expect-error TS2532
          transfers[0].expenses,
          transfer.expenses,
          (a: any, b: any) => a.ID === b.ID,
        );
        ctx.logger.verbose("User's eligible expenses", { expenses });
        transfer.expenses = expenses;
        transfer.totalAmount = expenses.reduce((accum, elem) => accum + elem.amount, 0);
      } else {
        transfer.expenses = [];
        transfer.totalAmount = 0;
      }
      return transfer;
    } catch (err) {
      const error = CIDError.exposeErrorProperties(err);
      ctx.logger.error("Error in querying Expense finder.", { error });
      throw error;
    }
  }
}
