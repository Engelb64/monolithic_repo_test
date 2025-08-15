import _ from "lodash";

import {
  BookingDataSource,
  BookingType,
  EventType,
  Expenses as ExpenseService,
  Organizations,
  TransactionMessageType,
  type ExpenseSQSRecordMessage,
  type IAdjustAmountForAuth,
  type IAdjustAmountForReversal,
  type IBatchEventData,
  type IBooking,
  type IExpense,
  type IExpenseSummary,
  type ITrip,
  type ITripsRelatedExpenses,
  type TMCName,
} from "@core/center-sdk";
import {
  ApiResponse,
  CIDError,
  FeatureTogglesV2,
  Time,
  type DeepPartial,
  type IApiResponse,
  type IContext,
} from "@core/common";
import { Trace } from "@core/logger";

import { Booking } from "./Booking";
import { BookingMatcher } from "./BookingMatcher";
import { BookingProjector, type BookingEventType } from "./BookingProjector";
import {
  AmadeusBookingSource,
  BookingSource,
  BookingSourceEventType,
  Level2BookingSource,
} from "./bookingSource";
import { MongoBooking } from "./MongoBooking";
import { MongoBookingSource, type IBookingSourceEventsToAdd } from "./MongoBookingSource";
import { TMCOrganizations } from "./TMCOrganizations";
import { BookingStatuses, type ITripWithExpenses } from "./Types";

/**
 * List of known eventType values for expense events that we handle.
 * Notably, this does not include `batch` or `delete` which have their own handlers.
 * It would be nice if this could be Set<keyof IBatchEvent> but we can't yet trust that type to be 100% accurate.
 */
const handledExpenseEventTypes = new Set<string>(["adjustAmount", "create", "settle", "update"]);

export class Expenses {
  /**
   * Shared code to get or create a Level2BookingSource for a particular expenseID.
   *
   * The default createIfMissing==true should always be used except for dealing with "deleted"
   * events where we don;t
   */
  private static async getOrCreateLevel2SourceByExpenseID({
    ctx,
    bookingType,
    expenseID,
    spenderUserID,
    createIfMissing = true,
  }: {
    bookingType: BookingType;
    ctx: IContext;
    createIfMissing?: boolean;
    expenseID?: string;
    spenderUserID?: string;
  }): Promise<Level2BookingSource> {
    const mongoSource = new MongoBookingSource(ctx);
    let level2Source = BookingSource.asLevel2BookingSource(
      // @ts-expect-error needs to be looked at
      await mongoSource.getBookingSourceByExpenseIDAndSource(expenseID, BookingDataSource.level2),
    );

    if (level2Source?.ID) {
      // The type can change between a specific type and unknown/misc as we get more information about the booking data.
      if (level2Source.type != bookingType) {
        // I really hope a "major" type switch never happens in prod, but we do occasionally do this by hand in tests.
        if (
          level2Source.type !== BookingType.unknown &&
          level2Source.type !== BookingType.fee &&
          level2Source.type !== BookingType.misc &&
          bookingType !== BookingType.unknown &&
          bookingType !== BookingType.fee &&
          bookingType !== BookingType.misc
        ) {
          ctx.logger.warn("Overriding level2Source type with new value", {
            oldBookingType: level2Source.type,
            newBookingType: bookingType,
          });
        }
        level2Source.type = bookingType;
      }
      level2Source = BookingSource.asLevel2BookingSource(level2Source);
    } else {
      if (!createIfMissing) {
        // @ts-expect-error TS2322
        return null;
      }
      level2Source = Level2BookingSource.create({
        type: bookingType,
        orgID: ctx.user.orgID,
        expenseID,
        spenderUserID,
        userID: undefined,
      });
    }
    return level2Source;
  }

