import type { Operation } from "fast-json-patch";
import * as _ from "lodash";

import {
  AirPNRDataMap,
  BookingType,
  EntityType,
  Organizations,
  TMCName,
  type IBooking,
  type IOrganization,
} from "@core/center-sdk";
import { ApiResponse, CIDError, Time, Utils, type IApiResponse, type IContext } from "@core/common";
import { Trace } from "@core/logger";
import {
  BaseTMC,
  SpotnanaPnrHandler,
  type FlightLeg,
  type OrgTripInfo,
  type Pnr,
  type SpotnanaTMC,
  type TripDetailsResponse,
} from "@core/tmcs";

import { BookingMatcher, UnpurchasedSpotnanaBookingStatus } from "./BookingMatcher";
import { TMCLastSync } from "./TMCLastSync";
import type {
  TMCOrgTripSyncSQSMsg,
  TMCSpotnanaOrgTripSyncSQSErrorDLQMsg,
  TMCSpotnanaTripDetailsSyncSQSErrorDLQMsg,
  TMCSpotnanaTripDetailsSyncSQSMsg,
} from "./Types";

export class TMCTrips {
  private static entityType: EntityType = EntityType.trips;

  static async processOrgTripSync(
    ctx: IContext,
    body: TMCOrgTripSyncSQSMsg,
  ): Promise<IApiResponse> {
    const { orgID, tmcName, org: orgInput } = body;
    let org = orgInput;
    ctx.logger.verbose("Contents body:", { tmcName, orgID, org });

    // set ctx orgID so everything works properly
    ctx.user.orgID = orgID;

    // SQS pathway should provide org data since a call to the organizations service enqueues this message.
    // However, manual API request doesn't need to send org data
    if (_.isEmpty(org)) {
      ctx.logger.verbose(`Org data is not provided. Getting: ${orgID}.`);
      try {
        org = await Organizations.getOrganization(orgID, ctx);
      } catch (err) {
        const errMsg = `Error in getting org data: ${orgID}`;
        ctx.logger.error(errMsg, { error: err });
        await ctx.params?.TMCOrgTripSyncDLQClient.send(errMsg, orgID);
        return ApiResponse.serviceUnavailable(errMsg);
      }
    }

    let { lastSyncDateTime } = body;
    if (_.isEmpty(lastSyncDateTime)) {
      try {
        const lastSyncObject = await TMCLastSync.queryGetMongoLastSync({
          ctx,
          orgID,
          tmcName,
          entityType: this.entityType,
        });
        lastSyncDateTime = lastSyncObject?.[0]?.lastSyncDateTime ?? undefined;
      } catch (err) {
        ctx.logger.error(
          `Error occurred while getting lastSync for entity ${this.entityType} in tmc ${tmcName} from ${orgID}`,
          { error: err },
        );
      }
    } else {
      const normalizedTime = Time.normalizeDateTime(lastSyncDateTime, "UTC");
      if (!normalizedTime) {
        const errMsg = `Provided lastSyncDateTime ${lastSyncDateTime} has an incorrect format`;
        ctx.logger.error(errMsg);
        return ApiResponse.invalidParameter(errMsg);
      }
      lastSyncDateTime = normalizedTime;
    }
    ctx.logger.verbose(`The lastSyncDateTime is (${typeof lastSyncDateTime})`, lastSyncDateTime);

    // Each TMC will have its own process
    switch (tmcName) {
      case TMCName.spotnana:
        return await TMCTrips.syncSpotnanaTrips({
          ctx,
          orgID,
          org,
          lastSyncDateTimeInput: lastSyncDateTime,
        });
      default:
        throw new Error(`Attempt to sync org trips for unrecognized TMC: ${String(tmcName)}`);
    }
  }

