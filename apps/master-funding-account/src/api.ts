/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2018 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */

import _ from "lodash";
import moment from "moment";

import { safeMomentCreate } from "@core/api";
import { type ICard, type ICardBalance } from "@core/cards-sdk";
import { Card } from "@core/center-sdk";
import {
  ApiResponse,
  RoleCode,
  Utils,
  type Api,
  type IApiResponse,
  type IContext,
  type IPaginatedResponse,
  type Types,
} from "@core/common";
import { getDBClient } from "@core/dynamodb";
import type {
  IGetMultiCardTransactionsHistory,
  IMFACardTransactionHistory,
  IMFACardTransactionHistoryTransaction,
} from "@core/processor-client";
import { LambdaApi } from "@core/service";

import packageJSON from "../package.json";
import { Service } from "./service";

const masterFundingAccount = "/v3.0";

export type IMFAActivityPaginatedResponse = {
  balance?: number;
  statementBalance?: number;
} & IPaginatedResponse<any>;

const MFA_ACTIVITY_STATUSES = {
  TRANSACTION_FEE: "transactionfee",
  PENDING: "pending",
  POSTED: "posted",
  REVERSAL: "reversal",
} as const;

// fall back to ID if date is identical to ensure stable sort
export function sortChronologically(collection: IMFACardTransactionHistoryTransaction[]) {
  return _.sortBy(collection, ["transactionDate", "ID"]).reverse();
}

const isAuthTransaction = (transaction: IMFACardTransactionHistoryTransaction) => {
  return Card.getMessageType(transaction.messageType) == "01";
};

export function sortAuthSettle(collection: IMFACardTransactionHistoryTransaction[]) {
  return _.sortBy(collection, (item: IMFACardTransactionHistoryTransaction): string => {
    // assemble a key that sorts:
    // - messageType - increasing (0100, 0200, 0400, 0700)
    // - transactionDate - decreasing
    // - ID - decreasing
    // Reverse the result so just invert the messageType
    const messageTypeNumber = isAuthTransaction(item) ? "1" : "0"; // auth's sort higher
    return `${messageTypeNumber}:${item.transactionDate}:${item.ID}`;
  }).reverse();
}

export class API extends LambdaApi {
  constructor(dependencies: Types.IDependencies) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on(
      "GET",
      masterFundingAccount + "/{cardProgramInstanceID}/balance",
      API.getMFABalance.bind(API),
    );
    this.on(
      "GET",
      masterFundingAccount + "/{cardProgramInstanceID}/activity",
      API.getMFAActivity.bind(API),
    );

