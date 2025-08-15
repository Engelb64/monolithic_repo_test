import * as _ from "lodash";
import type { ErrorObject } from "serialize-error";

import {
  Expenses as ExpenseService,
  type IBooking,
  type IBookingPatch,
  type IEnrichedLevel2Data,
  type IExpense,
  type IExpenseSummary,
  type ILevel2Data,
} from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import type { PnrOverride } from "@core/fake-data";
import type { TripDetailsResponse } from "@core/tmcs";

export type ICreateSyntheticExpense = {
  amount: number;
  // Should be in pennies
  cardReferenceID: string;
  //
  deviceType: string;
  mcc: string;
  transactionType: "Authorized" | "Posted" | "Credit";
  // specify an idMatchNumber/transferID; 10 characters starting with UTL or SYN, e.g. UTL1234567
  idMatchNumber?: string;
  idMatchNumberPrefix?: string;
  // aka acceptorId
  merchantCode?: string;
  /** must provide name or nameAndLocation (or both) */
  merchantName?: string;
  merchantNameAndLocation?: string; // '2', '02', '5', 05', '80','90' Card Present / '1', '01', '10', '81' Card not Present:*
};

export type ICreateSyntheticExpenseResponse = {
  expense: IExpense | ErrorObject;
  notification: Record<string, any>;
  //string formatted as "cardToken|idMatchNumber|approvalCode|transactionType|reversalFlag|transactionDate|transactionTime|amount"
  transactionID: string;
};

// POST to https://stage2-api.centercard.com/utils/v3.0/expenses/settle/{expenseID}?orgid={orgID}
export type ISettleSyntheticExpense = {
  amount: number; // Should be in pennies
  /** must provide name or nameAndLocation (or both) */
  merchantName?: string;
  merchantNameAndLocation?: string;
};

export type IAllowedCardDetails = {
  orgID: string;
  userEmail: string;
  userID: string;
};

export type IFindBookingParams = {
  expenseid?: string;
  tmcbookingid?: string;
};

export type IGenerateBookingData = {
  bookingType: string;
  cardReferenceID: string;
  isOOP: boolean;
  scenario: string;
  userID: string;
};

export type IGenerateBookingDataResponse = {
  expenseID: string;
  level2Data: ILevel2Data;
  spotnanaData: { tripDetails: TripDetailsResponse };
  synthExpense: ISynthExpense;
};

export type ISynthExpense = {
  mcc?: string;
  merchantID?: string;
  merchantName?: string;
} & Partial<Expense>;

// TODO: Move this into service-exports or maybe cid-test-utils? Would be nice, but there are circular dependencies with PnrOverride
export default class Expense {
  static expenseIDs = new Set<string | null | undefined>(); // list of expenses created, so we can delete them after the tests
  static bookingIDs = new Set<string | null | undefined>(); // list of bookings created, so we can delete them after the tests

  static captureExpense(expense: IExpense | null): IExpense | null {
    if (expense?.ID) {
      this.expenseIDs.add(expense.ID);
    }
    return expense;
  }

  static captureBooking(booking: IBooking | null): IBooking | null {
    if (booking?.ID) {
      this.bookingIDs.add(booking.ID);
    }
    return booking;
  }

  static async getAllowedSyntheticCards(
    ctx: IContext,
  ): Promise<Record<string, IAllowedCardDetails>> {
    const request = Utils.getLambdaServiceRequest(
      "utils",
      3,
      0,
      "GET",
      "/v3.0/expenses/allowedcards",
      ctx,
      {
        httpOptions: { timeout: 30000 },
      },
    );
    return await request.send();
  }

  static async create(
    ctx: IContext,
    body: ICreateSyntheticExpense,
    orgID?: string,
  ): Promise<IExpense | null> {
    const request = Utils.getLambdaServiceRequest(
      "utils",
      3,
      0,
      "POST",
      "/v3.0/synthetic/expense",
      ctx,
      {
        httpOptions: { timeout: 40000 },
      },
    );
    request.pathParams.orgid = orgID ?? ctx.user.orgID;
    body.transactionType = body.transactionType || "Authorized";
    request.body = body;
    const response = await request.send();
    // We can return here if the request was able to return an expense.
    if (!_.isEmpty(response.expense) && _.isEmpty(response.expense.err)) {
      return this.captureExpense(response.expense);
    }
    // But there is a chance that it was not able find the expense details before timing out, in which
    // case we have to do that now.
    const transactionInfo = ExpenseService.parseTransactionInfoId(response.transactionID);
    // @ts-expect-error TS2345
    return await Expense.waitForExpense(ctx, transactionInfo.idMatchNumber, orgID);
  }

  static async createOOP(
    ctx: IContext,
    body: ISynthExpense,
    orgID: string,
  ): Promise<IExpense | null> {
    const request = Utils.getLambdaServiceRequest("expenses", 3, 0, "POST", "/v3.0", ctx, {
      httpOptions: { timeout: 10000 },
    });
    request.pathParams.orgid = orgID;
    request.body = body;
    const response = await request.send();
    return Expense.captureExpense(response);
  }

