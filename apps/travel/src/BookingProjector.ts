import * as _ from "lodash";

import {
  Airlines,
  AirlineServiceClassMapper,
  BookingDataSource,
  BookingPlatform,
  BookingType,
  CarRentalClassMapper,
  isLaundry,
  TravelDataUtils,
  type IAirfareDetails,
  type IAirport,
  type IBooking,
  type IFlightDetails,
} from "@core/center-sdk";
import { CIDError, Time, Utils, type IContext } from "@core/common";
import { Trace } from "@core/logger";

import { allowedTypeOverridesForUnknown, Booking, type IProjectedBooking } from "./Booking";
import { stitchBookingProjections, type IBookingsBySource } from "./BookingConfigMap";
import { BookingSource, SKIP_PROJECTION, type IProjectBooking } from "./bookingSource";
import { EventStore } from "./EventStore";
import { MongoBooking } from "./MongoBooking";
import { MongoBookingSource, type IBookingSourceEventsToAdd } from "./MongoBookingSource";
import { normalizeAirfareTicket } from "./Utils";

// String corresponding to one of the two booking SNS notifications
export type BookingEventType = "created" | "updated";

export class BookingProjector<T extends IProjectedBooking = IProjectedBooking> {
  /** Queue booking events so we only send one per-booking per-request to reduce chances of expenses service overwriting new data with old. See CV3-23839.  */
  private static queuedBookingEvents: Record<
    string,
    { booking: Booking; eventType: BookingEventType }
  > = {};

  private numSources = 0;
  private sources: IBookingsBySource = {
    [BookingDataSource.amadeus]: null,
    [BookingDataSource.level2]: null,
    [BookingDataSource.spotnana]: null,
    [BookingDataSource.user]: null,
  };

  /**
   * Project a list of BookingSource objects onto (into?) the provided booking object.
   *
   * @param booking The booking to project onto (into?).
   * @param sources List of sources to project/stitch.
   */
  constructor(
    private booking: T,
    sources: IProjectBooking[],
  ) {
    // Projection from individual sources
    for (const source of sources) {
      try {
        this.sources[source.sourceName] = source.project(booking.ID);
      } catch (e) {
        if (e !== SKIP_PROJECTION) {
          throw e;
        }
      }
    }
    this.numSources = sources.length;
  }

  /**
   * This is a helper function that projects and saves a booking, and optionally
   * adds audit-trail/metric events to related sources and triggers a booking
   * updated/created SNS event. This allows us to keep all of this logic and
   * validation in one place.
   */

  public static async projectAndSave({
    ctx,
    booking,
    eventType,
    mongo: _mongo,
    mongoSource: _mongoSource,
    forceNotify = false,
    withEvent = true,
    sourceEvents = [],
    unsetFields,
  }: {
    booking: Booking;
    ctx: IContext;
    eventType?: BookingEventType;
    forceNotify?: boolean;
    mongo?: MongoBooking;
    mongoSource?: MongoBookingSource;
    sourceEvents?: IBookingSourceEventsToAdd;
    unsetFields?: string[];
    withEvent?: boolean;
  }): Promise<Booking> {
    // Get our own if these weren't passed in (e.g. inside a transaction)
    const mongo = _mongo || new MongoBooking(ctx);
    const mongoSource = _mongoSource || new MongoBookingSource(ctx);
    // This modifies booking in-place but we want to check the return value for validity
    const validProjectedBooking = await BookingProjector.project(booking, mongoSource);
    if (!validProjectedBooking && booking.sourceIDs.length > 0) {
      // This should only ever happen if the booking has no sources (it is about to be
      // marked as deleted), so we definitely want to know if it happens at other times.
      const errMsg = "Error projecting booking: result is null but there should be sources";
      const extra = {
        bookingID: booking.ID,
        sourceIDs: booking.sourceIDs,
      };
      Trace.exception(new CIDError(errMsg), { extra });
      ctx.logger.error(errMsg, extra);
    }
    const updatedBooking = await mongo.upsertBooking(booking, unsetFields);

    // Add any requested audit-trail events for the sources
    await mongoSource.addEvents(sourceEvents, updatedBooking.expenseState());

    if (withEvent) {
      BookingProjector.queueBookingEvent({ ctx, booking: updatedBooking, eventType, forceNotify });
    }
    return updatedBooking;
  }