  private static async syncSpotnanaTrips({
    ctx,
    orgID,
    org,
    lastSyncDateTimeInput,
  }: {
    ctx: IContext;
    org: IOrganization;
    orgID: string;
    lastSyncDateTimeInput?: string;
  }): Promise<IApiResponse> {
    let orgTrips: OrgTripInfo[] = [];
    const tmcName = TMCName.spotnana;
    let canUpdateSyncDateTime = false;
    let lastSyncDateTime = lastSyncDateTimeInput;

    let TMCClient: SpotnanaTMC;
    try {
      TMCClient = BaseTMC.createTMCClient(ctx, tmcName, org);
    } catch (err) {
      ctx.logger.error(`Error in creating a TMC client: ${tmcName}`, { error: err });
    }

    if (lastSyncDateTime) {
      // Spotnana only takes in the iso8601Format without milliseconds.
      // Milliseconds are the only set of numbers preceded by a period
      lastSyncDateTime = lastSyncDateTime.replace(/\.\d+/, "");
    }

    // @ts-expect-error TS2454
    if (org && TMCClient) {
      try {
        orgTrips = await TMCClient.listOrganizationTrips(lastSyncDateTime);
        ctx.logger.verbose(`Received ${orgTrips.length} org trips:`, {
          numberOfTrips: orgTrips.length,
          tripIds: orgTrips.map((trip) => trip.tripId),
          orgID,
        });
        canUpdateSyncDateTime = true;
      } catch (err) {
        const error = new CIDError(
          `Spotnana API error in getting list of trips for org ${orgID} from ${tmcName} since ${lastSyncDateTime}}`,
          { cause: err, details: { orgID, tmcName, lastSyncDateTime } },
        );
        ctx.logger.error(error.message, { error });
        const orgTripSyncErrMsg: TMCSpotnanaOrgTripSyncSQSErrorDLQMsg = {
          error,
          orgID,
          // @ts-expect-error TS2322
          lastSyncDateTime,
          externalOrgID: org.partnerFields?.spotnana?.orgID,
        };
        await ctx.params?.TMCOrgTripSyncDLQClient.send(orgTripSyncErrMsg, org.ID);
      }

      if (orgTrips?.length) {
        for (const tripResp of orgTrips) {
          try {
            ctx.logger.verbose(`Queueing ${tripResp.tripId}`, tripResp);
            const trip = await TMCTrips.getTMCTripDetails({
              ctx,
              TMCClient,
              tripID: tripResp.tripId,
              org,
            });

            if (trip?.pnrs?.length) {
              let pnrIdx = 0;
              for (const pnrInfo of trip.pnrs) {
                pnrIdx += 1;
                await TMCTrips.enqueueTripDetailsForMatching({
                  ctx,
                  pnrInfo,
                  org,
                  // @ts-expect-error TS2345
                  lastSyncDateTime,
                  tripID: tripResp.tripId,
                  pnrIdx,
                  numPnrs: trip.pnrs.length,
                });
              }
            } else {
              ctx.logger.warn(`No PNR records found for ${tripResp.tripId}`, tripResp);
            }
          } catch (err) {
            const error = new CIDError(
              `Spotnana API error. Error in getting trip details for: ${tripResp.tripId}`,
              {
                cause: err,
                details: { tripResp },
              },
            );
            ctx.logger.error(error.message, { error });
            const tripDetailsErrSyncMsg: TMCSpotnanaTripDetailsSyncSQSErrorDLQMsg = {
              error,
              tripID: tripResp.tripId,
              orgID: org?.ID,
              externalOrgID: org?.partnerFields?.spotnana?.orgID,
            };
            // Send a log of this issue to the DLQ for manual examination
            await ctx.params?.TMCTripDetailsSyncDLQClient.send(
              tripDetailsErrSyncMsg,
              tripResp.tripId,
            );
          }
          await Utils.wait(200);
        }
      } else {
        const msg = `No org trips were found for ${orgID} with the Spotnana orgID: ${org.partnerFields?.spotnana?.orgID} since the last sync on ${lastSyncDateTime}`;
        ctx.logger.verbose(msg);
      }
    }

    if (canUpdateSyncDateTime) {
      const newDate = new Date().toISOString();
      const operation: Operation[] = [{ op: "replace", path: "/lastSyncDateTime", value: newDate }];
      await TMCLastSync.patchMongoLastSync({
        ctx,
        orgID,
        tmcName,
        entityType: EntityType.trips,
        operations: operation,
      });

      ctx.logger.verbose(`Updated lastSyncDateTime for ${tmcName} in ${orgID} to ${newDate}`);
    }

    ctx.logger.verbose(`Finished syncing trips for ${orgID}`);
    // always report success so no one else attempt to process
    return ApiResponse.noContent();
  }

  static async getTMCTripDetails({
    ctx,
    TMCClient,
    tripID,
    org,
  }: {
    TMCClient;
    ctx: IContext;
    org: IOrganization | null;
    tripID: string;
  }): Promise<TripDetailsResponse> {
    try {
      return await TMCClient.getTrip(tripID);
    } catch (err) {
      const errMsg = `Spotnana API error. Can't get trip details for ${tripID} from org ${org?.ID}`;
      ctx.logger.error(errMsg, { error: err });
      throw err;
    }
  }

