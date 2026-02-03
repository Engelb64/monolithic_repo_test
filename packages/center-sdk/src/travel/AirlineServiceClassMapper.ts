import { Time } from "@core/common";

import { FlightType } from "./IBooking";

// Amadeus Self-service APIs don't have way to lookup cabin class by code, so use documentation
// from across the web to fill in, but also allow for extension per Airline
export default class AirlineServiceClassMapper {
  private static maxtrix: Record<string, Record<string, string>> = {
    // This table could be extended by CarrierCode if we find significant differences... fallback covers A-Z though
    fallback: {
      // most sources have shared list for Business and First
      // one source specifically called out the rest as Economy... but all say can vary by airline

      P: "First",
      F: "First",
      A: "First",
      R: "First",

      J: "Business",
      C: "Business",
      D: "Business",
      I: "Business",
      Z: "Business",

      W: "Premium Economy",
      E: "Premium Economy",

      Y: "Economy",
      B: "Economy",
      H: "Economy",
      K: "Economy",
      L: "Economy",
      M: "Economy",
      N: "Economy",
      Q: "Economy",
      T: "Economy",
      V: "Economy",
      X: "Economy",
      S: "Economy",
      O: "Economy",
      U: "Economy",

      FALLBACK: "N/A",
    },
  };

  private static classLevels = {
    First: 4,
    Business: 3,
    "Premium Economy": 2,
    Economy: 1,
    "N/A": 0,
  } as any;

  private static mapSpotnanaCabinClass = {
    FIRST: "First",
    BUSINESS: "Business",
    PREMIUM_ECONOMY: "Premium Economy",
    ECONOMY: "Economy",
  } as any;

  static getCabinClassName(cabinClassCode: string, carrierCode = "fallback"): string {
    const lookupTable = this.maxtrix[carrierCode] || this.maxtrix["fallback"];
    // @ts-expect-error TS18048
    const fallbackValue = lookupTable["FALLBACK"];
    try {
      // @ts-expect-error TS2322
      return lookupTable[cabinClassCode[0].toUpperCase()] || fallbackValue;
    } catch {
      // @ts-expect-error TS2322
      return fallbackValue;
    }
  }

  static getClassLevel(cabinClassName: string): number {
    const cabinClassLevel = this.classLevels[cabinClassName];
    if (!cabinClassLevel) {
      return this.classLevels["N/A"];
    }
    return cabinClassLevel;
  }

  static getClassLevelBySpotnanaCabinClass(spotnanaCabinClass: string): string {
    const cabinClass = this.mapSpotnanaCabinClass[spotnanaCabinClass];
    if (!cabinClass) {
      return this.classLevels["N/A"];
    }
    return this.classLevels[cabinClass];
  }

  static getFlightType(
    originAirportCountry?: string,
    destinationAirportCountry?: string,
  ): FlightType {
    if (!originAirportCountry || !destinationAirportCountry) {
      return FlightType.unknown;
    }
    if (originAirportCountry === destinationAirportCountry) {
      return FlightType.domestic;
    }
    return FlightType.international;
  }

  static getIsOvernightFlight(departure: string, arrival: string): boolean {
    const MIN_FLIGHT_DURATION = 6;
    const MIN_ARRIVAL_TIME = 6;
    const MAX_ARRIVAL_TIME = 10;
    if (!departure || !arrival) {
      return false;
    }
    const arrivalDateTime = Time.DateTime.fromFormat(arrival, "yyyy-MM-dd HH:mm");
    const departureDateTime = Time.DateTime.fromFormat(departure, "yyyy-MM-dd HH:mm");

    if (!arrivalDateTime.isValid || !departureDateTime.isValid) {
      return false;
    }

    if (arrivalDateTime.diff(departureDateTime, "hours").hours < MIN_FLIGHT_DURATION) {
      return false;
    }
    const arrivalHours = Number(arrivalDateTime.toFormat("HH"));
    if (Number(arrivalHours) > MAX_ARRIVAL_TIME || Number(arrivalHours) < MIN_ARRIVAL_TIME) {
      return false;
    }
    return true;
  }

  static getBookingWindow(departureDate?: string, createdDateTime?: string): number | null {
    if (!departureDate || !createdDateTime) {
      return null;
    }
    const departure = Time.DateTime.fromISO(departureDate);
    const created = Time.DateTime.fromISO(createdDateTime);
    if (!departure.isValid || !created.isValid) {
      return null;
    }
    const diff = departure.diff(created.startOf("day"), "days").days;
    const days = Math.round(diff);
    if (days < 0) {
      return null;
    }
    return days;
  }
}