  /**
   * Queries for the requested expenseID and does some basic travel-related validation to
   * ensure we want to handle this expense.
   *
   * If the expense doesn't exist, it also ensures that we treat it as if we received an
   * expense-deleted event.
   *
   * Throws notFound() if the expense doesn't exist or noContent() the we should ignore it.
   */
  static async getValidExpense(ctx: IContext, expenseID: string): Promise<IExpense> {
    // fast fail
    if (!expenseID) {
      throw ApiResponse.notFound();
    }

    const expense = await ExpenseService.getByID(ctx, {
      expenseID,
      orgID: ctx.user.orgID,
      skipInjection: true,
    });
    if (!expense) {
      // This situation might happen if we're receiving an adjustAmount (reversal) event
      // and the expense has already been deleted by expenses service. In that case,
      // let's make sure it's treated as such on our end, too.
      ctx.logger.info(`expense ${expenseID} is deleted, updating bookings`);
      await Expenses.onExpenseDeletedEvent(ctx, expenseID);
      throw ApiResponse.notFound();
    }

    // TODO Reevaluate this check as part of https://centerid.atlassian.net/browse/CV3-21470
    // This is a secondary check to ensure we don't modify OOP expenses. For now, the
    // data for OOP expenses is handled by direct calls from the expenses service to
    // the patch-booking endpoint.
    if (expense.isOOP) {
      ctx.logger.verbose("Ignoring OOP expense");
      throw ApiResponse.noContent();
    }

    return expense;
  }

  static async onLevel2DataEvent(message: IExpenseSummary, ctx: IContext): Promise<IApiResponse> {
    ctx.logger.verbose("Received level2data message", { message });
    const mongo = new MongoBooking(ctx);

    const expenseID = message?.ID;
    if (!expenseID) {
      return ApiResponse.notFound();
    }

    // This will return an expense, or throw exceptions like not-found or no-content (for OOP, which should never happen here)
    const expense = await Expenses.getValidExpense(ctx, expenseID);

    const bookingByExpenseID = await mongo.getBookingByExpenseID(expenseID);

    // Bookings with level1 rail booking type should classified as rail, even if the level2data contains airfare data.
    const bookingType =
      bookingByExpenseID && bookingByExpenseID.type === BookingType.rail
        ? bookingByExpenseID.type
        : await Level2BookingSource.getBookingType({ ctx, expense, expenseSummary: message });

    if (!bookingType || bookingType == BookingType.none) {
      // TODO: trace this event if this is something other than a forex event?
      // TODO: figure out if forex is needed for https://centerid.atlassian.net/browse/TRAV-1294 (handle it if appropriate)
      ctx.logger.verbose("Ignore level2Data event with no booking information");
      return ApiResponse.noContent();
    }

    try {
      // First, let's make sure the level2Source is upserted. Even if the other logic
      // in this function fails, we won't lose the data.
      let level2Source = await Expenses.getOrCreateLevel2SourceByExpenseID({
        ctx,
        bookingType,
        expenseID,
        spenderUserID: message.userID,
      });
      level2Source.mergeExpenseData(ctx, expense);
      await level2Source.mergeLevel2Data({ ctx, expense, expenseSummary: message });

      // Upsert the level2Source data and then convert it back to Level2BookingSource (for updated timestamps)
      const mongoSource = new MongoBookingSource(ctx);
      const sourceJson = await mongoSource.upsertBookingSource(level2Source);
      level2Source = new Level2BookingSource(sourceJson);
      ctx.logger.info("Level2BookingSource was upserted ", { level2Source });

      // Now that we've done our best to store the source, let's attach it to a Booking.
      await Expenses.upsertBookingFromSource(ctx, level2Source);
    } catch (err) {
      const error = new CIDError(
        `Error in processing level2Data event for expense ${expenseID}: `,
        { cause: err },
      );
      ctx.logger.error(error.message, { error });
      throw err;
    }
    return ApiResponse.noContent();
  }

  /**
   * Split a batch event into individual parts, and process each accordingly.
   */
  static async onExpenseBatchEvent(ctx: IContext, data: IBatchEventData): Promise<IApiResponse> {
    const handledEvents: string[] = [];
    const skippedEvents: string[] = [];
    for (const eventType in data?.batch) {
      if (!handledExpenseEventTypes.has(eventType)) {
        skippedEvents.push(eventType);
        continue;
      }
      await Expenses.onExpenseEvent(ctx, eventType, data.batch[eventType]);
      handledEvents.push(eventType);
    }
    ctx.logger.verbose("Finished processing batch event", { data, handledEvents, skippedEvents });
    return ApiResponse.noContent();
  }