  static getPnrBookingType(pnr: Pnr, ctx?: IContext): BookingType | null {
    const pnDetails = pnr.pnrDetails;
    // Spotnana assures us there is only one data type per PNR, but we should check/log for outliers
    const hasAir = !_.isEmpty(pnDetails?.airPnr);
    const hasHotel = !_.isEmpty(pnDetails?.hotelPnr);
    const hasCar = !_.isEmpty(pnDetails?.carPnr);
    // TODO https://centerid.atlassian.net/browse/TRAV-1274
    // const hasRail = !_.isEmpty(pnDetails?.railPnr);
    // const hasMisc = !_.isEmpty(pnDetails?.miscPnr);
    // const hasLimo = !_.isEmpty(pnDetails?.limoPnr);
    if (_.sum([hasAir, hasHotel, hasCar]) > 1) {
      // This will ensure that the error shows up in Sentry so we don't miss it in the logs.
      const error = new Error("Spotnana Pnr should not have multiple types of data");
      const errDetails = {
        pnrID: pnr.pnrId,
        hasAir,
        hasHotel,
        hasCar,
      };
      Trace.exception(error, { extra: errDetails });
      if (ctx) {
        ctx?.logger.error(String(error), { error, ...errDetails });
      }
    }

    // Now we can get on to the business of returning the type. If there *was* a problem
    // with multiple types of data, just select the most likely type.
    switch (true) {
      case hasAir:
        return BookingType.airfare;
      case hasHotel:
        return BookingType.hotel;
      case hasCar:
        return BookingType.vehicleRental;
      // case hasRail:
      // 	return BookingType.rail;
    }
    return null;
  }

  /**
   * Split a PNR into a PNR per traveler
   * Simply return [pnrInfo] in case of a single traveler
   * @param ctx
   * @param pnrInfo
   * @returns
   */
  public static splitPnrByTraveler(ctx: IContext, pnrInfo: Pnr): Pnr[] {
    const bookingType = TMCTrips.getPnrBookingType(pnrInfo);
    // We only want to split airfare bookings (which will trigger individual expenses)
    // TODO Don't split if Spotnana is the merchant https://centerid.atlassian.net/browse/TRAV-1233

    switch (bookingType) {
      case BookingType.airfare:
        return TMCTrips.splitAirPnrByTraveler(ctx, pnrInfo);
      //   case BookingType.vehicleRental:
      //   case BookingType.hotel:
      default:
        // we only need to warn if multi-traveler.
        if (pnrInfo?.travelerDetails?.length > 1) {
          // Log/trace this unexpected scenario that we will want to research and address.
          const errMsg = `Unexpected multiple travelers found in ${bookingType} PNR ${pnrInfo.pnrId}`;
          const errDetails = { travelerDetails: pnrInfo.travelerDetails };
          Trace.exception(new Error(errMsg), { extra: errDetails, level: "warning" });
          ctx.logger.warn(errMsg, errDetails);
        }
        return [pnrInfo];
    }
  }