    //Endpoints for money, Money, MONEY!!!
    this.on("POST", masterFundingAccount + "/deposit/{fromBankAccountID}", API.fundMFA.bind(API));
    this.on("POST", masterFundingAccount + "/autodeposits", API.setupAutoDeposit.bind(API));
    this.on("GET", masterFundingAccount + "/autodeposits", API.getAutoDepositTransfers.bind(API));
    this.on(
      "PUT",
      masterFundingAccount + "/autodeposits/{autoDepositID}",
      API.updateAutoDeposit.bind(API),
    );
    this.on(
      "DELETE",
      masterFundingAccount + "/autodeposits/{autoDepositID}",
      API.cancelAutoDeposit.bind(API),
    );
  }

  static async getMFABalance(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse<ICardBalance>> {
    let orgID = "";

    if (ctx.user.hasRole(RoleCode.CR)) {
      ctx.logger.info("Endpoint invoked by CR...");

      if (!request.queryParams?.orgid) throw ApiResponse.parameterRequired("orgid");
      orgID = request.queryParams?.orgid ?? ctx.user?.orgID;
    } else {
      orgID = ctx.user?.orgID;
    }
    const programInstanceID = decodeURIComponent(request.pathParams?.cardProgramInstanceID ?? "");
    const cardProgramInstance = await Service.getCardProgramInstance(orgID, programInstanceID, ctx);
    if (!cardProgramInstance) {
      throw ApiResponse.invalidRequest("Card program does not exist.");
    }
    try {
      const balance = await Service.getCardBalance(ctx, cardProgramInstance);
      return ApiResponse.ok({ balance });
    } catch (error) {
      // ApiResponse?
      // @ts-expect-error TS18046
      if (error.statusCode) {
        throw error;
      } else {
        ctx.logger.error("failure during getMFABalance", { error });
        throw ApiResponse.serverError();
      }
    }
  }

  static async getMFAActivity(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    let orgID = "";

    if (ctx.user.hasRole(RoleCode.CR)) {
      ctx.logger.info("Endpoint invoked by CR...");

      if (!request.queryParams?.orgid) throw ApiResponse.parameterRequired("orgid");
      orgID = request.queryParams?.orgid ?? ctx.user?.orgID;
    } else {
      orgID = ctx.user?.orgID;
    }

    const programInstanceID = decodeURIComponent(request.pathParams?.cardProgramInstanceID ?? "");
    const from = request.queryParams?.from;
    const to = request.queryParams?.to;
    const limit = Number(request.queryParams?.limit ?? 25);
    const offset = request.queryParams?.offset;

    const status = request.queryParams?.status;
    let statuses: string[] | undefined;
    if (status) {
      statuses = status.toLowerCase().split(",");
    }

    const showPendingFirst = Utils.asBool(request.queryParams?.showpendingfirst);
    const messageTypeFilters: string[] = [];

    let begin: moment.Moment;
    let end: moment.Moment;
    if (from) {
      const fromMoment = safeMomentCreate(from);
      if (fromMoment) {
        begin = fromMoment;
      } else {
        throw ApiResponse.invalidParameter("from");
      }
    } else {
      // shorthand to get to the first day of the current month
      begin = moment.utc(1, "DD");
      ctx.logger.info(`defaulting to query from first of current month ${begin.toISOString()}`);
    }
    if (to) {
      const toMoment = safeMomentCreate(to);
      if (toMoment) {
        end = toMoment;
      } else {
        throw ApiResponse.invalidParameter("to");
      }
    } else {
      end = moment.utc();
      ctx.logger.info(`defaulting to query to today ${end.toISOString()}`);
    }

    // reject ranges that Comdata will reject
    const durationDays = end.diff(begin, "days");
    if (durationDays > 44) {
      throw ApiResponse.invalidRequest(
        `Requested ${durationDays} days. Range must be less than 45 calendar days`,
      );
    }
    const dateFrom = begin.toISOString();
    const dateTo = end.toISOString();
    const programInstance = await Service.getCardProgramInstance(orgID, programInstanceID, ctx);
    if (!programInstance) {
      throw ApiResponse.invalidRequest("Card program does not exist.");
    }
    const options: IGetMultiCardTransactionsHistory = {
      dateFrom,
      dateTo,
      includeFeeTransactions: true,
      includePreAuth: true,
      includeSettled: true,
      includeSupplementaryCards: true, // this should probably always be true
      includeSharingBalanceCards: true, // this should probably always be true
    };

    // override query options based on existence of specific status request
    // also set messageType filters for use below (some of these cannot be filtered ahead of time)
    if (statuses) {
      if (statuses.includes(MFA_ACTIVITY_STATUSES.TRANSACTION_FEE)) {
        options.includeFeeTransactions = true;
        messageTypeFilters.push("07");
      } else {
        options.includeFeeTransactions = false;
      }

      if (statuses.includes(MFA_ACTIVITY_STATUSES.PENDING)) {
        options.includePreAuth = true;
        messageTypeFilters.push("01");
      } else {
        options.includePreAuth = false;
      }

      if (statuses.includes(MFA_ACTIVITY_STATUSES.POSTED)) {
        options.includeSettled = true;
        messageTypeFilters.push("02");
      } else {
        options.includeSettled = false;
      }

      if (statuses.includes(MFA_ACTIVITY_STATUSES.REVERSAL)) {
        messageTypeFilters.push("04");
      }
    }

    ctx.logger.info("using query options", options);

    const balance = await Service.getCardBalance(ctx, programInstance);
    const activity = await (async function () {
      const maxIterations = Number(process.env.MFA_MAX_QUERY_ITERATIONS ?? 2); // default maximum number of windows to consider in a single call

      // keep track
      let iterations = 0;

      // We can be queried in pagination mode and thus only want to query for a limited set.
      // There is also a limit to the response size that i2c can handle (SOAP limit?) so ask for fewer in each request.
      const needPreAuth = options.includePreAuth;
      const needSettled = options.includeSettled;

      const history: IMFACardTransactionHistory = {
        balance: 0,
        statementBalance: 0,
        transactions: [],
      };

      let limitSatisfied = false; // there is always a limit - even if its the default
      let rangeSatisfied = false;
      let exhausted = false;
      let error = null;

      // hard date boundaries
      const activityStart = moment.utc(options.dateFrom);
      const activityEnd = moment.utc(options.dateTo);

      // move the scan window for the next query
      let scanWindowStart = moment.utc(options.dateFrom);
      let scanWindowEnd = moment.utc(options.dateTo);

      const moveScanWindow = () => {
        scanWindowEnd = moment.utc(scanWindowStart.subtract(1, "days")); // end is now one day before previous start
        scanWindowStart = moment.utc([scanWindowEnd.year(), scanWindowEnd.month(), 1]); // first of the month
        if (scanWindowStart.isBefore(activityStart)) {
          scanWindowStart = activityStart;
        }
      };

      const findOffsetIndex = (collection: IMFACardTransactionHistoryTransaction[]): number => {
        return offset ? collection.findIndex((transaction) => transaction.ID === offset) : -1;
      };

      const filterSet = (
        set: IMFACardTransactionHistoryTransaction[],
        filterLimit: number,
      ): IMFACardTransactionHistoryTransaction[] => {
        // If we have from and to query parameters filter the result by date range
        let filteredSet: IMFACardTransactionHistoryTransaction[] = [];
        if (options.dateFrom && options.dateTo) {
          set.forEach(function (transaction) {
            if (
              filteredSet.length <= filterLimit &&
              moment
                .utc(transaction.transactionDate)
                .isBetween(options.dateFrom, options.dateTo, null, "[]")
            ) {
              filteredSet.push(transaction);
            }
          });
        } else if (options.dateFrom) {
          set.forEach(function (transaction) {
            if (
              filteredSet.length <= filterLimit &&
              moment.utc(transaction.transactionDate).isAfter(options.dateFrom, null)
            ) {
              filteredSet.push(transaction);
            }
          });
        } else if (options.dateTo) {
          set.forEach(function (transaction) {
            if (
              filteredSet.length <= filterLimit &&
              moment.utc(transaction.transactionDate).isBefore(options.dateTo, null)
            ) {
              filteredSet.push(transaction);
            }
          });
        } else {
          filteredSet = set.slice(filterLimit);
        }

        ctx.logger.verbose(`filterSet: sorted: ${filteredSet.length}`);

        return filteredSet;
      };

      // have we satisfied the various requirements?
      // complex because we support pagination, time ranges and filtering
      const isComplete = (): boolean => {
        ctx.logger.info(`isComplete: ${history.transactions.length}`);

        const offsetIndex = findOffsetIndex(
          history.transactions as IMFACardTransactionHistoryTransaction[],
        );
        const totalLimit = offsetIndex + limit + 1;
        // exit if we hit first of these
        // 1. limit - max results for this query
        // 2. time-range - max time window to consider
        // considering:
        // 1. offset - if passed this is part of a pagination series
        // 2. filters - if passed we are ignoring certain transaction types
        history.transactions = filterSet(
          history.transactions as IMFACardTransactionHistoryTransaction[],
          offset ? totalLimit : limit,
        );

        ctx.logger.info(`isComplete: filtered ${history.transactions.length}`);

        if (offset) {
          // filter activities so limit is correctly calculated

          if (offsetIndex >= 0) {
            limitSatisfied = history.transactions.length >= totalLimit;
          }
        } else {
          limitSatisfied = history.transactions.length >= limit;
        }

        if (limitSatisfied) {
          ctx.logger.info(
            `satisfied requested limit ${limit} with ${history.transactions.length} transactions`,
            options,
          );
        }

        // clamp to requested time range
        if (scanWindowStart.isSameOrBefore(activityStart)) {
          ctx.logger.info(
            `requested time window query completed ${activityStart.toISOString()} => ${activityEnd.toISOString()}`,
          );
          rangeSatisfied = true;
        }

        if (iterations > maxIterations) {
          ctx.logger.info(`Giving up after ${iterations} iterations.`);
          exhausted = true;
        } else {
          // shift query window
          moveScanWindow();
        }

        return limitSatisfied || rangeSatisfied || exhausted || !!error;
      };

      const get = async () => {
        // get the next batch
        iterations += 1;

        try {
          let taskOptions: IGetMultiCardTransactionsHistory;

          // for debit this only happens once - this asks for all pre-auths (max 31 days)
          // for credit we will get both preAuth and Settled transactions here since Settled Comdata transactions don't need special post-processing.
          if (needPreAuth) {
            const now = moment.utc();
            taskOptions = {
              dateFrom: moment(now).subtract(31, "days").toISOString(), // maximum outstanding auth period
              dateTo: now.toISOString(),
              includeFeeTransactions: false,
              includeSettled: needSettled,
              includePreAuth: needPreAuth,
              includeSharingBalanceCards: true,
              includeSupplementaryCards: true,
            };
          } else {
            taskOptions = options;
          }
          ctx.logger.info(
            `querying ${needPreAuth && "pre-auths "}for program id ${programInstance.ID} from ${
              taskOptions.dateFrom
            } => ${taskOptions.dateTo}`,
          );

          const response = (await Service.asyncGetCardActivityFromI2C(
            programInstance,
            taskOptions,
            ctx,
          )) as IMFACardTransactionHistory;

          // Why did we set this here? It just gets set again below.
          // history.transactions = [
          //   ...(history.transactions as IMFACardTransactionHistoryTransaction[]),
          //   ...(response.transactions as IMFACardTransactionHistoryTransaction[]),
          // ];

          // drop any duplicates
          let set = _.uniqBy(
            response.transactions as IMFACardTransactionHistoryTransaction[],
            "ID",
          );
          if (set.length > 0) {
            ctx.logger.info(`filterSet:uniq: ${set.length}`);

            // pre-filter by message type
            if (messageTypeFilters.length) {
              ctx.logger.verbose("filtering to these statuses", statuses);
              _.remove(set, (transaction: IMFACardTransactionHistoryTransaction) => {
                const messageType: string = Card.getMessageType(transaction.messageType);
                return !messageTypeFilters.includes(messageType);
              });
            }

            set = showPendingFirst
              ? sortAuthSettle(set) // sort auth before pending
              : sortChronologically(set); // sort solely by time

            history.transactions = set;
          } else {
            exhausted = true; // nothing left to do
          }
        } catch (err) {
          ctx.logger.error("promise.all failed", { error: err });
          // @ts-expect-error TS2322
          error = err;
          return;
        }
      };

      do {
        await get();
      } while (!isComplete());

      if (error) {
        ctx.logger.error("exiting activity with error");
        throw error;
      }

      ctx.logger.info(
        `Considering ${history.transactions.length} transactions of ${limit} requested.`,
        options,
      );
      return history;
    })();

    if (_.isEmpty(activity.transactions)) {
      ctx.logger.verbose("no need to augment userIDs for empty collection");
    } else {
      // find unique referenceID's
      const referenceIDs = _.uniq(
        _.map(
          // @ts-expect-error TS2769
          activity.transactions,
          (transaction: IMFACardTransactionHistoryTransaction): string => {
            return transaction.cardReferenceID;
          },
        ),
      );

      // map each card to their user
      const mappedToUser: Record<string, string> = {};
      let batchIndex = 0;
      try {
        await Utils.forEachBatch(referenceIDs, async (batches: string[]) => {
          ctx.logger.info(`lookup userID for ${batchIndex} of ${batches.length} chunks`);
          const entries: ICard[] = [];
          try {
            ctx.logger.info("BatchGet", entries);
          } catch (err) {
            ctx.logger.error("BatchGet failed", err);
            throw err;
          }
          for (const item of batches) {
            const entry: ICard | null = await getDBClient(ctx).get<ICard>("Cards", {
              cardReferenceID: item,
            });

            if (entry) {
              entries.push(entry);
              mappedToUser[entry.cardReferenceID] = entry.cardholderID;
            }
          }
          batchIndex++;
        });
      } finally {
        // insert corresponding userID for each cardReferenceID
        const transactions: IMFACardTransactionHistoryTransaction[] =
          activity.transactions as IMFACardTransactionHistoryTransaction[];
        transactions?.forEach((transaction: IMFACardTransactionHistoryTransaction) => {
          const userID = mappedToUser[transaction.cardReferenceID];
          if (userID && userID !== "mfa") {
            // not a valid userID
            transaction.userID = userID;
          } else if (transaction.transactionType === "46" || transaction.transactionType === "B3") {
            // funds transfers need to show FM as user
            ctx.logger.info("ACH transaction found adding FM as user");
            // updating the transaction to match the UX requirements.
            transaction.userID = ctx.user.ID; //currently adding the calling user as the user ID assuming that the calling user is the FM, need a way to figure out who is the FM in an Org or who initiated the deposit. (CV3-1942)
            transaction.location = "Online";
            // @ts-expect-error TS2790
            delete transaction.merchantCategoryCode;
            // transaction.merchantName = bankAccount.nickname;
          } else {
            ctx.logger.warn("No user found for transaction", transaction);
          }
        });
      }
    }

    ctx.logger.info("assemble apiResponse", activity);
    let transactions: IMFACardTransactionHistoryTransaction[] =
      activity.transactions as IMFACardTransactionHistoryTransaction[];

    // re-sort now that we have real transactionDates
    transactions = showPendingFirst
      ? sortAuthSettle(transactions) // sort auth before pending
      : sortChronologically(transactions); // sort solely by time

    const fullResponse = ApiResponse.pagedCollection(
      request.requestURI!,
      transactions,
      limit,
      ctx,
    ) as { body: IPaginatedResponse<unknown>; statusCode: number };

    // drop page count - we don't know it
    if (fullResponse.body.pagination) {
      // @ts-expect-error TS2322
      fullResponse.body.pagination.pages = null;
    }

    // insert our own special values
    const response: IMFAActivityPaginatedResponse = fullResponse.body;
    response.balance = balance;
    response.statementBalance = balance;

    ctx.logger.verbose("MFA returning mfa card activity", response);

    return ApiResponse.ok(response);
  }

  // Bank account endpoints.
  // TODO: remove these when AppSync/Web end of https://centerid.atlassian.net/browse/CV3-20028 is complete
  static fundMFA(): IApiResponse {
    // debit only - we can't do this anymore
    return ApiResponse.notImplemented();
  }

  static setupAutoDeposit(): IApiResponse {
    // debit only - we can't do this anymore
    return ApiResponse.notImplemented();
  }

  static getAutoDepositTransfers(_request: Api.IRequest, ctx: IContext): IApiResponse {
    ctx.logger.info("Returning autoDeposits...");
    return ApiResponse.ok([]);
  }

  static updateAutoDeposit(): IApiResponse {
    // debit only - we can't do this anymore
    return ApiResponse.notImplemented();
  }

  static cancelAutoDeposit(): IApiResponse {
    // debit only - we can't do this anymore
    return ApiResponse.notImplemented();
  }
}