  /**
   * Returns true if the changes provided with an expense-update event are relevant to booking data.
   * We can ignore any events that don't contain relevant changes.
   */
  static isRelevantUpdateEvent(expense: DeepPartial<IExpense>): boolean {
    return (
      expense &&
      Boolean(
        !_.isNil(expense.amount) ||
          expense.merchant ||
          expense.merchantData ||
          expense.status ||
          !_.isNil(expense.isPendingSettle) ||
          expense.isTransactionSettled ||
          expense.postedDateTime,
      )
    );
  }

  /**
   * Some Expense events (e.g. create) contain enough info in their data package to update booking
   * values, but that might still be out of date (e.g. merchant info sync) so let's just handle
   * all of these events the same, by
   */
  static async onExpenseEvent(
    ctx: IContext,
    eventType: string,
    data: DeepPartial<IExpense> | IAdjustAmountForAuth | IAdjustAmountForReversal,
  ): Promise<IApiResponse> {
    // Supported event?
    // Be careful if we ever support more generic expense-update events, since we could introduce a loop
    // where a user manually detaches a TMC source, only to have that update trigger BookingMatcher.matchAndSave
    // and end up reattaching the unwanted source.
    if (!handledExpenseEventTypes.has(eventType)) {
      throw new Error(`Unrecognized expense eventType: ${eventType}`);
    }

    // This is a fast-fail for events when we have data that includes an OOP flag,
    // so we don't make a redundant API call to expenses service. For now, the data
    // for OOP expenses is handled by direct calls from the expenses service to the
    // patch-booking endpoint.
    // TODO Reevaluate this check as part of https://centerid.atlassian.net/browse/CV3-21470
    // @ts-expect-error TS2339
    if (data?.isOOP === true) {
      ctx.logger.verbose("Ignoring OOP expense");
      return ApiResponse.noContent();
    }

    if (eventType == "update" && !Expenses.isRelevantUpdateEvent(data)) {
      ctx.logger.verbose("Ignoring non-relevant expense update");
      return ApiResponse.noContent();
    }

    // Load/validate the expense
    if (!data?.ID) {
      ctx.logger.error("Expense event with no ID");
      return ApiResponse.noContent();
    }
    const expenseID = data.ID;
    const expense = await Expenses.getValidExpense(ctx, expenseID);

    // Should this ever happen?
    if (!expense.merchant?.categoryCode) {
      ctx.logger.error("expense with no merchant MCC", {
        expenseID,
        merchant: expense.merchant || "EMPTY MERCHANT PROPERTY",
      });
      return ApiResponse.noContent();
    }

    // check travel-related MCC
    const bookingType = await Level2BookingSource.getBookingType({ ctx, expense });
    // Until we support incidental expenses, we can just stop here.
    if (bookingType === BookingType.none) {
      ctx.logger.verbose("Ignore expense event with no booking information", {
        eventType,
        expenseID,
        mmc: expense.merchant?.categoryCode,
      });
      return ApiResponse.noContent();
    }

    try {
      // First, let's make sure the level2Source is upserted. Even if the other logic
      // in this function fails, we won't lose the data.
      let level2Source = await Expenses.getOrCreateLevel2SourceByExpenseID({
        ctx,
        bookingType,
        expenseID: expense.ID,
        spenderUserID: expense.userID,
      });

      level2Source.mergeExpenseData(ctx, expense);
      ctx.logger.verbose("Expense & level2Source", { expense, level2Source });

      // The expense data we received might have already been updated with a new amount,
      // so let's also keep track of the amount value from the event, in case it's different.
      const transactionType = (data as any).transactionInfo?.type;
      if (
        transactionType === TransactionMessageType.auth ||
        transactionType === TransactionMessageType.settle
      ) {
        level2Source.addOtherAmount((data as IAdjustAmountForAuth).transactionInfo.amount);
      } else if (!_.isNil((data as any)?.amount)) {
        level2Source.addOtherAmount((data as any).amount);
      }

      // Upsert the level2Source data and then convert it back to Level2BookingSource (for updated timestamps)
      const mongoSource = new MongoBookingSource(ctx);
      const sourceJson = await mongoSource.upsertBookingSource(level2Source);
      level2Source = new Level2BookingSource(sourceJson);

      // Now that we've done our best to store the source, let's attach it to a Booking.
      await Expenses.upsertBookingFromSource(ctx, level2Source);

      // Any special handling for specific event types?
      switch (eventType) {
        case "update":
          break;
        case "adjustAmount":
          break;
        case "create":
          await Expenses.notifyExpenseIsTravelRelated(ctx, expense);
          break;
        case "settle":
          break;
      }
    } catch (err) {
      ctx.logger.error(`Error processing expense ${eventType} event`, { error: err });
      throw err;
    }

    return ApiResponse.noContent();
  }