  /**
   * Send any queued booking-(updated|created) events to the EventStore.
   */
  public static async notifyEventStore(ctx: IContext): Promise<void> {
    for (const [bookingID, { booking, eventType }] of Object.entries(this.queuedBookingEvents)) {
      try {
        await EventStore.writeEvent(booking.orgID, eventType, booking, ctx);
        delete this.queuedBookingEvents[bookingID];
      } catch (err) {
        const error = CIDError.exposeErrorProperties(err);
        const extra = {
          eventType: `booking-${eventType}`,
          orgID: booking.orgID,
          bookingID: booking.ID,
        };
        Trace.exception(error, { extra });
        ctx.logger.error(`Failed to write booking-${eventType} event for booking`, {
          error,
          ...extra,
        });
      }
    }
  }

  /**
   * Queue a booking-(updated|created) event unless it is in a state that can be ignored.
   */

  public static queueBookingEvent({
    ctx,
    booking,
    eventType,
    forceNotify = false,
  }: {
    booking: Booking;
    ctx: IContext;
    eventType?: BookingEventType;
    forceNotify?: boolean;
  }): void {
    const shouldNotify = booking.shouldNotify();
    if (_.isNil(eventType) || (!shouldNotify && !forceNotify)) {
      ctx.logger.info("Expense service is not notified for this event", {
        eventType: eventType || "<EMPTY>",
        shouldNotify,
        forceNotify,
        bookingID: booking.ID,
        bookingType: booking.type,
        bookingExpenseID: booking.expenseID,
      });
      return;
    }

    const bookingEvent = this.queuedBookingEvents[booking.ID];
    if (
      bookingEvent?.booking?.updatedDateTime &&
      booking.updatedDateTime &&
      bookingEvent.booking.updatedDateTime >= booking.updatedDateTime
    ) {
      ctx.logger.warn(`QUEUEING OLD EVENT FOR BOOKING ${booking.ID}`, {
        oldEventTimeStamp: bookingEvent.booking.updatedDateTime,
        newEventTimeStamp: booking.updatedDateTime,
      });
    }
    // Keep the same eventType (so we always send "created")
    if (this.queuedBookingEvents[booking.ID] && eventType != "created") {
      // @ts-expect-error TS2532
      this.queuedBookingEvents[booking.ID].booking = booking;
    } else {
      this.queuedBookingEvents[booking.ID] = { booking, eventType };
    }
  }

  /**
   * Retrieves a booking's sources and projects them onto the booking.
   * Note: this modifies the booking in-place in addition to returning the object.
   *
   * Returns null if there are no sources found.
   */
  public static async project<T extends IProjectedBooking = IProjectedBooking>(
    booking: T,
    mongo: MongoBookingSource,
  ): Promise<T | null> {
    const sources = await mongo.getBookingSourcesBySourceIDs(booking.sourceIDs);
    // remove old source(s) that are no longer considered BookingSource
    const validSources = _.compact(sources.map((source) => BookingSource.fromJSON(source)));
    return new BookingProjector<T>(booking, validSources).project();
  }

  /**
   * Stitches projections into this instance's booking object and returns it.
   *
   * Returns null if there are no sources specified.
   */
  public project(): T | null {
    if (this.numSources < 1) {
      return null;
    }

    stitchBookingProjections(this.booking, this.sources);

    if (this.booking.type === BookingType.airfare) {
      // always use the most updated date names
      _.merge(this.booking.airfare, this.augmentAirfareBooking(this.booking));
      if (
        this.booking.airfare?.length &&
        this.booking.airfare.length > 0 &&
        this.booking.airfare[0]?.ticketNumber
      ) {
        this.booking.airfare[0].ticketNumber = normalizeAirfareTicket(
          this.booking.airfare[0].ticketNumber,
        );
      }
    }

    this.projectAllowedTypes();

    return this.normalize(this.booking);
  }