  /**
   * Expense.create might not be able to wait long enough for the expense to be created, so we might need to
   * do so on our own. This queries `expenses` several times with a delay until it gets a result or gives up.
   */
  private static async waitForExpense(
    ctx: IContext,
    idMatchNumber: string,
    orgID: string,
    numQueriesBeforeGivingUp = 5,
  ): Promise<IExpense | null> {
    const _numQueriesBeforeGivingUp =
      !numQueriesBeforeGivingUp || numQueriesBeforeGivingUp < 1 ? 5 : numQueriesBeforeGivingUp;
    const retryFunc = async (): Promise<IExpense | null> => {
      try {
        const result = await ExpenseService.get(ctx, { transactionid: idMatchNumber }, orgID);
        // Now that we can synthesize expenses with the same transaction id, this
        // might have returned more than one match. Do our best to return the most
        // recent expense (hopefully the one we just created).
        const expenses = (result.items ?? []).sort((a, b) => {
          return a.dateTime > b.dateTime ? -1 : 1;
        });
        return expenses[0] || null;
      } catch (err) {
        // @ts-expect-error TS18046
        if (err.statusCode === 404) {
          // Not found? Trigger the retry loop.
          return null;
        }
        throw err;
      }
    };

    try {
      const expense = await Utils.retryWithDelay(retryFunc, true, _numQueriesBeforeGivingUp);
      return this.captureExpense(expense);
    } catch {
      return null;
    }
  }

  /**
   * It takes time for booking data to propagate through the system, so this checks in a loop until the data exists.
   */
  static async waitForExpenseWithBooking(
    ctx: IContext,
    expenseID: string,
    orgID: string,
    expectedPropertyPath?: string,
    numQueriesBeforeGivingUp = 5,
  ): Promise<IExpense | null> {
    const _numQueriesBeforeGivingUp =
      !numQueriesBeforeGivingUp || numQueriesBeforeGivingUp < 1 ? 5 : numQueriesBeforeGivingUp;
    const retryFunc = async (): Promise<IExpense | null> => {
      try {
        const result = await Expense.get(ctx, expenseID, orgID);
        if (!result?.fields?.travel?.booking?.ID) {
          // No booking ID yet. Trigger the retry loop
          return null;
        }
        if (expectedPropertyPath && !_.get(result, expectedPropertyPath)) {
          return null;
        }
        return result;
      } catch (err) {
        // @ts-expect-error TS18046
        if (err.statusCode === 404) {
          // Not found? Trigger the retry loop.
          return null;
        }
        throw err;
      }
    };

    try {
      const expense = await Utils.retryWithDelay(retryFunc, true, _numQueriesBeforeGivingUp);
      return this.captureExpense(expense);
    } catch {
      return null;
    }
  }

  static async waitForBookingWith(
    ctx: IContext,
    orgID: string,
    params: IFindBookingParams,
    numQueriesBeforeGivingUp = 5,
  ): Promise<IBooking | null> {
    const _numQueriesBeforeGivingUp =
      !numQueriesBeforeGivingUp || numQueriesBeforeGivingUp < 1 ? 5 : numQueriesBeforeGivingUp;
    const retryFunc = async (): Promise<IBooking | null> => {
      const result = await this.findBookings(ctx, orgID, params);
      if (result.length < 1) {
        // No booking yet. Trigger the retry loop
        return null;
      }
      return result[0] ?? null;
    };

    try {
      return this.captureBooking(
        await Utils.retryWithDelay(retryFunc, true, _numQueriesBeforeGivingUp),
      );
    } catch {
      return null;
    }
  }

  static async waitForBookingWithExpenseID(
    ctx: IContext,
    orgID: string,
    expenseID: string,
    numQueriesBeforeGivingUp = 5,
  ): Promise<IBooking | null> {
    return await this.waitForBookingWith(
      ctx,
      orgID,
      { expenseid: expenseID },
      numQueriesBeforeGivingUp,
    );
  }

  static async waitForBookingWithPnrID(
    ctx: IContext,
    orgID: string,
    pnrID: string,
    numQueriesBeforeGivingUp = 5,
  ): Promise<IBooking | null> {
    return await this.waitForBookingWith(
      ctx,
      orgID,
      { tmcbookingid: pnrID },
      numQueriesBeforeGivingUp,
    );
  }

  static async triggerLevel2(
    ctx: IContext,
    expenseID: string,
    body: IEnrichedLevel2Data,
  ): Promise<IExpenseSummary> {
    const request = Utils.getLambdaServiceRequest(
      "utils",
      3,
      0,
      "POST",
      "/v3.0/synthetic/acxlevel2data/{expenseID}",
      ctx,
      {
        // Increase the timeout a lot. This can take awhile.
        httpOptions: { timeout: 40000 },
      },
    );
    request.pathParams = { expenseID };
    request.body = body;
    const response = await request.send();
    return response.messageBody;
  }