  private static splitAirPnrByTraveler(ctx: IContext, pnrInfo: Pnr): Pnr[] {
    ctx.logger.info(`Multiple travelers found in air PNR ${pnrInfo.pnrId}`, {
      travelerIds: pnrInfo?.travelerDetails?.map((e) => e.travelerId),
    });
    ctx.logger.verbose(`The travelers for the air PNR ${pnrInfo.pnrId} are:`, {
      travelerDetails: pnrInfo.travelerDetails,
    });

    const numPax = _.get(pnrInfo, AirPNRDataMap.paxInfos, []).length;
    const numTickets = _.get(pnrInfo, AirPNRDataMap.ticketInfo, []).length;
    const numTravelers = (pnrInfo?.travelerDetails, []).length;

    if (numPax !== numTickets && numPax !== numTravelers) {
      // Assume that Spotnana will always send these arrays to have an equal # of items; but report error if that's not the case
      ctx.logger.warn("PNR has unusual number of pax, tickets and travelers", {
        numPax,
        numTickets,
        numTravelers,
        pnrID: pnrInfo.pnrId,
      });
    }

    // Officially, there should only be 1 traveler per PNR, but if PNR was created by Spotnana's customer service via phone, we can have < 1
    // Note: we don't split the paxInfo array because there's no way to map it to the traveler for now (unless we use age (ADULT vs CHILDREN)); we assume all travelers are adults
    const splitPnrs: Pnr[] = [];
    for (const travelerDetail of pnrInfo.travelerDetails) {
      const copy = _.cloneDeep(pnrInfo);
      const { travelerId } = travelerDetail;
      // We only need the current traveler
      copy.travelerDetails = [travelerDetail];
      const ticketInfos = _.get(copy, AirPNRDataMap.ticketInfo, []);
      const travelersTickets = ticketInfos.filter((ticket) => ticket.travelerId === travelerId);

      // Now we need to figure out if we need to split further by ticket
      if (travelersTickets.length > 1) {
        // Expenses on our end *should* be one ticketNumber per expense, so let's
        // also split the PNR by ticketNumber to get that 1:1 correlation.
        ctx.logger.warn("multiple tickets found for traveler", {
          pnrID: pnrInfo.pnrId,
          travelerID: travelerId,
        });
        for (const ticketInfo of travelersTickets) {
          // We'll need a second copy here, just for this one ticket
          const ticketCopy = _.cloneDeep(copy);
          _.set(ticketCopy, "pnrDetails.airPnr.ticketInfos", [ticketInfo]);
          splitPnrs.push(ticketCopy);
        }
      } else {
        if (travelersTickets.length === 0) {
          // Newly-created PNRs that have not yet been charged will not contain ticket
          // info. Since we use this for dedup and identifying separate expenses created
          // for multi-ticket purchases, we should skip this PNR update and wait for a
          // future one that has ticketInfo. See CV3-23445 and CV3-23497 for history.
          ctx.logger.info("Skipping PNR with no tickets found", {
            pnrID: pnrInfo.pnrId,
            travelerID: travelerId,
          });
          continue;
        }
        // filter out only our tickets
        _.set(copy, "pnrDetails.airPnr.ticketInfos", travelersTickets);
        splitPnrs.push(copy);
      }
    }

    if (splitPnrs.length > 0) {
      for (const pnr of splitPnrs) {
        // strip out all travelerDetails except the current individual
        TMCTrips.removeUnrelatedAirfareInfo(pnr);
      }
    }

    return splitPnrs;
  }

  private static async enqueueTripDetailsForMatching({
    ctx,
    pnrInfo,
    org,
    lastSyncDateTime,
    tripID,
    pnrIdx,
    numPnrs,
  }: {
    ctx: IContext;
    lastSyncDateTime: string;
    numPnrs: number;
    org: IOrganization;
    pnrIdx: number;
    pnrInfo: Pnr;
    tripID: string;
  }): Promise<void> {
    const actualTotalAmount = SpotnanaPnrHandler.getAllPossibleAmounts(pnrInfo, ctx).amount;
    const pnrByTraveler = TMCTrips.splitPnrByTraveler(ctx, pnrInfo);
    let travelerIdx = 0;
    for (const pnr of pnrByTraveler) {
      travelerIdx += 1;
      // enqueue to be matched to a booking
      const tripDetailsSyncMsg: TMCSpotnanaTripDetailsSyncSQSMsg = {
        orgID: org.ID,
        pnrInfo: pnr,
        lastSyncDateTime,
        tmcName: TMCName.spotnana,
        entityType: TMCTrips.entityType,
        // @ts-expect-error TS18048
        externalOrgID: org.partnerFields.spotnana.orgID,
        actualTotalAmount,
        tripID,
      };
      try {
        await ctx.params?.TMCTripDetailsSyncClient.send(tripDetailsSyncMsg, pnrInfo.pnrId);
        ctx.logger.verbose(
          `Sent SQS pnrID of ${pnrInfo.pnrId} (${pnrIdx} of ${numPnrs}) traveler: ${travelerIdx}`,
        );
      } catch (err) {
        try {
          const error = new CIDError(
            `Error enqueuing the trip ${tripID} (${pnrIdx} of ${numPnrs}) traveler: ${travelerIdx}`,
            { cause: err, details: { tripID, pnrIdx, numPnrs, travelerIdx, tripDetailsSyncMsg } },
          );
          ctx.logger.error(error.message, { error });
          const tripDetailsErrSyncMsg: TMCSpotnanaTripDetailsSyncSQSErrorDLQMsg = {
            error,
            tripID,
            orgID: org.ID,
          };
          await ctx.params?.TMCTripDetailsSyncDLQClient.send(tripDetailsErrSyncMsg, tripID);
        } catch (e) {
          ctx.logger.error("Error enqueuing the trip details to DLQ", { error: e });
          Trace.exception(e);
        }
      }
    }
  }