  private projectAllowedTypes(): void {
    // Always allow the current projected type.
    const allowedTypes = new Set([this.booking.type]);

    if (this.booking.tmc.hasTMC) {
      const { tmc, sourceIDs } = this.booking;
      // If we have locked TMC data, we should consider the type to be "fixed" and not something the user can override.
      // tmc.isLocked not set until after normalize... so check the source
      const tmcSrc = sourceIDs?.find((src) => _.isEqual(src.sourceName, tmc.tmcName));
      if (!tmcSrc?.locked) {
        // designs require we are able to mark non-locked bookings to "This is not a booking"
        // doing so requires we detach the TMC booking
        allowedTypes.add(BookingType.none);
      }
    } else {
      allowedTypes.add(BookingType.none);
      // Allow whatever the user already selected.
      if (this.sources.user?.type) {
        allowedTypes.add(this.sources.user?.type);
      }
      // Slightly different behavior whether or not we have card data
      // TODO: This check WILL need to be modified when we support OOP expenses as level2 data
      if (this.sources.level2) {
        allowedTypes.add(this.sources.level2.type);
        // If we have an `unknown` type from level2, allow the user to be more specific
        if (this.sources.level2.type == BookingType.unknown) {
          for (const allowedType of allowedTypeOverridesForUnknown) {
            allowedTypes.add(allowedType);
          }
        } else if (
          this.sources.level2.type == BookingType.misc ||
          this.sources.level2.type == BookingType.fee
        ) {
          const rawBookingType = Booking.getMerchantCategoryCodeBookingType(
            this.booking.transaction.mcc,
          );
          if (Booking.canBeIncidental(rawBookingType)) allowedTypes.add(rawBookingType);
          if (this.booking.transaction.mcc) {
            const isSpecialHotelMCC = isLaundry(this.booking.transaction.mcc);
            if (isSpecialHotelMCC) allowedTypes.add(BookingType.hotel);
          }
        }
      } else {
        // If we have no level2 (and also no TMC) then it's basically a free-for-all for the user.
        for (const type of Object.values(BookingType)) {
          if (type == BookingType.none || type == BookingType.unknown) {
            continue;
          }
          // TODO Delete during https://centerid.atlassian.net/browse/CV3-21447
          if (type == BookingType.limo) continue;
          // TODO Delete during https://centerid.atlassian.net/browse/CV3-21527 ?
          if (type == BookingType.misc) continue;
          // TODO Delete during https://centerid.atlassian.net/browse/CV3-21526 ?
          if (type == BookingType.fee) continue;

          allowedTypes.add(type);
        }
      }
    }

    this.booking.allowedTypes = [...allowedTypes].sort();
    return;
  }

