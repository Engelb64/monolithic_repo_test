import _ from "lodash";
import type { Document, Filter } from "mongodb";
import sift from "sift";

import {
  Airlines,
  AirPNRDataMap,
  BookingDataSource,
  BookingType,
  Organizations,
  type IBookingMatchResult,
  type IBookingMatchResults,
  type IBookingSourceID,
} from "@core/center-sdk";
import {
  ApiResponse,
  CIDError,
  FeatureTogglesV2,
  Time,
  type IApiResponse,
  type IContext,
} from "@core/common";
import { Trace } from "@core/logger";
import { stringifyMongo, toMongoUUID } from "@core/mongo";
import { PnrBookingStatusEnum, SpotnanaPnrHandler, type Pnr } from "@core/tmcs";

import { Booking } from "./Booking";
import { BookingProjector, type BookingEventType } from "./BookingProjector";
import {
  BookingSource,
  BookingSourceEventType,
  SpotnanaBookingSource,
  SUPPORTED_TYPES,
} from "./bookingSource";
import type { IAutomationTolerancesConfig } from "./interfaces/IConfig";
import { BookingTransformer, MongoBooking } from "./MongoBooking";
import {
  MongoBookingSource,
  type IBookingSourceEventsToAdd,
  type IFindBookingSourcesParams,
} from "./MongoBookingSource";
import { identifySpenderCards } from "./SpenderMatcher";
import { TMCOrganizations } from "./TMCOrganizations";
import { TMCReceipt } from "./TMCReceipt";
import type { TMCSpotnanaTripDetailsSyncSQSMsg } from "./Types";
import { getNormalizedCardsForOrg } from "./Utils";

type IFindMatchesResult = {
  // expect this to be float with 1 == 100% confidence
  confidence: number;
  matches: Booking[];
};

/**
 * Tolerances in a genericized format useful to BookingMatching
 */
type ParsedTolerances = [
  {
    startDateTolerance: { days: number };
    transactionDateTolerance: { days: number };
    endDateTolerance?: { days: number }; // not present for airfare
  } | null,
  { percentageAmount: number } | null,
];

/** Good Enough Results should always be less than 100% */
const MAX_LOW_CONFIDENCE_SCORE = 0.8;

/** Unsettled Expenses should always be less than settled ones */
const NOT_SETTLED_ADJUSTMENT_AMOUNT = 0.05;

/** A single match that fails to match bidirectionally should be significantly less than "good enough" */
const MIN_GOOD_ENOUGH_AUTOMATCH = MAX_LOW_CONFIDENCE_SCORE - 2 * NOT_SETTLED_ADJUSTMENT_AMOUNT;

/** A single match that fails to match bidirectionally should be significantly less than "good enough" */
const NOT_BIDIRECTIONAL_ADJUSTMENT_AMOUNT = 0.25;

/** CV3-23833 The following statuses indicate that a booking has not yet been purchased and can be ignored (for now). */
export const UnpurchasedSpotnanaBookingStatus = new Set([
  PnrBookingStatusEnum.PENDING,
  PnrBookingStatusEnum.UNKNOWN,
  // I hope these are not possible but it doesn't hurt to include them:
  null,
  undefined,
  "",
]);

/**
 * Class used to match bookings
 */
export class BookingMatcher {
  private mongo: MongoBooking;
  private mongoSource: MongoBookingSource;
  private tolerances: IAutomationTolerancesConfig;

  /**
   * Create a BookingMatcher, optionally injecting dependencies
   * @param {IContext} ctx - Context
   * @param {MongoBooking} [mongo] - optionally provide instance of MongoBooking to use
   * @param {MongoBookingSource} [mongoSource] - optionally provide instance of MongoBookingSource to use
   * @param {IAutomationTolerancesConfig} [tolerances] - optionally seed with tolerances
   */
  constructor(
    private ctx: IContext,
    mongo?: MongoBooking,
    mongoSource?: MongoBookingSource,
    tolerances?: IAutomationTolerancesConfig,
  ) {
    this.ctx = ctx;
    this.mongo = mongo || new MongoBooking(ctx);
    this.mongoSource = mongoSource || new MongoBookingSource(ctx);
    // @ts-expect-error TS2322
    this.tolerances = tolerances;
  }

