import { isEmpty } from "lodash";

import {
  BookingDataSource,
  BookingType,
  type IAirfareDetails,
  type IExpenseSummary,
  type IFlightDetails,
} from "@core/center-sdk";
import { Time, Utils } from "@core/common";

import { BookingSource, SKIP_PROJECTION } from ".";
import type { IProjectedBooking } from "../Booking";
import type { IDepartureOrArrival, IFlightInfo } from "../interfaces/IAmadeus";

// Amadeus flight-info keys don't line up neatly with our booking keys,
// so we keep a map of them in order to project cleanly into IBooking.
type IAmadeusFlightLookup = {
  destination: string;
  key: string;
  origin: string;
};

export type IAmadeusSourceData = {
  // This corresponds to `[level2AirfareKey][level2FlightLegKey] = IAmadeusFlightLookup`
  bookingAirfareKeys: IAmadeusFlightLookup[][];
  flights: Record<string, IFlightInfo[]>;
};

export class AmadeusBookingSource extends BookingSource<BookingDataSource.amadeus> {
  // @ts-expect-error TS2564
  public [BookingDataSource.amadeus]: IAmadeusSourceData;

  /**
   * Factory constructor that ensures ID and a few other properties are set properly.
   */

  public static create({
    type,
    orgID,
    expenseID,
    spenderUserID,
    userID,
  }: {
    orgID: string;
    type: BookingType.airfare;
    expenseID?: string;
    spenderUserID?: string;
    userID?: string;
  }): AmadeusBookingSource {
    if (type !== BookingType.airfare) {
      throw new Error("Attempt to create invalid amadeus source");
    }
    return new this({
      ID: Utils.newID(),
      type,
      sourceName: BookingDataSource.amadeus,
      orgID,
      createdDateTime: Time.now(),
      updatedDateTime: Time.now(),
      expenseID,
      spenderUserID,
      userID,
    });
  }

  public mergeAmadeusFlightInfo(
    flights: IAmadeusSourceData["flights"],
    level2: IExpenseSummary,
  ): Promise<AmadeusBookingSource> {
    // If the code in `api.ts` is functioning properly, we should never reach these errors.
    if (this.type !== BookingType.airfare) {
      throw new Error("Attempt to merge invalid amadeus info");
    }
    if (isEmpty(level2?.level2Data?.airfare)) {
      throw new Error("Attempt to merge amadeus info without level2data");
    }

    this.amadeus = this.normalizeAmadeus(flights);

    // Amadeus flights are organized by lookup rather than an ordered list
    // of segments. We rely on the level2 data to figure out the order these
    // should be projected in but since we won't have the level2data during
    // project(), let's grab/cache the necessary info now.
    this.amadeus.bookingAirfareKeys = [];
    for (const [airKey, airfare] of Object.entries(level2.level2Data.airfare || {})) {
      this.amadeus.bookingAirfareKeys[airKey] = [];
      for (const [legKey, leg] of Object.entries(airfare.flightLegs || {})) {
        const originAirportCode = leg.originAirportCode ?? "";
        const destinationAirportCode = leg.destinationAirportCode ?? "";
        const flightLookup: IAmadeusFlightLookup = {
          key: `${leg.carrierCode}-${leg.flightNumber}-${leg.travelDate}`,
          origin: originAirportCode,
          destination: destinationAirportCode,
        };
        this.amadeus.bookingAirfareKeys[airKey][legKey] = flightLookup;
      }
    }

    return Promise.resolve(this);
  }

  public normalizeAmadeus(flights: Record<string, IFlightInfo[]>): IAmadeusSourceData {
    const normalized: IAmadeusSourceData = { flights, bookingAirfareKeys: [] };

    for (const flightList of Object.values(flights)) {
      for (const flightInfo of flightList) {
        // @ts-expect-error TS2322
        flightInfo.scheduledDepartureDate = Time.normalizeDate(flightInfo.scheduledDepartureDate);
        // Times in flightInfo.flightPoints[] seem to come in with UTC
        // offsets, so we could normalize these but normalizeDateTime()
        // would factor away the timezone offset info we need to keep
        // them in airport-relative time to match other data sources.
        // TODO: Look at the new noTimeZone option for normalizeDateTime
      }
    }
    return normalized;
  }