  /**
   * Apply format corrections normally performed during import. We have a lot of old data that
   * was not transformed, so we have to do it again here just to be sure.
   *
   * Note: this modifies the booking in-place in addition to returning the object.
   */
  private normalize(booking: T): T {
    let startDate: Time.DateTime | undefined;
    let endDate: Time.DateTime | undefined;
    switch (booking.type) {
      case BookingType.airfare:
        // Find the earliest and latest flight dates
        [startDate, endDate] = this.extractAirfareStartAndEndDates(booking);
        // TRAV-713: Filter out any flightLegs that don't have both origin and destination (compensate for incomplete level2 data)
        if (booking.transaction?.hasLevel2) {
          for (const airfare of booking.airfare ?? []) {
            airfare.flightLegs = airfare.flightLegs?.filter(
              (leg) => leg.originAirportCode && leg.destinationAirportCode,
            );
          }
        }

        // Normalize the carrierCode so search matches can be standardized
        for (const airfare of booking.airfare ?? []) {
          airfare.issueDate = Time.normalizeDate(airfare.issueDate) ?? undefined;
          for (const leg of airfare.flightLegs ?? []) {
            leg.arrivalTime = Time.normalizeTime(leg.arrivalTime || "", false) ?? undefined;
            leg.departureTime = Time.normalizeTime(leg.departureTime || "", false) ?? undefined;
            if (leg.departureDate) {
              leg.departureDate = Time.normalizeDate(leg.departureDate) ?? undefined;
            }
            if (leg.arrivalDate) {
              leg.arrivalDate = Time.normalizeDate(leg.arrivalDate) ?? undefined;
            }
            if (leg.carrierCode) {
              leg.carrierCode = Airlines.normalizeCarrierCode(leg.carrierCode);
            }
          }
        }
        break;
      case BookingType.hotel:
        // Find the earliest and latest booking dates.
        for (const hotel of booking.hotel ?? []) {
          hotel.arrivalDate = Time.normalizeDate(hotel.arrivalDate) ?? undefined;
          hotel.departureDate = Time.normalizeDate(hotel.departureDate) ?? undefined;
          hotel.customerServiceNumber = hotel.customerServiceNumber?.replace(/[^A-Z0-9]+/gi, "");
          hotel.propertyPhoneNumber = hotel.propertyPhoneNumber?.replace(/[^A-Z0-9]+/gi, "");

          // error here on hotel - will be addressed in TRAV-1490
          // Remember: hotel arrival/departure are inverted compared to flights.
          const arrivalDate =
            Time.parseDateTime(`${hotel.arrivalDate}T00:00:00`, undefined, true) ?? undefined;
          if (!startDate || (arrivalDate && startDate > arrivalDate)) {
            startDate = arrivalDate;
          }
          const departureDate =
            Time.parseDateTime(`${hotel.departureDate}T23:59:59`, undefined, true) ?? undefined;
          if (!endDate || (departureDate && endDate < departureDate)) {
            endDate = departureDate;
          }
        }
        break;
      case BookingType.rail:
        // Find the earliest and latest booking dates.
        for (const rail of booking.rail ?? []) {
          if (rail.departureDate) {
            rail.departureDate = Time.normalizeDate(rail.departureDate) ?? undefined;
          }

          // We apparently don't have time info for these, so let's cast a wide net
          const departureDate =
            Time.parseDateTime(`${rail.departureDate}T00:00:00`, undefined, true) ?? undefined;
          if (!startDate || (departureDate && startDate > departureDate)) {
            startDate = departureDate;
          }
          const arrivalDate =
            Time.parseDateTime(`${rail.arrivalDate}T23:59:59`, undefined, true) ?? undefined;
          if (!endDate || (arrivalDate && endDate < arrivalDate)) {
            endDate = arrivalDate;
          }
        }
        break;
      case BookingType.vehicleRental:
        // Find the earliest and latest booking dates.
        for (const rental of booking.vehicleRental ?? []) {
          if (rental.rentalClassID) {
            rental.rentalClassName = CarRentalClassMapper.getCarClass(rental.rentalClassID);
            rental.rentalClassType = CarRentalClassMapper.getCarClassType(rental.rentalClassID);
          }
          rental.checkoutDate = Time.normalizeDate(rental.checkoutDate) ?? undefined;
          rental.returnDate = Time.normalizeDate(rental.returnDate) ?? undefined;
          rental.customerServiceNumber = rental.customerServiceNumber?.replace(/[^A-Z0-9]+/gi, "");

          // We apparently don't have time info for these, so let's cast a wide net
          const checkoutDate =
            Time.parseDateTime(`${rental.checkoutDate}T00:00:00`, undefined, true) ?? undefined;
          if (!startDate || (checkoutDate && startDate > checkoutDate)) {
            startDate = checkoutDate;
          }
          const returnDate =
            Time.parseDateTime(`${rental.returnDate}T23:59:59`, undefined, true) ?? undefined;
          if (!endDate || (returnDate && endDate < returnDate)) {
            endDate = returnDate;
          }
        }
        break;
    }

    // Sanity check to ensure the dates are in the correct order
    if (startDate && endDate && endDate < startDate) {
      [startDate, endDate] = [endDate, startDate];
    } else if (endDate && !startDate) {
      startDate = endDate;
    }

    // Convert to string
    booking.startDate = startDate ? startDate.toISO() : undefined;
    booking.endDate = endDate ? endDate.toISO() : undefined;

    // Make sure we fall back to default values if no values were found for start/end date
    if (!booking.startDate && booking.transaction?.createdDateTime) {
      booking.startDate = booking.transaction.createdDateTime;
    }
    if (!booking.endDate) {
      booking.endDate = booking.startDate;
    }

    const tmcSrc = booking?.sourceIDs?.find((src) =>
      _.isEqual(src.sourceName, booking?.tmc?.tmcName),
    );
    booking.tmc.isLocked = tmcSrc?.locked;
    booking.platform = tmcSrc?.sourceName
      ? BookingPlatform[tmcSrc.sourceName]
      : BookingPlatform.external;

    return booking;
  }