  static async onExpenseDeletedEvent(ctx: IContext, expenseID: string): Promise<IApiResponse> {
    const mongo = new MongoBooking(ctx);
    const unsetFields: string[] = [];
    await mongo.withTransaction(async () => {
      const booking = await mongo.getBookingByExpenseID(expenseID);
      if (booking) {
        booking.expenseID = undefined;
        unsetFields.push("expenseID");

        // Prepare audit-trail events (two lists because there might be different expense state values)
        const sourceEvents: IBookingSourceEventsToAdd = [];
        const deletedSourceEvents: IBookingSourceEventsToAdd = [];

        const sourceIDsToRemove: string[] = [];
        const dbSource = new MongoBookingSource(ctx);

        for (const bookingSourceInfo of booking.sourceIDs) {
          const bookingSource = await dbSource.getBookingSourceByID(bookingSourceInfo.sourceID.ID);

          if (bookingSource?.expenseID) {
            if (bookingSource.sourceName === BookingDataSource.spotnana /* or other TMC*/) {
              bookingSource.expenseID = undefined;
              await dbSource.unsetExpenseIDOnBookingSource(bookingSource.ID);
              sourceEvents.push({
                sourceID: bookingSource.ID,
                event: BookingSource.constructEvent(BookingSourceEventType.update, {
                  note: `expense-deleted:${expenseID}`,
                  bookingID: booking.ID,
                }),
              });
            } else {
              await dbSource.deleteBookingSource(
                bookingSourceInfo.sourceID.ID,
                false,
                "received expense-deleted event",
              );
              sourceIDsToRemove.push(bookingSourceInfo.sourceID.ID);
              // We soft-deleted, so let's add an event in case we have to debug this.
              deletedSourceEvents.push({
                sourceID: bookingSource.ID,
                event: BookingSource.constructEvent(BookingSourceEventType.detach, {
                  note: `expense-deleted:${expenseID}`,
                  previousBookingID: booking.ID,
                  detachType: "delete",
                }),
              });
            }
          }
        }

        for (const sourceID of sourceIDsToRemove) {
          booking.sourceIDs = booking.sourceIDs.filter((s) => s.sourceID.ID !== sourceID);
        }

        if (deletedSourceEvents.length > 0) {
          await dbSource.addEvents(deletedSourceEvents, booking.expenseState());
        }

        if (booking.sourceIDs.length === 0) {
          // If there are no sources, then we can just delete the booking.
          // Note: We have chosen not to re-project the booking at this point , so the value in the database will
          //		 still contain sourceIDs that reference deleted BookingSource records. We do this so we keep
          //		 the values of the previous booking state around for debugging purposes.
          ctx.logger.info("Delete expense booking with no un-deleted sources", {
            expenseID,
            bookingID: booking.ID,
            sourceIDsToRemove,
          });
          await mongo.deleteBooking(booking.ID);

          return ApiResponse.noContent();
        } else {
          // This is not an error. If deleting the expense, we still want to detach any expense-specific sources,
          // but that could still leave behind a TMC source that would be managed separately.
          ctx.logger.warn("Removed expense sources from booking but sources is still not empty", {
            expenseID,
            bookingID: booking.ID,
            sources: booking.sourceIDs,
          });
        }

        await BookingProjector.projectAndSave({
          ctx,
          booking,
          eventType: "updated",
          mongo,
          mongoSource: undefined,
          forceNotify: false,
          withEvent: true,
          sourceEvents,
          unsetFields,
        });
      }
    });

    return ApiResponse.noContent();
  }