  /**
   * Match incoming Spotnana messages with previously seen instances, or create new Booking
   * @param {IContext} ctx
   * @param {TMCSpotnanaTripDetailsSyncSQSMsg} body - message from Spotnana to be parsed and matched
   * @returns {Promise<ApiResponse>}
   */
  static async matchSpotnanaBooking(
    ctx: IContext,
    body: TMCSpotnanaTripDetailsSyncSQSMsg,
  ): Promise<IApiResponse> {
    const pnrInfo = body.pnrInfo ?? null;
    const bookingType = SpotnanaBookingSource.getBookingType(ctx, body);
    if (!bookingType || !SUPPORTED_TYPES.includes(bookingType)) {
      ctx.logger.warn(`Skipping Spotnana ${bookingType} Booking pnrInfo`, { pnrInfo });
      return ApiResponse.noContent();
    }
    ctx.logger.info(`Matching Spotnana ${bookingType} Booking pnrInfo`, { pnrInfo });

    const mongoSource = new MongoBookingSource(ctx);
    const mongo = new MongoBooking(ctx);
    let eventType: BookingEventType = "updated";
    let booking: Booking | null = null;

    const pnrID = pnrInfo?.pnrId;
    if (!pnrInfo || _.isEmpty(pnrID)) {
      ctx.logger.warn("Spotnana Booking pnrId is empty", { pnrInfo });
      return ApiResponse.notFound();
    }

    // There is no point trying to match this if we don't yet have a ticket number. See CV3-23497 for history.
    const ticketNumber = _.get(pnrInfo, AirPNRDataMap.ticketNumber);
    if (bookingType === BookingType.airfare && !ticketNumber) {
      return ApiResponse.noContent();
    }

    // Skip this PNR if it hasn't been paid for yet. There is a similar check in `TMCTrips.getAndProcessTripDirectlyFromTMC`
    // but we want to ensure this check still happens when processing webhook notifications.
    const { bookingStatus, pnrVersion } = pnrInfo;
    if (UnpurchasedSpotnanaBookingStatus.has(bookingStatus)) {
      ctx.logger.info("Spotnana Booking is not ready for processing", {
        pnrID,
        bookingStatus,
        where: "matchSpotnanaBooking",
      });
      return ApiResponse.noContent();
    }

    const isMultiEntityEnabled = await FeatureTogglesV2.orgHasToggle(
      ctx.user.orgID,
      "multiEntity",
      ctx,
    );

    // Look up booker's userID to add more data to match booking.
    const booker = await SpotnanaPnrHandler.getBooker(ctx, pnrInfo, isMultiEntityEnabled);
    // TODO FS-293: Stop relying on the existence of the booker orgID to determine booking validity. There are
    // legitimate situations where we fail to identify the booker but the booking is still valid (e.g. booking
    // placed over the phone using a central payment method that does not belong to the traveler).
    if (!booker?.ID || !booker?.orgID) {
      const warningTxt = "Unrecognized booker for Spotnana Booking";
      ctx.logger.warn(warningTxt, { pnrInfo });
      Trace.research(warningTxt, "CV3-24830", { research: { pnrID } });
      return ApiResponse.notFound();
    } else {
      ctx.logger.info("Found booker for Spotnana Booking", { bookerID: booker.ID });
    }
    const bookerUserID = booker.ID;

    // TODO: https://centerid.atlassian.net/browse/FS-293 Stop relying in the booker's orgID to set the context
    // for the booking itself. Grab the legal entity id from the PNR and correlate that back to an org in our
    // system. Place this check and the identifySpenderCard call above the booker lookup.
    ctx.user.orgID = booker.orgID;

    // Try to find the Center spender userID and cardID used to pay for this booking
    const { cardID, spenderUserID: spenderID } = await BookingMatcher.identifySpenderCard({
      ctx,
      bookerUserID: booker.ID,
      pnrInfo,
    });

    if (!spenderID) {
      // OOP case
      const warningTxt = "Card is not found in the org, defaulting spender to the booker";
      ctx.logger.warn(warningTxt, { pnrInfo });
    }
    const spenderUserID = spenderID ?? bookerUserID;

    // Look up traveler's userID to add more data to match booking
    // Be aware that this is ok to be null, e.g. unrecognized guest traveler.
    const traveler = await SpotnanaPnrHandler.getTraveler(
      ctx,
      pnrInfo,
      booker,
      isMultiEntityEnabled,
    );
    // First, see if we already have a source for this user/pnr
    const sourceQuery: IFindBookingSourcesParams = {
      sourceName: BookingDataSource.spotnana,
      spotnana: {
        pnrID,
        travelerEmail: traveler?.loginID,
        bookerEmail: booker.loginID,
      },
      spenderUserID,
      userID: traveler?.ID,
      // for airfare type, we need an extra filter because pnrID is not unique in BookingSources / Booking
      ticketNumber: bookingType === BookingType.airfare ? ticketNumber : undefined,
    };

    const sourceMatches = await mongoSource.findBookingSources(sourceQuery);
    let spotnanaSource: SpotnanaBookingSource;

    // Use a transaction to ensure we don't end up with an orphaned BookingSource
    // that would prevent it from being matched/consolidated with other sources.
    await mongoSource.withTransaction(async () => {
      let isCreate = false;

      if (_.isEmpty(sourceMatches)) {
        isCreate = true;
        spotnanaSource = SpotnanaBookingSource.create({
          type: bookingType,
          orgID: ctx.user.orgID,
          expenseID: undefined,
          spenderUserID,
          bookerUserID,
          userID: traveler?.ID,
        });
        ctx.logger.verbose("Create new SpotnanaBookingSource", { spotnanaSource });
      } else if (sourceMatches.length === 1) {
        if (sourceMatches[0]) {
          spotnanaSource = BookingSource.asSpotnanaBookingSource(sourceMatches[0]);
          ctx.logger.verbose("Found existing SpotnanaBookingSource", { spotnanaSource });
          // Spotnana provides a data version number so we can ensure that we're not
          // processing an old version of data (e.g. stuck in the queue, queue processed
          // out of order). We still want to re-process identical versions (in case
          // we're recovering from a crash), but just return ok() and ignore old data.
          const dbPnrVersion = spotnanaSource.spotnana?.pnrInfo?.pnrVersion || 0;
          const evtPnrVersion: number = pnrVersion || 0;
          if (dbPnrVersion > evtPnrVersion) {
            return ApiResponse.noContent();
          }
          // If we already have a source, then we can see if it's already attached to a booking
          booking = await mongo.getBookingBySourceID(spotnanaSource.ID);
          if (!booking) {
            // This error should never happen but we ran into this with CV3-23675 due to MongoDB sync issues.
            const err = new CIDError("No Booking found for Spotnana BookingSource");
            const errDetails = { spotnanaSourceID: spotnanaSource.ID };
            Trace.exception(err, { extra: errDetails });
            ctx.logger.error(err.message, { error: err, ...errDetails });
            throw err;
          }
        } else {
          // This should not happen. There should be no case when sourceMatches == [undefined].
          // TODO: add DataDog trace when that functionality is available
          throw new Error("sourceMatches contains undefined booking source");
        }
      } else {
        // This used to throw an exception that would send this event into the DLQ where it would be
        // difficult to track down amid transient errors, so for now let's trace it so we can more
        // easily debug/handle individual instances.
        // Note: intentionally uses a unique error string to prevent Sentry rolling things up together.
        const errMsg = `Found multiple BookingSource for spotnana pnrID ${pnrID}`;
        const errDetails = { pnrID, sourceQuery: stringifyMongo(sourceQuery) };
        ctx.logger.error(errMsg, errDetails);
        Trace.exception(new Error(errMsg), { extra: errDetails, level: "warning" });
        return ApiResponse.noContent();
      }

      try {
        spotnanaSource = await spotnanaSource.mergeSpotnanaData(ctx, body, cardID);

        // Spender/booker user ID changed?
        if (booker.ID && spotnanaSource.bookerUserID != booker.ID) {
          ctx.logger.info("Changing bookerUserID on SpotnanaBookingSource", {
            sourceID: spotnanaSource.ID,
            oldBookerUserID: spotnanaSource.bookerUserID ?? "",
            newBookerUserID: booker.ID,
          });
          spotnanaSource.bookerUserID = booker.ID;
        }
        if (spenderUserID && spotnanaSource.spenderUserID != spenderUserID) {
          // Is this worthy of detaching from a completed/L2 booking? or can we trust the change-of-ownership query?
          ctx.logger.info("Changing spenderUserID on SpotnanaBookingSource", {
            sourceID: spotnanaSource.ID,
            oldSpenderUserID: spotnanaSource.spenderUserID ?? "",
            newSpenderUserID: spenderUserID,
          });
          spotnanaSource.bookerUserID = booker.ID;
        }

        const written = await mongoSource.upsertBookingSource(spotnanaSource);
        ctx.logger.verbose("Upsert SpotnanaBookingSource", { spotnanaSource: written });
      } catch (error) {
        Trace.exception(error, { extra: { spotnanaSourceID: spotnanaSource.ID } });
        ctx.logger.error("Error upserting SpotnanaBookingSource", { error, spotnanaSource });
        throw error;
      }

      // If we don't have a booking, let's create one to enable further matching
      if (_.isEmpty(booking)) {
        try {
          // No booking found. Let's create one
          ctx.logger.info("Create new spotnana booking for source", {
            spotnanaSource: JSON.stringify(spotnanaSource),
            sourceID: spotnanaSource.ID,
          });
          booking = Booking.createFromSource(spotnanaSource);
          booking = await mongo.createBooking(booking);
          eventType = "created";
        } catch (error) {
          Trace.exception(error, { extra: { spotnanaSourceID: spotnanaSource.ID } });
          ctx.logger.error("Error creating booking from Spotnana data", {
            error: CIDError.exposeErrorProperties(error),
            spotnanaSourceID: spotnanaSource.ID,
          });
          throw error;
        }
      }

      // Make sure we provide an audit-trail event for newly-created source records
      const sourceEvents: IBookingSourceEventsToAdd = [];
      if (isCreate) {
        sourceEvents.push({
          sourceID: spotnanaSource.ID,
          event: BookingSource.constructEvent(BookingSourceEventType.create, {
            note: "TMCSpotnanaTripDetailsSyncSQSMsg",
            bookingID: booking.ID,
          }),
        });
      }

      // Ensure the projected booking is up to date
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
    });

    // Logic above should prevent this, but let's keep the linter happy
    if (!booking) {
      throw new CIDError("matchSpotnanaBooking failed to load/create a booking");
    }

    // This contains its own transaction, so we need to run it outside of the transaction above.
    await BookingMatcher.matchAndSave({ ctx, booking, mongo, mongoSource });

    return ApiResponse.noContent();
  }

  /**
   * Attempt to auto match a booking
   * @param {IContext} ctx
   * @param {Booking} booking - Booking we wish to find matches for
   * @param {MongoBooking} [mongo] - optionally provide instance of MongoBooking to use
   * @param {MongoBookingSource} [mongoSource] - optionally provide instance of MongoBookingSource to use
   * @returns {Promise<Booking>} - Consolidated booking if merged, or current booking if not
   */
  static async matchAndSave({
    ctx,
    booking,
    mongo,
    mongoSource,
    ifNoMatchMarkAsExternal,
  }: {
    booking: Booking;
    ctx: IContext;
    ifNoMatchMarkAsExternal?: boolean;
    mongo?: MongoBooking;
    mongoSource?: MongoBookingSource;
  }): Promise<Booking> {
    let mergedBooking = booking;
    let matches: Booking[] = [];
    let confidence: number | undefined = undefined;
    const matcher = new BookingMatcher(ctx, mongo, mongoSource);
    let foundNewMatch = false;
    try {
      const org = await Organizations.getOrganization(mergedBooking.orgID, ctx);
      const tmcName = TMCOrganizations.getTMCNameFromOrg(org);

      if (tmcName && mergedBooking.canMatchOtherBookings()) {
        ctx.logger.info("Attempt to match booking", { bookingID: mergedBooking.ID });

        ({ matches, confidence } = await matcher.findMatches({
          booking: mergedBooking,
          tmcName: mergedBooking?.tmc?.tmcName,
          matchLogNote: "matchAndSave",
        }));
        ctx.logger.info(`${matches.length} matches with confidence were found `, {
          matches,
          confidence,
        });

        if (matches.length > 1) {
          // There's nothing we can do right now for auto-matching if we found multiple possible matches.
          return mergedBooking;
        } else if (matches.length === 1) {
          // If we failed to reach confidence, short-circuit and return early
          if (confidence < MIN_GOOD_ENOUGH_AUTOMATCH) {
            ctx.logger.verbose(
              "Auto-matched booking does not auto-match in the other direction, aborting auto-match",
              {
                left: mergedBooking.ID,
                // @ts-expect-error TS2532
                right: matches[0].ID,
              },
            );
            return mergedBooking;
          }
          matches.unshift(mergedBooking);
          mergedBooking = await matcher.consolidateMatches(matches, confidence);
          foundNewMatch = true;
        } else if (matches.length === 0 && ifNoMatchMarkAsExternal) {
          return await matcher.markExternal(mergedBooking);
        }
      } else if (
        mergedBooking?.tmc?.tmcName &&
        (await matcher.canPromote(mergedBooking, mergedBooking.tmc.tmcName))
      ) {
        mergedBooking = await matcher.promoteToPerfectMatch(
          mergedBooking,
          mergedBooking.tmc.tmcName,
        );
      } else {
        // Ensure matchResults is wiped out if the booking is already matched.
        ctx.logger.info("No need to match booking", { bookingID: mergedBooking.ID });
        if (!_.isEmpty(mergedBooking.matchResults)) {
          mergedBooking.matchResults = null;
        }
      }
    } catch (err) {
      const extra: Record<string, unknown> = { bookingID: mergedBooking.ID, confidence };
      if (matches?.length > 0) {
        // Include some basic info about matches, but avoid any PII.
        extra.matches = matches.map((match) => {
          return { ID: match.ID, sourceIDs: match.sourceIDs };
        });
      }
      Trace.exception(err, { extra });
      throw err;
    }

    // If appropriate, create tmc.receipt event
    if (foundNewMatch) {
      const hasReceiptToggle = await FeatureTogglesV2.orgHasToggle(
        mergedBooking?.orgID,
        "tmc.receipt.spotnana",
        ctx,
      );
      if (hasReceiptToggle) {
        if (!mergedBooking?.expenseID) {
          // Log for metrics about no matched bookings
          ctx.logger.warn("No Match tmc booking", { bookingID: mergedBooking?.ID });
        } else if (mergedBooking?.tmc?.tmcName == BookingDataSource.spotnana) {
          ctx.logger.info("Attach receipt event for autoMatch tmc booking", {
            bookingID: mergedBooking?.ID,
            expenseID: mergedBooking?.expenseID,
          });
          await TMCReceipt.triggerReceiptDownload(mergedBooking, mergedBooking?.orgID, ctx);
        }
      }
    }

    return mergedBooking;
  }

