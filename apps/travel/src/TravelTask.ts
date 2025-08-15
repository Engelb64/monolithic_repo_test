import * as _ from "lodash";

import type { BookingType } from "@core/center-sdk";
import { ApiResponse, Time, type IApiResponse, type IContext } from "@core/common";
import type { ITravelTaskSQSMsg } from "@core/sqs";

import { BookingMatcher } from "./BookingMatcher";
import { BookingProjector } from "./BookingProjector";
import { MongoBooking } from "./MongoBooking";
import { MongoBookingSource } from "./MongoBookingSource";

/**
 * When projecting all bookings for an org, the number of bookings to put into each batch.
 */
const PROJECT_ORG_BATCH_SIZE = 50;

// Converted version of ITravelTaskSQSMsg.filters
type ITravelTaskFilters = {
  endDate: Date | null;
  startDate: Date | null;
  type: BookingType | null;
};

/**
 * See documentation in ./scripts/README.md
 */
export class TravelTask {
  private static parseFilters(body: ITravelTaskSQSMsg): ITravelTaskFilters {
    return {
      startDate: Time.parseDateTime(body?.filters?.startDate)?.toJSDate() ?? null,
      endDate: Time.parseDateTime(body?.filters?.endDate)?.toJSDate() ?? null,
      type: body?.filters?.type ?? null,
    };
  }

  static async processSQSMessage(ctx: IContext, body: ITravelTaskSQSMsg): Promise<IApiResponse> {
    ctx.logger.info("Processing booking task", { body });
    const filters = TravelTask.parseFilters(body);
    // Project individual bookings?
    if (!_.isEmpty(body.projectBookings)) {
      // body.project.entries() seems to confuse typescript, so...
      for (const [orgID, bookings] of Object.entries(body.projectBookings)) {
        if (_.isEmpty(bookings)) {
          ctx.logger.info("Empty list of bookings to project", { orgID });
          continue;
        }

        // Set org context for this loop
        ctx.user.orgID = orgID;

        if (bookings === "ALL" || (bookings.length == 1 && bookings[0] === "ALL")) {
          await TravelTask.projectOrgBookings(ctx, filters);
        } else if (Array.isArray(bookings)) {
          for (const bookingID of bookings) {
            const ifNoMatchMarkAsExternal = body?.ifNoMatchMarkAsExternal ?? false;
            await TravelTask.projectBooking(ctx, bookingID, ifNoMatchMarkAsExternal).catch((err) =>
              ctx.logger.error("Project booking error", {
                ifNoMatchMarkAsExternal,
                bookingID,
                orgID,
                err,
              }),
            );
          }
        } else {
          ctx.logger.error("Invalid list of bookings to project", { orgID, bookings });
          continue;
        }
      }
    }

    return ApiResponse.noContent();
  }

  /**
   * (Re)projects the specified booking from the current org context.
   */
  static async projectBooking(
    ctx: IContext,
    bookingID: string,
    ifNoMatchMarkAsExternal: boolean,
  ): Promise<void> {
    ctx.logger.info("Project booking", { bookingID });
    const mongo = new MongoBooking(ctx);
    const mongoSource = new MongoBookingSource(ctx);

    const booking = await mongo.getBookingByID(bookingID);
    if (!booking) {
      ctx.logger.warn("bookingID not found", { bookingID });
      return;
    }

    // Re-project the booking
    await BookingProjector.projectAndSave({
      ctx,
      booking,
      eventType: "updated",
      mongo,
      mongoSource,
    });

    // Now we can also see if the re-projected booking matches additional sources
    await BookingMatcher.matchAndSave({
      ctx,
      booking,
      mongo,
      mongoSource,
      ifNoMatchMarkAsExternal,
    });
  }

  /**
   * Queues up batches of projectBooking tasks for the current org context.
   */
  static async projectOrgBookings(ctx: IContext, filters: ITravelTaskFilters): Promise<void> {
    ctx.logger.info("Project org Bookings", { orgID: ctx.user.orgID, filters });
    const mongo = new MongoBooking(ctx);
    const bookingIDs = await mongo.getBookingIDs(filters.startDate, filters.endDate, filters.type);
    let batch: string[] = [];
    for (const bookingID of bookingIDs) {
      batch.push(bookingID);
      if (batch.length >= PROJECT_ORG_BATCH_SIZE) {
        const task: ITravelTaskSQSMsg = { projectBookings: { [ctx.user.orgID]: batch } };
        await ctx.params?.TasksSQSClient.send(task);
        batch = [];
      }
    }
    if (batch.length > 0) {
      const task: ITravelTaskSQSMsg = { projectBookings: { [ctx.user.orgID]: batch } };
      await ctx.params?.TasksSQSClient.send(task);
    }
  }
}