  private findAmadeusTiming(
    departureOrArrival: "departure" | "arrival",
    airportCode: string,
    flightPoints: IFlightInfo["flightPoints"],
  ): string | null {
    // Build a list of all timings that match the airport and kind of timing we're looking for.
    const timings: IDepartureOrArrival["timings"] = [];
    for (const fp of flightPoints) {
      const fpDepartureOrArrival = fp[departureOrArrival];
      if (fpDepartureOrArrival && fp.iataCode === airportCode) {
        timings.push(...fpDepartureOrArrival.timings);
      }
    }

    if (timings.length == 0) {
      return null;
    }
    if (timings.length > 1) {
      // We could log this for debugging purposes (to help us figure out how to handle
      // multiple flightpoints/timings), but with mongodb it's easy enough to just query the
      // database every so often.
    }
    // TODO: figure out how to handle multiple matches
    // TODO: process duration and timezone
    return timings[0]?.value ?? null;
  }

  public project(bookingID: string): IProjectedBooking {
    // We can't project without the corresponding amadeus and level2 data.
    if (isEmpty(this.amadeus?.flights) || isEmpty(this.amadeus?.bookingAirfareKeys)) {
      throw SKIP_PROJECTION;
    }

    const booking = super.project(bookingID) as IProjectedBooking<BookingType.airfare>;
    if (!booking.airfare) {
      booking.airfare = [] as IAirfareDetails[];
    }

    // Amadeus flights are organized by lookup rather than an ordered list of segments.
    // We rely on the level2 data to figure out the order these should be projected in.
    for (const [airKey, flightKeys] of Object.entries(this.amadeus.bookingAirfareKeys)) {
      booking.airfare[airKey] = { flightLegs: [] as IFlightDetails[] };
      for (const [legKey, legSummary] of Object.entries(flightKeys)) {
        const { destination: dest, key, origin } = legSummary;
        // The method we use to retrieve info from Amadeus should only ever
        // return a single flight.
        const flightInfo = this.amadeus.flights?.[key]?.[0];
        if (flightInfo) {
          const normalizedLeg: Partial<IFlightDetails> = {};
          const departureTime = this.findAmadeusTiming(
            "departure",
            origin,
            flightInfo.flightPoints,
          );
          const arrivalTime = this.findAmadeusTiming("arrival", dest, flightInfo.flightPoints);
          // It looks like we actually get a full datetime from amadeus, with UTC
          // offset. normalizeTime should ensure that we keep the time relative to
          // that offset, as we expect these to be "airport time" not UTC time.
          if (departureTime) {
            normalizedLeg.departureTime = Time.normalizeTime(departureTime, false) ?? undefined;
            normalizedLeg.departureDate = Time.normalizeDate(departureTime) ?? undefined;
          }
          if (arrivalTime) {
            normalizedLeg.arrivalTime = Time.normalizeTime(arrivalTime, false) ?? undefined;
            normalizedLeg.arrivalDate = Time.normalizeDate(arrivalTime) ?? undefined;
          }
          // It's possible there might be more than one match, but for now it's good
          // enough to use the first one.
          const amadeusLeg = flightInfo.legs.find(
            (l) => l.boardPointIataCode == origin && l.offPointIataCode == dest,
          );
          if (amadeusLeg?.scheduledLegDuration) {
            normalizedLeg.flightDuration = amadeusLeg.scheduledLegDuration;
          }
          booking.airfare[airKey].flightLegs[legKey] = normalizedLeg;
        }
      }
    }

    return booking;
  }
}