  /**
   * Confirm match in the opposite direction
   * @param {Booking} booking - The original booking we were attempting to match
   * @param {Booking} match - The booking we matched, but want to verify
   * @param {String} tmcName - tmcName for findMatches
   * @returns {boolean} - if we match in the opposite direction
   */
  private async confirmMatch(
    booking: Booking,
    match: Booking,
    tmcName: string,
  ): Promise<{ matchConfirmed: boolean; matchResult?: IBookingMatchResult["reverseMatches"] }> {
    // caller to handle if throws
    const reverseMatch = await this.findMatches({
      booking: match,
      tmcName,
      matchLogNote: "",
      allowReverseMatch: false,
    });
    if (reverseMatch.matches?.length > 0) {
      // Build the matchResult
      const matchResult: IBookingMatchResult["reverseMatches"] = reverseMatch.matches.map((b) => {
        return { bookingID: b.ID, confidence: reverseMatch.confidence };
      });

      // @ts-expect-error TS2532
      if (reverseMatch.matches.length === 1 && reverseMatch.matches[0].ID === booking.ID) {
        return { matchConfirmed: true, matchResult };
      }
    }

    return { matchConfirmed: false };
  }

  /**
   * We are fuzzy searching, so we need to be able to to boost 'closer' matches
   * @param booking - Booking to compare
   * @param matches - Possible matches
   * @returns - sorted matches
   */
  public static sortMatches(booking: Booking, matches: Booking[]): Booking[] {
    const amount = booking.transaction?.amount;
    const { startDate } = booking;
    return matches.sort((a, b) => {
      if (a.transaction?.amount === b.transaction?.amount || _.isNil(amount)) {
        // amounts match (or doesn't exist), so we can sort around it with more dimensions
        if (!startDate) {
          // not enough info to sort
          return 0;
        }

        if (!a.startDate || !b.startDate) {
          // missing a start date, bubble up ones with date
          if (a.startDate) {
            return -1;
          } else if (b.startDate) {
            return 1;
          } else {
            return 0;
          }
        }

        return (
          Math.abs(new Date(startDate).getTime() - new Date(a.startDate).getTime()) -
          Math.abs(new Date(startDate).getTime() - new Date(b.startDate).getTime())
        );
      } else {
        if (_.isNil(a.transaction?.amount) || _.isNil(b.transaction?.amount)) {
          // missing an amount, bubble up ones with amount
          if (!_.isNil(a.transaction?.amount)) {
            return -1;
          } else if (_.isNil(b.transaction?.amount)) {
            return 0;
          } else {
            return 1;
          }
        }
        return Math.abs(amount - a.transaction?.amount) - Math.abs(amount - b.transaction?.amount);
      }
    });
  }

