import _ from "lodash";

import {
  isPossiblyTravel,
  TravelDataUtils,
  type IBooking,
  type IExpense,
  type IExpenseFields,
} from "@core/center-sdk";
import { ApiResponse, CIDError, Utils, type IContext } from "@core/common";
import { isRetryableError, type IDBEventItem } from "@core/dynamodb";
import { isRetryableMongoError } from "@core/mongo";

import { Expenses } from "./Expenses";
import { RepositoryProvider } from "./repository/RepositoryProvider";

export class TravelDataEnrichment {
  private static _instance: TravelDataEnrichment;

  public static getInstance(): TravelDataEnrichment {
    if (!TravelDataEnrichment._instance) {
      TravelDataEnrichment._instance = new TravelDataEnrichment();
    }

    return TravelDataEnrichment._instance;
  }

  public async onBookingEvent(ctx: IContext, event: IDBEventItem): Promise<void> {
    const DELAY = 500;
    if (event.entityType != "booking") {
      // HTTP 720 https://github.com/joho/7XX-rfc
      // Seriously, this shouldn't happen. It means someone broke something in API.onReceiveEventBusEvent
      ctx.logger.error(
        `Someone passed a(n) ${event.entityType}.${event.eventType} event to TravelDataEnrichment. Go fix the code.`,
      );
      return;
    }
    // orgID should already be set in ctx, but check again just in case something is off.
    const orgID = event.key;
    if (ctx.user.orgID != orgID) {
      ctx.logger.error("mismatched orgID passed to onBookingEvent from onReceiveEventBusEvent", {
        eventOrgID: orgID,
        ctxOrgID: ctx.user.orgID,
      });
      ctx.user.orgID = orgID;
    }
    let expense: IExpense | null;
    let retryCount = 0;

    await Utils.retry(
      async () => {
        if (retryCount > 3) {
          await Utils.wait(DELAY);
        }
        expense = await Expenses.getByID(ctx, {
          orgID,
          expenseID: event.data.expenseID,
        });
        if (!expense?.ID) {
          // Not found. Most likely a reversed/deleted expense that still received TMC or overnight level2 data.
          ctx.logger.warn("Failed to identify an expense for booking data", {
            expenseID: event.data?.expenseID,
          });
          return;
        }

        switch (event.eventType) {
          case "created":
          case "updated":
            await this.onBookingCreatedOrUpdated(ctx, {
              expense,
              eventBooking: event.data,
            });
            break;
          default:
            ctx.logger.warn(`Received unexpected ${event.entityType}.${event.eventType} event`, {
              event,
            });
            break;
        }
      },
      (ex) => {
        retryCount++;
        return isRetryableError(ex) || isRetryableMongoError(ex);
      },
    );
  }

  /**
   * Created and updated events might get processed out of order, so we treat them the same. The event data being
   * passed in will always be the "latest" version of the projected booking so it's fine if we process an `updated`
   * event before `created` (which would then be ignored).
   *
   * Provide skipLookup=true to bypass looking up booking data from the `travel` service (e.g. when augmenting an
   * expense with data provided by this service's own bookingCreate method).
   */
  public async onBookingCreatedOrUpdated(
    ctx: IContext,
    {
      expense,
      eventBooking,
      skipLookup = false,
    }: {
      eventBooking: IBooking;
      expense: IExpense;
      skipLookup?: boolean;
    },
  ): Promise<IExpense | null> {
    // Check to make sure the event we're processing isn't out of date. This can happen if SNS
    // delivers events out of order or in parallel and one lambda processes a newer event first.
    if (expense?.fields?.travel?.booking?.updatedDateTime) {
      const currentUpdated = new Date(expense.fields.travel.booking.updatedDateTime);
      // @ts-expect-error TS2769
      const eventUpdated = new Date(eventBooking.updatedDateTime);
      if (eventUpdated <= currentUpdated) {
        ctx.logger.verbose("Skipping outdated booking event", {
          expenseBookingUpdated: expense.fields?.travel?.booking?.updatedDateTime,
          eventBookingUpdated: eventBooking.updatedDateTime,
        });
        return expense;
      }
    }

    // The event arrived with booking data but we don't know if it's out of date, so let's grab the latest version. See CV3-23859.
    let booking = eventBooking;
    if (!skipLookup) {
      const bookingResponse = await TravelDataUtils.getBookings(ctx, {
        expenseID: expense.ID,
      });
      // @ts-expect-error TS2322
      booking = bookingResponse?.items?.[0];
      if (!booking) {
        // There should be no legit situation in which this happens. The most likely cause would
        // be something corrupt or out of sync within travel service's database, in which case
        // throwing this error should trigger lambda to retry the event. If it ultimately fails
        // to be found, then we will have this error in the logs for further research.
        const errMsg = "Expected to find expense booking but it was not found";
        const errDetails = { expenseID: expense.ID, eventBookingID: eventBooking.ID };
        ctx.logger.error(errMsg, errDetails);
        throw new CIDError(errMsg, { details: errDetails });
      }
    }

    const data: { ID: string; fields: IExpenseFields; hasTravelRelatedMerchant?: boolean } = {
      ID: expense.ID,
      fields: {
        travel: {
          // This booking will actually be a subclass of IBooking that
          // contains appropriate data about airfare, hotel, etc.
          booking,
          travelerID: booking.userID,
          isBooking: expense?.fields?.travel?.isBooking,
        },
      },
    };

    // @ts-expect-error TS2345
    data.hasTravelRelatedMerchant = isPossiblyTravel(expense?.merchant?.categoryCode);

    // don't overwrite if flag has already been set explicitly to false; default value is null
    if (_.isNil(expense.fields?.travel?.isTravelRelated)) {
      // @ts-expect-error TS18048
      data.fields.travel.isTravelRelated = true;
    } else {
      ctx.logger.verbose(
        "This expense has been explicitly set to isTravelRelated to false. Not updating the 'fields.travel.isTravelRelated' value to true.",
      );
    }

    return await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: expense.orgID!,
      eventType: "update",
      data,
      snapshot: expense,
    });
  }

  public async updateExpenseAfterCreateBooking(
    ctx: IContext,
    {
      expense,
      expenseBooking,
      expenseID,
    }: {
      expense: IExpense;
      expenseBooking: IBooking;
      expenseID: string;
    },
  ): Promise<IExpense | null> {
    if (!expense.fields?.travel?.isBooking) {
      expense.fields = {
        ...expense.fields,
        travel: {
          ...expense.fields?.travel,
          isBooking: true,
        },
      };
    }

    const response = await this.onBookingCreatedOrUpdated(ctx, {
      expense,
      eventBooking: expenseBooking,
      skipLookup: true,
    }).catch((err) => {
      const responseErr = `Booking data for expense ${expenseID} was not created`;
      ctx.logger.error(responseErr, { error: err });
      throw ApiResponse.serverError(responseErr);
    });

    return response;
  }
}