  /**
   * Once the source has been saved, call this method to see if there is a Booking associated with it,
   * or one from another source that it could be merged into.
   */
  private static async upsertBookingFromSource(
    ctx: IContext,
    level2Source: Level2BookingSource,
  ): Promise<IBooking> {
    let booking: Booking | null;
    let eventType: BookingEventType = "updated";
    const bookingType = level2Source.type;

    const mongo = new MongoBooking(ctx);

    const status = { isCreate: false };

    await mongo.withTransaction(async () => {
      booking = await mongo.getBookingBySourceID(level2Source.ID);
      if (!booking) {
        // Try again with expense id
        ctx.logger.info(
          `booking wasn't found using level2Source.ID ${level2Source.ID}, looking by expenseID`,
        );
        if (level2Source.expenseID) {
          booking = await mongo.getBookingByExpenseID(level2Source.expenseID);
        }
      }
      if (!booking) {
        ctx.logger.verbose(
          `booking wasn't found using expenseID, creating a new one from level2Source ID${level2Source.ID}`,
        );
        booking = Booking.createFromSource(level2Source);
        booking = await mongo.createBooking(booking);
        ctx.logger.info("booking was created using level2Source", { booking });
        eventType = "created";
        status.isCreate = true;
      } else if (booking.type != bookingType) {
        // I really hope this never happens in prod, but we do occasionally do this by hand in tests.
        ctx.logger.warn("Overriding booking type with new value", {
          oldBookingType: booking.type,
          newBookingType: bookingType,
        });
        booking.type = bookingType;
        booking = await mongo.updateBookingType(booking);

        // Attach the new source to the existing booking
        booking = await mongo.attachSource(booking, level2Source, true);
      }
    });

    // @ts-expect-error TS2454
    if (!booking) {
      throw new Error("Error creating booking");
    }

    const mongoSource = new MongoBookingSource(ctx);

    // Prepare to set this as isUnmanaged=true if the org does not have a TMC partner.  Only necessary on initial create
    // Safe to skip this check if the booking already has TMC data attached or already marked unmanaged
    if (status.isCreate && !booking.tmc?.hasTMC && !booking.isUnmanaged) {
      let tmcName: TMCName | null | "error";
      try {
        const org = await Organizations.getOrganization(booking.orgID, ctx);
        tmcName = TMCOrganizations.getTMCNameFromOrg(org);
      } catch (err) {
        // Log the error but don't let a communications problem with the organizations service
        // prevent us from additional updates on this booking.
        ctx.logger.error("Error getting organization info", {
          error: CIDError.exposeErrorProperties(err),
        });
        // Give this a value to prevent creating a User source
        tmcName = "error";
      }
      if (!tmcName) {
        // No need to source this, sources should override
        booking.isUnmanaged = true;
      }
    }

    // TODO: Search for un-attached bookingSources that are candidates to be attached to this new/updated Booking
    // Next, see if we need to pull in additional data from Center and amadeus for airfare bookings
    if (bookingType === BookingType.airfare && !!level2Source.level2?.level2Data?.airfare?.[0]) {
      try {
        await mongoSource.withTransaction(async () => {
          // Try to load from amadeus
          // Should we split this into its own function so we can call it more often?
          const amadeusSourceID = booking?.getSource(BookingDataSource.amadeus);
          const amadeusSource = amadeusSourceID?.sourceID?.ID
            ? BookingSource.asAmadeusBookingSource(
                // @ts-expect-error needs to be looked at
                await mongoSource.getBookingSourceByID(amadeusSourceID.sourceID.ID),
              )
            : AmadeusBookingSource.create({
                type: BookingType.airfare,
                orgID: level2Source.orgID,
                expenseID: booking?.expenseID,
                spenderUserID: booking?.spenderUserID,
                userID: booking?.userID,
              });
          // TODO: do we need to loop over each?  Or are they already split out by correlator?
          // if we loop here it will likely override travelerUserID
          if (level2Source.level2?.level2Data?.airfare?.[0]?.flightLegs) {
            // prevent unnecessary Amadeus calls
            const details = await ctx.params?.AmadeusClient.flightLookup(
              ctx,
              level2Source.level2.level2Data.airfare[0],
            );
            if (_.isEmpty(details)) {
              // if details are empty, we didn't find any interesting data
              ctx.logger.verbose(
                "No flight info available",
                level2Source.level2.level2Data.airfare,
              );
            } else {
              await amadeusSource.mergeAmadeusFlightInfo(details, level2Source.level2);
              await mongoSource.upsertBookingSource(amadeusSource);
              // @ts-expect-error TS2454
              booking = await mongo.attachSource(booking, amadeusSource, true);
            }
          }
        });
      } catch (err) {
        // We don't want a failure from amadeus to stop us from projecting the booking.
        Trace.exception(err, { extra: { bookingID: booking.ID } });
        ctx.logger.error("Error attaching amadeus data to booking", {
          error: err,
          bookingID: booking?.ID,
        });
      }
    }

    // Make sure we provide an audit-trail event for the source record
    const sourceEvents: IBookingSourceEventsToAdd = [
      {
        sourceID: level2Source.ID,
        event: BookingSource.constructEvent(
          status.isCreate ? BookingSourceEventType.create : BookingSourceEventType.update,
          {
            note: `level2Data:${eventType}`,
            bookingID: booking.ID,
            expenseState: booking.expenseState(),
          },
        ),
      },
    ];

    // Now that we've added up to 2 new sources, let's project the booking and save/notify again
    booking = await BookingProjector.projectAndSave({
      ctx,
      booking,
      eventType,
      mongo,
      mongoSource,
      forceNotify: false,
      withEvent: true,
      sourceEvents,
    });
    ctx.logger.info("booking was projected and saved", { bookingID: booking.ID });
    ctx.logger.verbose("Projected data:", { booking });

    // And then try to match this with any existing TMC bookings
    const matchedBooking = await BookingMatcher.matchAndSave({ ctx, booking, mongo, mongoSource });

    return matchedBooking;
  }