  /**
   * Get the raw tolerance config file
   * @returns {IAutomationTolerancesConfig}
   */
  public async getTolerancesConfig(): Promise<IAutomationTolerancesConfig> {
    if (!this.tolerances) {
      const config = await this.ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: this.ctx.user.orgID },
        },
        "configure-travel-automation-tolerances",
      );
      if (!config) {
        throw new Error("Unable to load automation tolerances config. Value is undefined.");
      }
      this.tolerances = config;
    }
    return this.tolerances;
  }

  public async getIncidentalThresholdAmount(type: BookingType): Promise<number | undefined> {
    const tolerances = await this.getTolerancesConfig();
    return tolerances[type]?.incidentalThresholdAmount as number | undefined;
  }

  /**
   * Get tolerances in a format useful for building queries
   * @param {BookingType} type
   * @returns {ParsedTolerances}
   */
  public async getTolerances(type: BookingType): Promise<ParsedTolerances> {
    const tolerances = await this.getTolerancesConfig();
    const dateFuzziness: ParsedTolerances[0] = {
      startDateTolerance: { days: 1 },
      endDateTolerance: { days: 1 },
      transactionDateTolerance: { days: 1 },
    };
    const amountFuzziness = { percentageAmount: tolerances[type]?.percentageAmount ?? 0 };
    switch (type) {
      case BookingType.airfare:
        if (_.isEmpty(tolerances?.airfare)) {
          this.ctx.logger.warn("Missing airfare tolerance:", { tolerance: tolerances.airfare });
        } else {
          dateFuzziness.transactionDateTolerance.days = tolerances.airfare.transactionDate;
          dateFuzziness.startDateTolerance.days = tolerances.airfare.startDate;
        }
        break;
      case BookingType.vehicleRental:
        if (_.isEmpty(tolerances.vehicleRental)) {
          this.ctx.logger.warn("Missing vehicle tolerance:", {
            tolerance: tolerances.vehicleRental,
          });
        } else {
          dateFuzziness.transactionDateTolerance.days = tolerances.vehicleRental.transactionDate;
          dateFuzziness.startDateTolerance.days = tolerances.vehicleRental.startDate;
          // dateFuzziness.endDateTolerance.days = tolerances.vehicleRental.dropOffDate;
        }
        break;
      case BookingType.hotel:
        if (_.isEmpty(tolerances.hotel)) {
          this.ctx.logger.warn("Missing hotel tolerance:", { tolerance: tolerances.hotel });
        } else {
          dateFuzziness.transactionDateTolerance.days = tolerances.hotel.transactionDate;
          dateFuzziness.startDateTolerance.days = tolerances.hotel.startDate;
          // @ts-expect-error TS18048
          dateFuzziness.endDateTolerance.days = tolerances.hotel.endDate;
        }
        break;
      default:
        break;
    }

    return [dateFuzziness, amountFuzziness];
  }

  /**
   * Adjusts confidence scores of matches based on a variety of criteria, from
   * number of matches to reverse match lookup. Returns the IFindMatchesResult
   * with adjusted confidences, along with an IBookingMatchResults record that
   * should be saved to the booking by the caller.
   *
   * @param booking The desired/primary booking
   * @param matches Bookings that matched our initial query
   * @param matchLogNote - Note to include in the matchResults log
   * @param allowReverseMatch if true, allow calling of recursive confirmMatch method
   * @param isLowConfidenceResults if these matches come from low confidence queries
   * @returns {IFindMatchesResult}
   */
  private async adjustConfidences({
    booking,
    matches: _matches,
    matchLogNote,
    allowReverseMatch,
    isLowConfidenceResults = true,
  }: {
    allowReverseMatch: boolean;
    booking: Booking;
    matchLogNote: string;
    matches: Booking[] | null;
    isLowConfidenceResults?: boolean;
  }): Promise<{ matchResults: IBookingMatchResults; result: IFindMatchesResult }> {
    let matches = _matches && _matches.length > 0 ? _matches : [];

    const result = { matches, confidence: matches.length ? 1 / matches.length : 0 };

    if (!booking.isOOP && !booking.transaction?.isSettled && !matches[0]?.transaction.isSettled) {
      result.confidence -= NOT_SETTLED_ADJUSTMENT_AMOUNT;
    }

    if (result.confidence < 0) {
      result.confidence = 0;
    } else if (isLowConfidenceResults && result.confidence > MAX_LOW_CONFIDENCE_SCORE) {
      // adjust down, we should never lock low confidence results
      result.confidence = MAX_LOW_CONFIDENCE_SCORE;
    }

    let reverseMatchResult: IBookingMatchResult["reverseMatches"];

    if (matches.length === 1 && allowReverseMatch) {
      // If we don't match "right to left", adjust confidence down below the threshold for auto-matching
      // @ts-expect-error TS2345
      const confirmation = await this.confirmMatch(booking, matches[0], booking?.tmc?.tmcName);
      if (!confirmation.matchConfirmed) {
        // There is only one result, so we can safely update just this one value.
        result.confidence = Math.max(
          0,
          Math.min(result.confidence, MIN_GOOD_ENOUGH_AUTOMATCH) -
            NOT_BIDIRECTIONAL_ADJUSTMENT_AMOUNT,
        );
      }
      reverseMatchResult = confirmation.matchResult;
    } else if (matches.length > 1) {
      matches = BookingMatcher.sortMatches(booking, matches);
      // NOTE: once we return non-definitive we will have to modify matchAndSave to account for it
      // currently it tries to consolidate all matches, but it should only consolidate 'best'
      this.ctx.logger.info(`More than one match found for booking ${booking.ID}`, matches);
    }

    // Now that the matches have been sorted, we can add them to the results log
    const matchResults: IBookingMatchResults = {
      timestamp: Time.now(),
      note: matchLogNote,
      matches: matches.map((b) => {
        return { bookingID: b.ID, confidence: result.confidence };
      }),
    };

    if (reverseMatchResult) {
      // Matches were sorted, but there should only ever be one if we have a reverseMatchResult
      // @ts-expect-error TS2532
      matchResults.matches[0].reverseMatches = reverseMatchResult;
    }

    return { result, matchResults };
  }

  /**
   * Builds the default (required) query filter for performing a booking match.
   * @param {Booking} booking - Booking we wish to match
   * @returns {Filter<Document>}
   */
  private getDefaultMatchFilter(booking: Booking): Filter<Document> {
    const filter: Filter<Document> = {
      "_id.ID": { $ne: toMongoUUID(booking.ID) }, // don't match self
      type: booking.type, // FUTURE: revisit if this needs to be in allowedTypes
      spenderUserID: booking.spenderUserID,
      // a booking that is marked un-managed is not eligible for matching
      isUnmanaged: { $in: [null, false] },
      // This is supposed to be the default in cid-mongodb but let's be explicit here in
      // order to not to match deleted bookings. See CV3-23675 for history on this issue.
      _deleted: null,
    };

    // We'll want to filter out bookings that already have the same "first class" sources as
    // the search booking. We already checked canMatchOtherBookings() so there will always
    // be at least one of these.  This makes sense because it would have resolved to same source and augmented in previous steps

    const excludeSources = new Set();
    for (const source of booking.sourceIDs) {
      switch (source.sourceName) {
        case BookingDataSource.level2:
        case BookingDataSource.spotnana:
        case BookingDataSource.user:
          excludeSources.add(source.sourceName);
          break;
      }
    }
    if (excludeSources.size > 0) {
      filter["sourceIDs.sourceName"] = { $nin: [...excludeSources] };
    } else {
      // This should not happen. There should be no case where a booking doesn't have at least one source type.
      const errStr = "could not find any booking source types to exclude from matching";
      const errDetails = {
        bookingID: booking.ID,
        sourceIDs: booking.sourceIDs,
      };
      Trace.exception(new CIDError(errStr, { details: errDetails }));
      this.ctx.logger.error(errStr, errDetails);
    }

    // If this booking has an expenseID, exclude any other matches that also do
    if (booking.expenseID) {
      filter.expenseID = { $eq: null }; // also matches exists=false
    }

    return filter;
  }

  /**
   * Build a filter to find Matches for provided booking
   * @param {Booking} booking - Booking we are building perfect match Filter for
   * @param {ParsedTolerances} tolerances - tolerances to use in building the Filter
   * @param {string} tmcName - tmcName for Filter
   * @returns {Filter<Document>}
   */

  public buildGoodEnoughMatchFilter({
    booking,
    tolerances,
    tmcName,
    shouldCheckForCardLast4,
  }: {
    booking: Booking;
    shouldCheckForCardLast4: boolean;
    tmcName: string;
    tolerances: ParsedTolerances;
  }): Filter<Document> {
    const [dateFuzziness, amountFuzziness] = tolerances;

    // !booking.ID + type + spender +!sameSource +!expenseID Mismatch
    let filter = this.getDefaultMatchFilter(booking);

    // ~amount
    if (_.isNull(booking.transaction?.amount)) {
      // There are supposed to be a checks in findMatches() and canPromote() to prevent this.
      throw new CIDError("null transaction.amount passed into buildGoodEnoughMatchFilter", {
        details: { bookingID: booking.ID },
      });
    }

    // last4
    if (shouldCheckForCardLast4) {
      if (_.isNil(booking.transaction?.cardLast4)) {
        // There are supposed to be a checks in findMatches() and canPromote() to prevent this.
        throw new CIDError(
          "null transaction.cardLast4 passed into buildGoodEnoughMatchFilter with shouldCheckForCardLast4==true",
          { details: { bookingID: booking.ID } },
        );
      }
      filter["transaction.cardLast4"] = booking.transaction.cardLast4;
    }

    // ~bookingDate
    if (
      _.isNil(booking.startDate) ||
      _.isNil(booking.endDate) ||
      _.isNil(booking.transaction?.createdDateTime)
    ) {
      // There are supposed to be a checks in findMatches() and canPromote() to prevent this.
      throw new CIDError("null booking.startDate passed into buildGoodEnoughMatchFilter", {
        details: { bookingID: booking.ID },
      });
    }

    const transactionDate = Time.parseDateTime(booking.transaction.createdDateTime);
    const startDate = Time.parseDateTime(booking.startDate);
    const endDate = Time.parseDateTime(booking.endDate);

    // Firstly, everything should try to match on the transaction time (or best guess for transaction time for TMC bookings)
    const dateFilters: Filter<Document>[] = [
      {
        "transaction.createdDateTime": {
          // @ts-expect-error TS18047
          $gte: transactionDate
            .startOf("day")
            // @ts-expect-error TS18047
            .minus(dateFuzziness.transactionDateTolerance)
            .toJSDate(),
          // @ts-expect-error TS18047
          $lte: transactionDate
            .endOf("day")
            // @ts-expect-error TS18047
            .plus(dateFuzziness.transactionDateTolerance)
            .toJSDate(),
        },
      },
    ];
    // Airfare booking are always pre-paid and do not get any additional date-matching checks.
    // In the long run, this check should be replaced with some sort of "if post-paid" check
    if (booking.type != BookingType.airfare) {
      if (booking.tmc?.hasTMC) {
        // TMC bookings need to match their start (and possibly end) dates against the card transaction date
        dateFilters.push({
          "transaction.createdDateTime": {
            // @ts-expect-error TS18047
            $gte: startDate.startOf("day").minus(dateFuzziness.startDateTolerance).toJSDate(),
            // @ts-expect-error TS18047
            $lte: startDate.endOf("day").plus(dateFuzziness.startDateTolerance).toJSDate(),
          },
        });
        if (booking.type == BookingType.hotel || booking.type == BookingType.vehicleRental) {
          dateFilters.push({
            "transaction.createdDateTime": {
              // @ts-expect-error TS18047
              $gte: endDate.startOf("day").minus(dateFuzziness.endDateTolerance).toJSDate(),
              // @ts-expect-error TS18047
              $lte: endDate.endOf("day").plus(dateFuzziness.endDateTolerance).toJSDate(),
            },
          });
        }
        // } else if (booking.transaction?.hasLevel2) {
        // 		Transaction date seems to be better than trying to match against L2 date data,
        //		so we do not currently have a use case to match L2 date info.
      } else {
        // Expense bookings need to match their transaction date against the start (and possibly end) dates of TMC sources
        dateFilters.push(
          {
            startDate: {
              // @ts-expect-error TS18047
              $gte: transactionDate
                .startOf("day")
                // @ts-expect-error TS18047
                .minus(dateFuzziness.startDateTolerance)
                .toJSDate(),
              // @ts-expect-error TS18047
              $lte: transactionDate.endOf("day").plus(dateFuzziness.startDateTolerance).toJSDate(),
            },
          },
          {
            endDate: {
              // @ts-expect-error TS18047
              $gte: transactionDate.startOf("day").minus(dateFuzziness.endDateTolerance).toJSDate(),
              // @ts-expect-error TS18047
              $lte: transactionDate.endOf("day").plus(dateFuzziness.endDateTolerance).toJSDate(),
            },
          },
        );
      }
    }

    filter["$and"] = filter["$and"] ?? [];
    filter["$and"].push({ $or: dateFilters });

    // CV3-24864: no amount matching for hotel/vehicleRental
    if (![BookingType.hotel, BookingType.vehicleRental].includes(booking.type)) {
      // negatives, too!
      const minusAmount = Math.round(
        // @ts-expect-error TS18048
        booking.transaction.amount - amountFuzziness.percentageAmount * booking.transaction.amount,
      );
      const plusAmount = Math.round(
        // @ts-expect-error TS18048
        booking.transaction.amount + amountFuzziness.percentageAmount * booking.transaction.amount,
      );
      filter["transaction.amount"] = { $gte: minusAmount, $lte: plusAmount };
    }

    // OOP filter
    if (_.isBoolean(booking.isOOP)) {
      // Don't allow mismatched isOOP, but do allow null (through the double negative)
      filter["isOOP"] = { $in: [null, !!booking.isOOP] };

      if (booking.isOOP && !booking.tmc?.hasTMC && !booking.tmc?.tmcName) {
        filter["tmc.hasTMC"] = true;
        filter["tmc.tmcName"] = tmcName?.toLowerCase();
      }
    }

    // merchant
    filter = this.addMerchantMatchCriteria(booking, filter);

    return filter;
  }

  /**
   * Augment (mutate) a Filter with merchant match criteria
   * @param {Booking} booking - Booking we are building match filter for
   * @param {Filter<Document>} filter - Filter we are augmenting
   * @returns {Filter<Document>}
   */
  private addMerchantMatchCriteria(booking: Booking, filter: Filter<Document>): Filter<Document> {
    const orFilter: Document[] = [];
    switch (booking.type) {
      case BookingType.airfare:
        if (booking.airfare?.[0]?.issuingCarrier) {
          const carrierCode = Airlines.normalizeCarrierCode(booking.airfare?.[0]?.issuingCarrier);
          if (carrierCode) {
            orFilter.push({ "airfare.issuingCarrier": carrierCode });
          }
        }
        break;
      case BookingType.vehicleRental:
        // Will be handled outside of the switch.
        break;
      case BookingType.hotel:
        // Will be handled outside of the switch.
        break;
      default:
        // rail, unknown, misc types
        this.ctx.logger.verbose(`Merchant matching not yet implemented for type ${booking.type}`, {
          bookingID: booking.ID,
        });
    }

    if (booking.transaction?.merchantID) {
      orFilter.push({ "transaction.merchantID": toMongoUUID(booking.transaction.merchantID) });
    }

    if (orFilter.length > 0) {
      filter["$and"] = filter["$and"] ?? [];
      filter["$and"].push({ $or: orFilter });
    }

    return filter;
  }

  /**
   * Build the filter used to check if a BookingSource should be changed to be "owned" by a different Booking.
   *
   * TODO: FS-206 "change of ownership" for centralized payment cards for any booking type ... we may need two filters for this.
   */
  private buildOwnershipChangeMatchFilter(
    booking: Booking,
    goodEnoughFilter: Filter<Document>,
  ): Filter<Document> | null {
    // We only allow changing ownership on certain booking types
    if (booking.type !== BookingType.hotel && booking.type !== BookingType.vehicleRental) {
      return null;
    }

    // TODO In the future we will need to look at which TMC the org uses
    const sourceToSteal = BookingDataSource.spotnana;

    const filter = _.cloneDeep(goodEnoughFilter);

    // Remove/replace specific goodEnoughFilter filters that prevent booking ownership change matching
    delete filter.spenderUserID;
    delete filter.userID;
    delete filter.expenseID;
    filter["transaction.cardLast4"] = { $ne: booking.transaction?.cardLast4 };

    // If the booking already has the source (e.g. called by confirmMatch), we want to
    // search to check if this booking has a source can be stolen by another booking.
    if (booking.hasSource(sourceToSteal)) {
      // Can't steal a source from a settled transaction
      if (booking.transaction?.isSettled) {
        return null;
      }
      // Or one without a traveler user
      if (!booking.userID) {
        return null;
      }

      // Look for a booking where spender/traveler match the current traveler
      filter.spenderUserID = booking.userID;
      filter.userID = { $in: [booking.userID, null] };

      // Replace the goodEnoughFilter's $nin check with a specific source type to exclude.
      filter["sourceIDs.sourceName"] = { $ne: sourceToSteal };

      this.ctx.logger.verbose("Ownership change filter, reversed...", {
        bookingID: booking.ID,
        filter,
      });
    } else {
      // Look for a booking paid for by anyone (someone else, or even this user with the original AUTH event on
      // a different idMatchNumber), but with the current booking's spender as the traveler.
      filter.userID = booking.spenderUserID;

      // Replace the goodEnoughFilter's $nin check with a specific source type to find.
      // This should catch TMC and TMC+L1 bookings.
      filter["sourceIDs.sourceName"] = sourceToSteal;

      // Only allow stealing from unsettled expenses (use $ne to also match TMC-only bookings settled=null)
      filter["transaction.isSettled"] = { $ne: true };

      this.ctx.logger.verbose("Ownership change filter...", { bookingID: booking.ID, filter });
    }

    return filter;
  }

  /**
   * Create a new Filter based off an existing filter without mutating existing filter
   * @param {Booking} booking - Booking we are building perfect match query for
   * @param {Filter<Document>} goodEnoughFilter - Existing filter we are basing our
   * @param {ParsedTolerances} tolerances - tolerances to use in building the Filter
   * @returns {Filter<Document> | null} - A perfectMatch filter or null if we don't have enough info to augment
   */
  private buildPerfectMatchFilter(
    booking: Booking,
    goodEnoughFilter: Filter<Document>,
    tolerances: ParsedTolerances,
  ): Filter<Document> {
    if (
      !booking.isOOP &&
      booking.type !== BookingType.hotel &&
      (!booking.startDate || !booking.endDate)
    ) {
      // CV3-24865: hotel will attempt to pefect match based on vendor confirmation number
      // no need to try a pefect match
      // @ts-expect-error TS2322
      return null;
    }

    let filter = _.cloneDeep(goodEnoughFilter);

    let canPerfectMatch: boolean;
    switch (booking.type) {
      case BookingType.airfare:
        canPerfectMatch = this.addAirfareFilters(booking as Booking<BookingType.airfare>, filter);
        break;
      case BookingType.hotel:
        // using vendor confirmation number for perfect match should bypass tolerances, so start fresh
        filter = this.getDefaultMatchFilter(booking);

        canPerfectMatch = this.addHotelFilters(booking as Booking<BookingType.hotel>, filter);
        if (canPerfectMatch) {
          // no further decoration needed
          return filter;
        }
        break;
      case BookingType.rail:
        canPerfectMatch = false; // Not implemented. Don't even try to match yet
        // this.addRailFilters(booking as Booking<BookingType.rail>, filter);
        break;
      case BookingType.vehicleRental:
        canPerfectMatch = this.addVehicleRentalFilters(
          booking as Booking<BookingType.vehicleRental>,
          filter,
        );
        break;
      case BookingType.fee:
      case BookingType.misc:
      case BookingType.none:
      case BookingType.unknown:
        // previously we would bail before we hit this code block, but now we have to explicitly handle
        canPerfectMatch = false;
        break;
      default:
        throw new Error(`Unrecognized booking type: ${booking.type}`);
    }

    if (!canPerfectMatch) {
      // @ts-expect-error TS2322
      return null;
    }

    if (booking.isOOP) {
      return filter;
    }

    const [dateFuzziness] = tolerances;
    const startDateTime = Time.parseDateTime(booking.startDate);
    filter.startDate = {
      // @ts-expect-error TS18047
      $gte: startDateTime.minus(dateFuzziness.startDateTolerance).toJSDate(),
      // @ts-expect-error TS18047
      $lte: startDateTime.plus(dateFuzziness.startDateTolerance).toJSDate(),
    };

    const endDateTime = Time.parseDateTime(booking.endDate);
    filter.endDate = {
      // @ts-expect-error TS18047
      $gte: endDateTime.minus(dateFuzziness.endDateTolerance).toJSDate(),
      // @ts-expect-error TS18047
      $lte: endDateTime.plus(dateFuzziness.endDateTolerance).toJSDate(),
    };

    return filter;
  }

  /**
   * Find Bookings that match this booking
   * @param {Booking} booking - Booking to check for existing matches
   * @param {String} tmcName - tmcName for buildGoodEnoughMatchFilter
   * @param {String} matchLogNote - Note to include in the matchResults log
   * @param {boolean} allowReverseMatch - If true, allow reverse matching during adjustConfidences(). Used to prevent infinite recursion during a reverse match check.
   * @returns {Promise<IFindMatchesResult>}}
   */
  public async findMatches({
    booking,
    tmcName = "",
    matchLogNote = "",
    allowReverseMatch = true,
  }: {
    booking: Booking;
    allowReverseMatch?: boolean;
    matchLogNote?: string;
    tmcName?: string;
  }): Promise<IFindMatchesResult> {
    // We can't (yet) match anything without a spender.
    if (_.isEmpty(booking.spenderUserID)) {
      return { matches: [], confidence: 0 };
    }

    if (booking?.isUnmanaged) {
      // unmanaged bookings aren't eligible for matches
      return { matches: [], confidence: 0 };
    }

    let shouldCheckForCardLast4 = true;
    // do not check for cardLast4 if source only has a user sourceName and booking has no booking.transaction?.cardLast4
    if (
      _.isNull(booking.transaction?.cardLast4) &&
      booking.sourceIDs.length === 1 &&
      // @ts-expect-error TS2532
      booking.sourceIDs[0].sourceName === BookingDataSource.user
    ) {
      shouldCheckForCardLast4 = false;
    }

    // without basic transaction info we can't match anything
    if (
      _.isNull(booking.transaction?.amount) ||
      _.isNull(booking.transaction.createdDateTime) ||
      _.isNull(booking.startDate) ||
      _.isNull(booking.endDate) ||
      (shouldCheckForCardLast4 && _.isNull(booking.transaction?.cardLast4))
    ) {
      return { matches: [], confidence: 0 };
    }

    const tolerances = await this.getTolerances(booking.type);
    // we can do a second pass with good enough if necessary
    const goodEnoughFilter = this.buildGoodEnoughMatchFilter({
      booking,
      tolerances,
      tmcName,
      shouldCheckForCardLast4,
    });
    const ownershipChangeMatchFilter = this.buildOwnershipChangeMatchFilter(
      booking,
      goodEnoughFilter,
    );

    const perfectMatchFilter = this.buildPerfectMatchFilter(booking, goodEnoughFilter, tolerances);
    // Get the wrapper so we can make some raw queries
    const wrapper = await this.mongo.getWrapper();

    // Stringify the filter because it has raw UUID data that clutters cloudwatch
    this.ctx.logger.info("booking match query", {
      filter: stringifyMongo({
        perfect: perfectMatchFilter,
        ownershipChange: ownershipChangeMatchFilter,
        goodEnough: goodEnoughFilter,
      }),
    });

    const [perfect, ownershipChange, goodEnough] = await Promise.all([
      perfectMatchFilter ? wrapper.findArray(perfectMatchFilter) : null,
      ownershipChangeMatchFilter ? wrapper.findArray(ownershipChangeMatchFilter) : null,
      wrapper.findArray(goodEnoughFilter),
    ]);

    // only consider perfect matches if we have, otherwise we can consider lower quality matches
    const useGoodEnoughQuery = !!_.isEmpty(perfect);
    const matchFilter = _.isEmpty(perfect)
      ? _.isEmpty(ownershipChange)
        ? "goodEnough"
        : "ownershipChange"
      : "perfect";

    const matches = _.isEmpty(perfect)
      ? _.isEmpty(ownershipChange)
        ? goodEnough
        : ownershipChange
      : perfect;
    this.ctx.logger.info(
      `match filter lengths, perfect: ${perfect?.length}, ownershipChange: ${ownershipChange?.length}, goodEnough: ${goodEnough?.length}`,
    );
    this.ctx.logger.info(
      `${
        matches?.length ?? 0
      } matches found for booking:${booking?.ID} using ${matchFilter} filter`,
      {
        // goodEnoughFilter: stringifyMongo(goodEnoughFilter),
        bookingIDs: matches?.map((b) => b.ID) ?? [],
      },
    );

    const { result, matchResults } = await this.adjustConfidences({
      booking,
      matches,
      matchLogNote,
      allowReverseMatch,
      isLowConfidenceResults: useGoodEnoughQuery,
    });

    // Log and save the results on the booking (make sure to update the one passed into the method so
    // the updates bubble back to the caller).
    booking.matchResults = matchResults;
    await this.mongo.updateBooking(booking.ID, {
      $set: { matchResults: BookingTransformer.toMongoMatchResults(matchResults) },
    });

    return result;
  }

  /**
   * Augment an airfare booking filter with airfare specific query params
   * @param {Booking} booking - Booking we are building match filters for
   * @param {Filter<Document>} filter - MongoDB filter we are augmenting
   * @returns {boolean} - indicator if there was enough info to agument filter
   */
  private addAirfareFilters(
    booking: Booking<BookingType.airfare>,
    filter: Filter<Document>,
  ): boolean {
    // return early if we must
    if (_.isEmpty(booking.airfare)) {
      if (booking.isOOP && !booking.tmc?.hasTMC && !booking.tmc?.tmcName) {
        filter["transaction.amount"] = booking.transaction.amount;

        const createdDateTime = Time.parseDateTime(booking.transaction.createdDateTime);
        filter["transaction.createdDateTime"] = {
          $gte: createdDateTime!.startOf("day").toJSDate(),
          $lte: createdDateTime!.endOf("day").toJSDate(),
        };
        return true;
      }
      return false;
    }
    // Like it or not, we have to consider bad data with multiple records per booking
    const ticketNumbers = new Set<string>();
    for (const airfare of booking.airfare || []) {
      if (airfare.ticketNumber && !_.isEmpty(airfare.ticketNumber)) {
        ticketNumbers.add(airfare.ticketNumber);
      }
    }

    // Do we have enough information in this booking to actually match anything?
    if (ticketNumbers.size == 0) {
      return false;
    }

    filter["airfare.ticketNumber"] = { $in: [...ticketNumbers] };

    return true;
  }

  /**
   * Augment a hotel booking filter with hotel specific query params
   * @param {Booking} booking - Booking we are building match filters for
   * @param {Filter<Document>} filter - MongoDB filter we are augmenting
   * @returns {boolean} - indicator if there was enough info to agument filter
   */
  private addHotelFilters(booking: Booking<BookingType.hotel>, filter: Filter<Document>): boolean {
    if (!_.isNil(booking.confirmationNumber)) {
      filter["confirmationNumber"] = booking.confirmationNumber;
      return true;
    }
    return false;
  }

  /**
   * Augment an rail booking filter with rail specific query params
   * @param {Booking} booking - Booking we are building match filters for
   * @param {Filter<Document>} filter - MongoDB filter we are augmenting
   * @returns {boolean} - indicator if there was enough info to agument filter
   */
  private addRailFilters(booking: Booking<BookingType.rail>, filter: Filter<Document>): boolean {
    this.ctx.logger.verbose("Call to not-implemented addRailFilters", { booking, filter });
    throw ApiResponse.notImplemented();
  }

  /**
   * Augment an vehicleRental booking filter with vehicleRental specific query params
   * @param {Booking} booking - Booking we are building match filters for
   * @param {Filter<Document>} filter - MongoDB filter we are augmenting
   * @returns {boolean} - indicator if there was enough info to agument filter
   */
  private addVehicleRentalFilters(
    booking: Booking<BookingType.vehicleRental>,
    filter: Filter<Document>,
  ): boolean {
    // return early if we must
    if (_.isEmpty(booking.vehicleRental)) {
      if (booking.isOOP && !booking.tmc?.hasTMC && !booking.tmc?.tmcName) {
        filter["transaction.amount"] = booking.transaction.amount;

        const createdDateTime = Time.parseDateTime(booking.transaction?.createdDateTime);
        filter["transaction.createdDateTime"] = {
          // @ts-expect-error TS18047
          $gte: createdDateTime.startOf("day").toJSDate(),
          // @ts-expect-error TS18047
          $lte: createdDateTime.endOf("day").toJSDate(),
        };
        return true;
      }
      return false;
    }

    // Like it or not, we have to consider bad data with multiple records per booking
    const agreementNumbers = new Set<string>();
    const rentalCompanies = new Set<string>();
    for (const vehicle of booking.vehicleRental || []) {
      if (!_.isEmpty(vehicle.rentalAgreementNumber)) {
        // @ts-expect-error TS2345
        agreementNumbers.add(vehicle.rentalAgreementNumber);
      }
      if (!_.isEmpty(vehicle.rentalCompany)) {
        // TODO CV3-23513 make sure this doesn't interact negatively with merchant search
        // @ts-expect-error TS2345
        rentalCompanies.add(vehicle.rentalCompany);
      }
    }

    // Do we have enough information in this booking to actually match anything?
    if (agreementNumbers.size == 0) {
      return false;
    }
    if (rentalCompanies.size == 0) {
      return false;
    }

    filter["vehicleRental.rentalAgreementNumber"] = { $in: [...agreementNumbers] };
    filter["vehicleRental.rentalCompany"] = { $in: [...rentalCompanies] };

    return true;
  }

  /**
   * Merge matches into a single booking
   * @param {Booking[]} bookings - Bookings to merge (the first in the list should be the booking that triggered the match request)
   * @param {boolean} [locked=false] - is we should lock sources on merge
   * @returns {Promise<Booking>} - merged booking
   */
  private async consolidateMatches(bookings: Booking[], confidence: number): Promise<Booking> {
    // There are a couple break points where we will want to return the booking that triggered
    // the match request. Grab it here because we'll be sorting the whole list in a moment.
    const [firstBooking] = bookings;
    if (!firstBooking) {
      throw new CIDError("Null booking passed to consolidateMatches", { details: { idx: 0 } });
    }

    // Noop sanity check
    if (bookings.length == 1) {
      return firstBooking;
    }

    this.ctx.logger.info("consolidating bookings", { bookingIDs: bookings.map((b) => b.ID) });

    // First, we need to find what will be the "primary" booking.
    // We start by sorting the list with the most recent booking(s) first.
    bookings.sort((a, b) => {
      // @ts-expect-error TS2769
      return new Date(b.createdDateTime).getTime() - new Date(a.createdDateTime).getTime();
    });
    // Start by looking for one with an expenseID (we don't want to break links there), but no
    // TMC source (since the primary booking should be the one receiving/stealing a TMC source).
    let idx = bookings.findIndex((b) => b.expenseID && !b.tmc.hasTMC);
    if (idx == -1) {
      // If that fails, reverse the list so the earliest booking is first.
      bookings.reverse();
      // ... and grab the first one with an expenseID
      idx = bookings.findIndex((b) => b.expenseID);
      // If even that fails, we just want the one with the earliest creation date.
      if (idx == -1) {
        idx = 0;
      }
    }
    const [booking] = bookings.splice(idx, 1);
    if (!booking) {
      throw new CIDError("Null booking passed to consolidateMatches", { details: { idx } });
    }

    // In order to pass this check, it means this function was passed a TMC-only booking and a TMC+expense booking,
    // which should not be allowed by the checks above and the queries that found the data to pass here.
    if (booking.tmc.hasTMC && booking.hasSource(BookingDataSource.level2)) {
      // CV3-22601 is the "booking match" epic, rather than a specific ticket. Hopefully we never see this trace.
      Trace.research(
        "consolidated booking attempt primary already booking has TMC and card sources",
        "CV3-22601",
        {
          firstBookingID: firstBooking.ID,
          foundBookingID: booking.ID,
        },
      );
      return firstBooking;
    }

    await this.mongo.withTransaction(async () => {
      const sourceEvents: IBookingSourceEventsToAdd = [];

      // Ideally there should only be one of these left after splicing out the primary booking above.
      for (const mergeBooking of bookings) {
        // Make sure someone didn't pass in conflicting bookings to be merged. These would
        // be a serious misconfiguration in the queries above, and should block consolidation.
        // This also ensures we don't move any locked sources without maintaining the lock.
        const spotnanaSource = mergeBooking.sourceIDs.find(
          (sourceID) => sourceID.sourceName === BookingDataSource.spotnana,
        );
        // Only allow stealing of spotnana match for hotel and vehicle rental
        // There should only be one original purchase in airfare scenario
        const allowStealingSpotnanaMatch = ((
          checkBooking: Booking,
          checkSpotnanaSource: IBookingSourceID,
        ) => {
          return checkBooking.type === BookingType.hotel ||
            checkBooking.type === BookingType.vehicleRental
            ? !!checkSpotnanaSource && !checkSpotnanaSource.locked
            : false;
          // @ts-expect-error TS2345
        })(booking, spotnanaSource);

        const mismatchedSpender =
          mergeBooking.spenderUserID && mergeBooking.spenderUserID !== booking.spenderUserID;
        if (mismatchedSpender && !allowStealingSpotnanaMatch) {
          throw new CIDError(
            `Attempt to consolidate bookings with mismatched spenderUserID: ${mergeBooking.spenderUserID} != ${booking.spenderUserID}`,
            {
              details: {
                mergeSpenderID: mergeBooking.spenderUserID,
                mergeBookingID: mergeBooking.ID,
                bookingID: booking.ID,
                bookingSpenderID: booking.spenderUserID,
              },
            },
          );
        }

        const mismatchedExpense =
          mergeBooking.expenseID && mergeBooking.expenseID !== booking.expenseID;
        if (mismatchedExpense && !allowStealingSpotnanaMatch) {
          throw new CIDError(
            `Attempt to consolidate bookings with mismatched expenseID: ${mergeBooking.expenseID} != ${booking.expenseID}`,
            {
              details: {
                mergeExpenseID: mergeBooking.expenseID,
                mergeBookingID: mergeBooking.ID,
                bookingID: booking.ID,
                bookingExpenseID: booking.expenseID,
              },
            },
          );
        }

        const stolenMatch = mismatchedExpense || mismatchedSpender;

        const mergeSourceEvents: IBookingSourceEventsToAdd = [];
        const sourceEventNote = mismatchedExpense ? "stolenMatch" : "match";

        // Loop over sourceIDs backwards, so we don't trip over ourselves splicing things out
        const sourceIDsToRemove = new Set<string>();
        for (let i = mergeBooking.sourceIDs.length - 1; i >= 0; i--) {
          const source = mergeBooking.sourceIDs[i];
          if (!source) {
            continue;
          }
          // Locked sources cannot be moved.
          if (source.locked) {
            continue;
          }
          // A booking can only have one of each source
          if (booking.hasSource(source.sourceName)) {
            continue;
          }

          switch (source.sourceName) {
            case BookingDataSource.user:
            case BookingDataSource.level2:
              // These two should have been skipped above.
              Trace.exception(
                new CIDError(
                  `Found ${source.sourceName} Booking source in data that is not locked.`,
                ),
                {
                  extra: {
                    bookingID: mergeBooking.ID,
                    sourceName: source.sourceName,
                    sourceID: source.sourceID.ID,
                  },
                },
              );
              break;
            // Let the rest of the checks fall through and move the source from mergeBooking to booking
            // case BookingDataSource.amadeus:
            // case BookingDataSource.spotnana:
            default:
              // First, detach from mergeBooking
              if (stolenMatch) {
                this.ctx.logger.info(
                  `Stealing match, mergeBooking: ${mergeBooking.ID}, originalBooking: ${booking?.ID}`,
                );
              }
              // We can't use this.mongo.detachSource() here because it will throw an error if there is only one source remaining.
              // Instead, let's splice it out manually. We have to do this outside of the loop so we don't create issues.
              sourceIDsToRemove.add(source.sourceID.ID);

              mergeSourceEvents.push({
                sourceID: source.sourceID.ID,
                event: BookingSource.constructEvent(BookingSourceEventType.detach, {
                  detachType: "mergeTo",
                  note: sourceEventNote,
                  previousBookingID: mergeBooking.ID,
                  bookingID: booking.ID,
                  changeExpense: !!mismatchedExpense,
                  changeSpender: !!mismatchedSpender,
                }),
              });
              // Then, attach to booking
              if (confidence >= 1) {
                source.locked = true;
                if (booking.expenseID) {
                  await this.mongoSource.updateBookingSource(source.sourceID.ID, {
                    $set: { expenseID: toMongoUUID(booking.expenseID) },
                  });
                }
              }
              booking.sourceIDs.push(source);
              sourceEvents.push({
                sourceID: source.sourceID.ID,
                event: BookingSource.constructEvent(BookingSourceEventType.attach, {
                  note: sourceEventNote,
                  bookingID: booking.ID,
                  previousBookingID: mergeBooking.ID,
                  attachType: confidence >= 1 ? "perfect" : "good",
                  attachConfidence: confidence,
                  changeExpense: !!mismatchedExpense,
                  changeSpender: !!mismatchedSpender,
                }),
              });

              break;
          }
        }

        // Now that we're out of the loop, we can filter out the IDs that we've moved to booking.
        mergeBooking.sourceIDs = mergeBooking.sourceIDs.filter(
          (src) => !sourceIDsToRemove.has(src.sourceID.ID),
        );

        // Save the modified mergeBooking to ensure we don't have any unique index conflicts, and
        // that it's re-projected without data from any sources we just detached.
        await BookingProjector.projectAndSave({
          ctx: this.ctx,
          booking: mergeBooking,
          eventType: undefined,
          mongo: this.mongo,
          mongoSource: this.mongoSource,
          forceNotify: false,
          withEvent: true,
          sourceEvents: mergeSourceEvents,
        });

        // We've already cleared out everything that would make this not safe
        // to delete, but let's still check just in case.
        if (mergeBooking.isSafeToDelete()) {
          for (const source of mergeBooking.sourceIDs) {
            await this.mongoSource.deleteBookingSource(
              source.sourceID.ID,
              false,
              `parent booking merged into ${booking.ID}`,
            );
          }
          // Now it's safe to soft delete
          await this.mongo.deleteBooking(mergeBooking.ID, false, `merged into ${booking.ID}`);
        }
      }

      // Wipe out any old unsuccessful match data
      booking.matchResults = undefined;

      // Project and save booking
      await BookingProjector.projectAndSave({
        ctx: this.ctx,
        booking,
        eventType: "updated",
        mongo: this.mongo,
        mongoSource: this.mongoSource,
        forceNotify: false,
        withEvent: true,
        sourceEvents,
      });
    });

    // flush the buffer of events
    await BookingProjector.notifyEventStore(this.ctx);

    return booking;
  }

  public async canPromote(booking: Booking, tmcName: BookingDataSource): Promise<boolean> {
    if (!booking.transaction?.cardLast4 || !booking.transaction?.createdDateTime) {
      // Can't promote without a valid card/transaction.
      return false;
    }

    // This should be covered by the transaction.createdDateTime check above, but addded here as an additional sanity check.
    if (!booking.startDate || !booking.endDate) {
      return false;
    }

    if (!booking.tmc.hasTMC) {
      // No tmc source to promote
      return false;
    }

    if (_.isNull(booking.transaction?.amount)) {
      // Can't promote without a price
      return false;
    }

    if (this.isTMCLocked(booking, tmcName)) {
      // no need to promote
      return false;
    }

    const { expenseBooking, tmcBooking } = await this.splitOutTMCBooking(booking, tmcName);

    // build a perfect match query out of tmcBooking
    const tolerances = await this.getTolerances(tmcBooking.type);
    const goodEnoughFilter = this.buildGoodEnoughMatchFilter({
      booking: tmcBooking,
      tolerances,
      tmcName,
      shouldCheckForCardLast4: true,
    });

    const perfectFilter = this.buildPerfectMatchFilter(tmcBooking, goodEnoughFilter, tolerances);
    if (!perfectFilter) {
      // some types have no perfect match criteria, they shouldn't promote
      return false;
    }

    // transform "expense" booking to look like will in DB so we can use same query...
    const transformer = new BookingTransformer(this.ctx);
    const dbRepresentation = transformer.toMongoDoc(expenseBooking);

    // The perfectFilter includes a "not equal to current ID" for database matching, which
    // we do _not_ want to include here or it will always cause the sift() filter below to fail.
    delete perfectFilter["_id.ID"];

    // compare
    const isPerfectMatch = sift(perfectFilter as any)(dbRepresentation);
    return isPerfectMatch;
  }

  private async promoteToPerfectMatch(
    booking: Booking,
    tmcName: BookingDataSource,
  ): Promise<Booking> {
    // Ensure matchResults is wiped out if we have already matched.
    booking.matchResults = null;

    if (!booking?.tmc?.hasTMC || booking.isUnmanaged) {
      // No tmc source to promote or the booking has been proclaimed an isUnmanaged by the user
      return booking;
    }
    if (this.isTMCLocked(booking, tmcName)) {
      // no work necessary
      return booking;
    }

    let returnBooking = booking;

    // lock source
    await this.mongo.withTransaction(async () => {
      const source = booking.sourceIDs.find((src) => src.sourceName === tmcName);
      // @ts-expect-error TS18048
      source.locked = true;
      if (booking.expenseID) {
        // update the booking source
        // @ts-expect-error TS18048
        await this.mongoSource.updateBookingSource(source.sourceID.ID, {
          $set: { expenseID: toMongoUUID(booking.expenseID) },
        });
      }

      const sourceEvents: IBookingSourceEventsToAdd = [
        {
          // @ts-expect-error TS18048
          sourceID: source.sourceID.ID,
          event: BookingSource.constructEvent(BookingSourceEventType.update, {
            note: `match-promoted:${booking.expenseID}`,
            bookingID: booking.ID,
            attachType: "perfect",
            attachConfidence: 1,
          }),
        },
      ];

      returnBooking = await BookingProjector.projectAndSave({
        ctx: this.ctx,
        booking,
        eventType: "updated",
        mongo: this.mongo,
        mongoSource: this.mongoSource,
        forceNotify: false,
        withEvent: true,
        sourceEvents,
      });
    });

    return returnBooking;
  }

  private async markExternal(booking: Booking): Promise<Booking> {
    // defensive check
    if (booking?.tmc?.hasTMC || booking.isUnmanaged) {
      this.ctx.logger.verbose(
        `Booking hasTMC: ${booking?.tmc?.hasTMC}, and isUnmanaged: ${booking.isUnmanaged}`,
      );
      return booking;
    }
    this.ctx.logger.info("ifNoMatchMarkAsExternal is true, booking is now isUnmanaged", {
      bookingID: booking.ID,
    });
    booking.matchResults = null;
    booking.isUnmanaged = true;

    let returnBooking = booking;

    await this.mongo.withTransaction(async () => {
      const source = booking.getSource(BookingDataSource.level2);
      if (booking.expenseID) {
        // update the booking source
        // @ts-expect-error TS18047
        await this.mongoSource.updateBookingSource(source.sourceID.ID, {
          $set: { isUnmanaged: true },
        });
      }

      const sourceEvents: IBookingSourceEventsToAdd = [
        {
          // @ts-expect-error TS18047
          sourceID: source.sourceID.ID,
          event: BookingSource.constructEvent(BookingSourceEventType.update, {
            note: "marked-external",
            bookingID: booking.ID,
            // we didn't really attach any booking info, so we don't need to set attachType & attachConfidence
          }),
        },
      ];

      returnBooking = await BookingProjector.projectAndSave({
        ctx: this.ctx,
        booking,
        eventType: "updated",
        mongo: this.mongo,
        mongoSource: this.mongoSource,
        forceNotify: true,
        withEvent: true,
        sourceEvents,
      });
    });

    return returnBooking;
  }

  private isTMCLocked(booking: Booking, tmcName: BookingDataSource): boolean {
    const tmcSource = booking.sourceIDs.find((source) => source.sourceName === tmcName);
    return !!tmcSource?.locked;
  }

  private async splitOutTMCBooking(
    booking: Booking,
    tmcName: BookingDataSource,
  ): Promise<{ expenseBooking: Booking; tmcBooking: Booking }> {
    const [tmcSources, otherSources] = booking.sourceIDs.reduce(
      (acc, source) => {
        if (source.sourceName === tmcName) {
          // @ts-expect-error TS2322
          acc[0] = [source];
        } else {
          // @ts-expect-error TS2345
          acc[1].push(source);
        }
        return acc;
      },
      [null, []],
    );
    if (_.isEmpty(tmcSources) || _.isEmpty(otherSources)) {
      // we shouldn't get here, but if we did throw
      throw new Error("Booking not splitable");
    }
    // split booking into two bookings, one with just the spotnana source, one with everything else
    let expenseBooking = structuredClone(booking);
    let tmcBooking = structuredClone(booking);
    expenseBooking.sourceIDs = otherSources;
    // @ts-expect-error TS2322
    tmcBooking.sourceIDs = tmcSources;

    // @ts-expect-error TS2322
    expenseBooking = await BookingProjector.project(expenseBooking, this.mongoSource);
    // @ts-expect-error TS2322
    tmcBooking = await BookingProjector.project(tmcBooking, this.mongoSource);

    return { tmcBooking, expenseBooking };
  }

  /**
   * Wrapper around identifySpenderCards that gathers the necessary input data.
   * Note: this method should be private, but needs to be public in order to be mocked.
   */
  static async identifySpenderCard({
    ctx,
    pnrInfo,
    bookerUserID,
  }: {
    ctx: IContext;
    pnrInfo: Pnr;
    bookerUserID?: string | undefined;
  }): Promise<{ cardID: string | undefined; spenderUserID: string | undefined }> {
    const bookerInfo = SpotnanaPnrHandler.getConsolidatedBookerInfo(pnrInfo);
    const travelerInfo = SpotnanaPnrHandler.getConsolidatedTravelerInfo(pnrInfo);
    const paymentInfos = SpotnanaPnrHandler.getConsolidatedPaymentInfos(pnrInfo);
    const orgCards = await getNormalizedCardsForOrg(ctx, ctx.user.orgID);
    const spenderCards = identifySpenderCards({
      bookerInfo,
      bookerUserID,
      travelerInfo,
      paymentInfos,
      orgCards,
    });
    return { cardID: spenderCards?.[0]?.ID, spenderUserID: spenderCards?.[0]?.cardholderID };
  }
}
