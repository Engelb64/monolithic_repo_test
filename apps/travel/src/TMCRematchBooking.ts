import type { Operation } from "fast-json-patch";

import { EntityType, TMCName } from "@core/center-sdk";
import { ApiResponse, CIDError, Time, type IApiResponse, type IContext } from "@core/common";
import { Trace } from "@core/logger";
import type { ITravelTaskSQSMsg, SQSClient } from "@core/sqs";

import { MongoBooking } from "./MongoBooking";
import { TMCLastSync } from "./TMCLastSync";
import { TMCOrganizations } from "./TMCOrganizations";

export class TMCRematchBooking {
  static async onSpotnanaBookingRematch(ctx: IContext): Promise<IApiResponse> {
    ctx.logger.verbose(
      "Responding to TriggerBookingRematch-Spotnana event for all orgs with Spotnana as TMC",
    );
    const backupCtxOrgID = ctx.user.orgID;
    /*
    Considerations:
    The first time we deploy this to prod, we last date time sync would be empty
    This potentially means we're going to rematch eligible the bookings
    */
    try {
      const orgs = await TMCOrganizations.getOrgsByTmc(ctx, TMCName.spotnana);
      if (!orgs?.items.length) {
        ctx.logger.warn("No organizations found with Spotnana as TMC");
        return ApiResponse.ok(null);
      }
      ctx.logger.verbose(`Organizations found with Spotnana as TMC: ${orgs.items.length}`, {
        orgIDs: orgs.items.map((org) => org.ID),
      });
      const sqsClient = ctx.params?.TasksSQSClient as SQSClient;
      for (const org of orgs.items) {
        try {
          // get last sync date time
          const lastSyncObject = await TMCLastSync.queryGetMongoLastSync({
            ctx,
            orgID: org.ID,
            tmcName: TMCName.spotnana,
            entityType: EntityType.bookings,
          });

          const lastSyncDateTime =
            lastSyncObject?.[0]?.lastSyncDateTime ??
            Time.parseDateTime(Time.now())!.minus({ days: 1 }).toString();
          const endDate = Time.parseDateTime(Time.now())!.toString();
          // query MongoDB for all unmatched expenses starting from last sync date to now=Date.now()
          ctx.user.orgID = org.ID;
          const mongo = new MongoBooking(ctx);
          const bookingIDs = await mongo.getUnmatchedExpenseBookingIDs(lastSyncDateTime, endDate);
          ctx.logger.verbose(`Unmatched expense bookingIDs for ${org.ID}:`, {
            bookingIDs,
            lastSyncDateTime,
            endDate,
          });

          if (bookingIDs.length > 0) {
            ctx.logger.info("Rematching bookings to check if they're booked externally:", {
              orgID: org.ID,
              bookingIDs,
            });
            const message: ITravelTaskSQSMsg = {
              ifNoMatchMarkAsExternal: true,
              projectBookings: { [org.ID]: bookingIDs },
            };
            await sqsClient.send(message);
          }

          const operation: Operation[] = [
            { op: "replace", path: "/lastSyncDateTime", value: endDate },
          ];
          await TMCLastSync.patchMongoLastSync({
            ctx,
            orgID: org.ID,
            tmcName: TMCName.spotnana,
            entityType: EntityType.bookings,
            operations: operation,
          });
          ctx.logger.verbose(
            `Updated lastSyncDateTime for external bookings in ${org.ID} to ${endDate}`,
          );
          ctx.logger.verbose(`Finished rematching bookings for ${org.ID}`);
        } catch (err) {
          Trace.exception(err, {
            extra: { orgID: org.ID, externalOrgID: org.partnerFields?.spotnana?.orgID },
          });
          ctx.logger.error(`Rematch for ${org.ID} failed`, {
            error: CIDError.exposeErrorProperties(err),
          });
          return ApiResponse.serverError(err);
        }
      }

      return ApiResponse.noContent();
    } catch (err) {
      if (ApiResponse.isUnexpectedError(err)) {
        Trace.exception(err);
        ctx.logger.error("Error getting Spotnana orgs", {
          error: CIDError.exposeErrorProperties(err),
        });
        throw ApiResponse.serverError(err);
      }
      throw err;
    } finally {
      ctx.user.orgID = backupCtxOrgID;
    }
  }
}