  static async notifyExpenseIsTravelRelated(ctx: IContext, expense: IExpense): Promise<void> {
    ctx.logger.verbose("notifying expense", { expense });
    const { orgID, ID } = expense;
    const hasFeatureFlag = await FeatureTogglesV2.orgHasToggle(
      // @ts-expect-error TS2322
      orgID,
      "travel.related.transactions",
      ctx,
    );
    if (!hasFeatureFlag) {
      return;
    }

    const message: ExpenseSQSRecordMessage = {
      entityType: "expense",
      eventType: EventType.update,
      orgID,
      entityID: ID,
      payload: {},
    };
    // TODO: deprecate fields.travel.isTravelRelated https://centerid.atlassian.net/browse/TRAV-1618
    _.set(message, "payload.fields.travel.isTravelRelated", true);
    _.set(message, "payload.hasTravelRelatedMerchant", true);
    _.set(message, "payload.ID", ID);
    _.set(message, "payload.orgID", orgID);
    ctx.logger.verbose("Sending SQS message", { message });

    try {
      const result = await ctx.params?.ExpenseSQSClient.send(message);
      ctx.logger.verbose("ExpenseSQSClient", result);
    } catch (err) {
      ctx.logger.error(
        `Failed to enqueue message to ${message.eventType} ${message.entityType} ${message.entityID}`,
        err,
      );
      // FIXME: should we throw this so the SNS processor asks us to re-process?
    }
  }

  static async getTripsRelatedExpenses(
    ctx: IContext,
    trips: ITrip[],
  ): Promise<ITripWithExpenses[]> {
    const tripsIds = trips.map((trip) => trip.ID);
    const expensesMap: ITripsRelatedExpenses = await ExpenseService.getTripsRelatedExpenses(
      ctx,
      tripsIds,
    );

    const tripsWithExpenses = trips.map((trip) => ({
      ...trip,
      expenses: expensesMap[trip.ID] || null,
      status: this.getTripStatusRelatedToStartEndDate(trip.startDateTime, trip.endDateTime),
    }));
    return tripsWithExpenses;
  }

  static getTripStatusRelatedToStartEndDate(
    startDateTime: string,
    endDateTime: string,
  ): BookingStatuses {
    const now = Time.parseDate(Time.now())?.toJSDate();
    const start = Time.parseDate(startDateTime)?.toJSDate();
    const end = Time.parseDate(endDateTime)?.toJSDate();
    if (start && now && start > now) {
      return BookingStatuses.upcoming;
    }
    if (end && now && end < now) {
      return BookingStatuses.completed;
    }
    return BookingStatuses.ongoing;
  }
}