  static async triggerSpotnana(
    ctx: IContext,
    body: (PnrOverride & { random: true }) | { tripDetails: TripDetailsResponse },
  ): Promise<TripDetailsResponse> {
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
    request.body = body;
    const response = await request.send();
    return response.tripDetails;
  }

  static async findBookings(
    ctx: IContext,
    orgID: string,
    params: IFindBookingParams,
  ): Promise<IBooking[]> {
    const request = Utils.getLambdaServiceRequest("travel", 3, 0, "GET", "/v3.0/bookings", ctx, {
      httpOptions: { timeout: 40000 },
    });
    request.queryParams = { orgid: orgID, ...params };
    const response = await request.send();
    return response.items;
  }

  static async findSpotnanaMatches(
    ctx: IContext,
    bookingID: string,
  ): Promise<{ matchType: string; matches: IBooking[] }> {
    const request = Utils.getLambdaServiceRequest(
      "travel",
      3,
      0,
      "GET",
      "/v3.0/bookings/{bookingID}/matches",
      ctx,
      {
        httpOptions: { timeout: 10000 },
      },
    );
    request.pathParams = { bookingID };
    request.queryParams = { tmc: "spotnana" };
    const response = await request.send();
    return response;
  }

  static async get(ctx: IContext, expenseID: string, orgID: string): Promise<IExpense> {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "GET",
      "/v3.0/{expenseID}",
      ctx,
      {
        httpOptions: { timeout: 40000 },
      },
    );
    request.pathParams = { expenseID };
    request.queryParams = { orgid: orgID };
    const response = await request.send();
    return response;
  }

  static async settle(ctx: IContext, expenseID: string, orgID: string) {
    const postRequest = Utils.getLambdaServiceRequest(
      "utils",
      3,
      0,
      "POST",
      "/v3.0/expenses/settle/{expenseID}",
      ctx,
      {
        httpOptions: { timeout: 20000 },
      },
    );
    postRequest.pathParams = { expenseID };
    postRequest.queryParams = { orgid: orgID };
    await postRequest.send();
    return expenseID;
  }

  static async remove(expenseID: string, orgID: string, ctx: IContext) {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "DELETE",
      "/v3.0/{expenseID}",
      ctx,
      {
        httpOptions: { timeout: 20000 },
      },
    );
    request.pathParams = { expenseID };
    request.queryParams = { orgid: orgID };
    const response = request.send();
    return response;
  }

  static async evaluateForm(expenseid: string, orgid: string, ctx: IContext) {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "POST",
      "/v3.0/expense/evaluation",
      ctx,
    );
    request.queryParams = { expenseid, orgid, skipvalues: true, sections: true };
    const response = await request.send();
    return response;
  }

  static async getBookingsByExpenseID(expenseid: string, orgid: string, ctx: IContext) {
    const request = Utils.getLambdaServiceRequest("travel", 3, 0, "GET", "/v3.0/bookings", ctx);
    request.queryParams = { expenseid, orgid };
    const response = await request.send();
    return response;
  }

  static async updateExpense(expenseID: string, orgid: string, dotNotatedFields, ctx: IContext) {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "PUT",
      "/v3.0/{expenseID}",
      ctx,
    );
    request.pathParams = { expenseID };
    request.queryParams = { orgid };
    request.body = dotNotatedFields;
    const response = await request.send();
    return response;
  }

  static async detachBooking(bookingID: string, sourceName: string, ctx: IContext) {
    const request = Utils.getLambdaServiceRequest(
      "travel",
      3,
      0,
      "DELETE",
      "/v3.0/bookings/{bookingID}/sourceIDs/{sourceName}",
      ctx,
    );
    request.pathParams = { bookingID, sourceName };
    const response = await request.send();
    return response;
  }

  static async updateBooking(bookingID: string, body: any, ctx: IContext) {
    const request = Utils.getLambdaServiceRequest(
      "travel",
      3,
      0,
      "PATCH",
      "/v3.0/bookings/{bookingID}",
      ctx,
    );
    request.pathParams = { bookingID };
    request.body = body;
    const response = await request.send();
    return response;
  }

  static async selectBooking(
    ctx: IContext,
    expenseID: string,
    body: IBookingPatch[],
    bookingID?: string,
  ): Promise<void> {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "PATCH",
      "/v3.0/{expenseID}/booking",
      ctx,
    );
    request.pathParams = { expenseID };
    if (bookingID) {
      request.queryParams = { bookingid: bookingID };
    }
    request.body = body;
    await request.send();
  }

  static async createBookingData(
    ctx: IContext,
    body: IGenerateBookingData,
    orgID: string,
  ): Promise<IGenerateBookingDataResponse> {
    const request = Utils.getLambdaServiceRequest(
      "utils",
      3,
      0,
      "POST",
      "/v3.0/synthetic/booking-matching",
      ctx,
      {
        httpOptions: { timeout: 40000 },
      },
    );
    request.pathParams.orgid = orgID ?? ctx.user.orgID;
    request.body = body;
    const response = await request.send();
    return response;
  }
}