  private extractAirfareStartAndEndDates(
    booking: IProjectedBooking,
  ): [Time.DateTime | undefined, Time.DateTime | undefined] {
    let startDate: Time.DateTime | undefined, endDate: Time.DateTime | undefined;
    for (const airfare of booking.airfare ?? []) {
      for (const leg of airfare.flightLegs ?? []) {
        // TODO Would be nice to have timezones here https://centerid.atlassian.net/browse/TRAV-1121
        let departureDate = Time.parseDateTime(
          `${leg.departureDate}T${leg.departureTime}:00`,
          undefined,
          true,
        );
        // if we couldn't parse with time, try at start of day
        if (!departureDate) {
          departureDate = Time.parseDateTime(`${leg.departureDate}T00:00:00`, undefined, true);
        }
        if (!!departureDate && (!startDate || startDate > departureDate)) {
          startDate = departureDate;
        }

        let arrivalDate = Time.parseDateTime(
          `${leg.arrivalDate}T${leg.arrivalTime}:00`,
          undefined,
          true,
        );
        if (!arrivalDate) {
          // if we couldn't parse with time, try end of day
          arrivalDate = Time.parseDateTime(`${leg.arrivalDate}T23:59:59`, undefined, true);
        }
        if (!arrivalDate) {
          // departure date is sourced from travelDate, so just set to end of that day if we can't resolve
          arrivalDate = Time.parseDateTime(`${leg.departureDate}T23:59:59`, undefined, true);
        }
        if (!!arrivalDate && (!endDate || endDate < arrivalDate)) {
          endDate = arrivalDate;
        }
      }
    }

    if (!!endDate && startDate && endDate < startDate) {
      // if endDate exists but is before start date, just close out the day
      // alternatively we could add a day, or somehow give a guessed window
      endDate = startDate.endOf("day");
    }
    return [startDate, endDate];
  }

  private augmentAirfareBooking(booking: IBooking): Partial<IAirfareDetails>[] {
    const airfare = booking?.airfare;
    // Do we even have enough data?
    if (!airfare) {
      return [];
    }

    const flightMapper =
      (flightBooking: IBooking) =>
      (flight: IFlightDetails): Partial<IFlightDetails> => {
        const destinationAirportCode: string = flight?.destinationAirportCode || "";
        const originAirportCode: string = flight?.originAirportCode || "";
        const destAirport: IAirport = TravelDataUtils.getAirportByCode(destinationAirportCode);
        const originAirport = TravelDataUtils.getAirportByCode(originAirportCode);
        let airlineName: string;
        if (flight.carrierCode) {
          try {
            airlineName = TravelDataUtils.getAirlineNameByCode(flight.carrierCode);
          } catch {
            airlineName = "Unknown";
          }
        } else {
          airlineName = "N/A";
        }

        let additionalProps = {} as any;
        try {
          const serviceClassName = AirlineServiceClassMapper.getCabinClassName(
            // @ts-expect-error TS2345
            flight.serviceClassCode,
            flight.carrierCode,
          );
          const cabinClassLevel = AirlineServiceClassMapper.getClassLevel(serviceClassName);
          const flightType = AirlineServiceClassMapper.getFlightType(
            destAirport?.countryName || flight.destinationAirportCountry,
            originAirport?.countryName || flight.originAirportCountry,
          );
          const isOvernight = AirlineServiceClassMapper.getIsOvernightFlight(
            `${flight.departureDate} ${flight.departureTime}`,
            `${flight.arrivalDate} ${flight.arrivalTime}`,
          );
          const bookingWindow = AirlineServiceClassMapper.getBookingWindow(
            flight.departureDate,
            flightBooking?.transaction?.createdDateTime,
          );
          additionalProps = {
            serviceClassName,
            cabinClassLevel,
            flightType,
            isOvernight,
            bookingWindow,
          };
        } catch (err) {
          console.log(err);
        }

        return {
          destinationAirportName: destAirport?.name || flight.destinationAirportName,
          destinationAirportCountry: destAirport?.countryName || flight.destinationAirportCountry,
          originAirportName: originAirport?.name || flight.originAirportName,
          originAirportCountry: originAirport?.countryName || flight.originAirportCountry,
          airlineName,
          ...additionalProps,
        };
      };
    const mapper = (airfareDetails: IAirfareDetails): Partial<IAirfareDetails> => {
      let issuingCarrierName: string;
      if (airfareDetails.issuingCarrier) {
        try {
          issuingCarrierName = TravelDataUtils.getAirlineNameByCode(airfareDetails.issuingCarrier);
        } catch {
          issuingCarrierName = "Unknown";
        }
      } else {
        issuingCarrierName = "N/A";
      }
      const flights = airfareDetails.flightLegs?.map(flightMapper(booking)) || [];
      return {
        flightLegs: flights,
        issuingCarrierName,
      };
    };

    return airfare.map(mapper);
  }
}