  private static removeUnrelatedAirfareInfo(mutablePnr: Pnr): Pnr {
    // Scan the PNR for important ID values so we can filter out data that does not match.
    // This function should only be called after establishing a single per-traveler ticketInfos[]
    // but it doesn't hurt (much) to assume this could be any number of travelers/flights/legs.
    const travelerIDs = new Set<string>();
    const flightIDs = new Set<string>();
    const legIDs = new Set<string>();
    for (const ticket of mutablePnr.pnrDetails?.airPnr?.ticketInfos || []) {
      travelerIDs.add(ticket.travelerId);
      for (const coupon of ticket.flightCoupons || []) {
        // Leg and flight id should be unique across the whole PNR
        if (coupon.flightId) flightIDs.add(coupon.flightId);
        if (coupon.legId) legIDs.add(coupon.legId);
      }
    }

    // Filter each flight leg and its flights against the coupons (tickets) for this traveler.
    const filteredLegs: FlightLeg[] = [];
    for (const leg of mutablePnr.pnrDetails?.airPnr?.itineraryInfo?.legs || []) {
      if (legIDs.has(leg.legId)) {
        const flights = leg.flights || [];
        for (const flight of flights) {
          if (flightIDs.has(flight.flightId)) {
            const seats = flight.seats || [];
            flight.seats = seats.filter((seat) => travelerIDs.has(seat.travelerId));
          }
        }
        filteredLegs.push(leg);
      }
    }
    _.set(mutablePnr, "pnrDetails.airPnr.itineraryInfo.legs", filteredLegs);

    return mutablePnr;
  }

  public static async getReceipt(ctx: IContext, booking: IBooking): Promise<string> {
    const tmcName = TMCName.spotnana;
    const orgID = booking?.orgID;
    const org: IOrganization = await Organizations.getOrganization(ctx.user.orgID, ctx).catch(
      (err) => {
        const message = `Error in getting org data: ${orgID}`;
        ctx.logger.error(message, err);
        throw ApiResponse.serverError(message);
      },
    );
    const TMCClient = BaseTMC.createTMCClient(ctx, tmcName, org);
    // @ts-expect-error TS2345
    return TMCClient.getReceipt(booking?.tmc?.tripID, booking?.tmc?.bookingID);
  }

  public static async getAndProcessTripDirectlyFromTMC(
    ctx: IContext,
    tmcName: TMCName,
    tripID: string,
    // @ts-expect-error TS2366
  ): Promise<IApiResponse> {
    // @ts-expect-error TS2345
    const TMCClient = BaseTMC.createTMCClient(ctx, tmcName, null);
    const trip = await TMCTrips.getTMCTripDetails({ ctx, TMCClient, tripID, org: null });

    if (trip?.pnrs?.length) {
      for (const pnrInfo of trip.pnrs) {
        if (!_.isEmpty(pnrInfo)) {
          let response: IApiResponse = ApiResponse.noContent(); // Default to no-content

          // Skip this PNR if it hasn't been paid for yet.
          const { bookingStatus, pnrId } = pnrInfo;
          if (UnpurchasedSpotnanaBookingStatus.has(bookingStatus)) {
            ctx.logger.info("Spotnana Booking is not ready for processing", {
              pnrID: pnrId,
              bookingStatus,
              where: "getAndProcessTripDirectlyFromTMC",
            });
            continue;
          }

          // Let's try to split this up by traveler, just in case this is a synthetic PNR that
          // didn't go through the usual queue process.
          const pnrByTraveler = TMCTrips.splitPnrByTraveler(ctx, pnrInfo);
          for (const pnr of pnrByTraveler) {
            const body: TMCSpotnanaTripDetailsSyncSQSMsg = {
              tmcName: TMCName.spotnana,
              // @ts-expect-error TS2322
              orgID: null,
              tripID,
              pnrInfo: pnr,
              entityType: TMCTrips.entityType,
              // @ts-expect-error TS2322
              externalOrgID: null,
              // @ts-expect-error TS2322
              lastSyncDateTime: null,
              // @ts-expect-error TS2322
              actualTotalAmount: null,
            };
            // We should only ever have a single traveler-PNR outside of testing, so it should
            // be safe to just return the last response we got (or noContent if none).
            response = await BookingMatcher.matchSpotnanaBooking(ctx, body);
          }
          // We should only ever have a single traveler-PNR outside of testing, so it should
          // be safe to just return the last response we got (or noContent if none).
          return response;
        }
      }
    } else {
      ctx.logger.warn(`No PNR records found for ${tripID}`, trip);
    }
  }
}
