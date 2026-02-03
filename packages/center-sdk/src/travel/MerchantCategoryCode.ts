import {
  allMCCs,
  filterAirlineSpecificMCCs,
  filterCarRentalSpecificMCCs,
  filterHotelSpecificMCCs,
} from "@core/merchants-sdk";

import { BookingType } from "./IBooking";

/**
 * Similar to MCCGroups.lodging but without some incidental MCCs like laundry services.
 *
 * MCCs 3501 through 3999: Hotels & Hospitality Services
 * We also include the "not elsewhere classified" 7512
 */
const hotelMCCs = new Set<string>([
  ...Object.keys(allMCCs).filter(filterHotelSpecificMCCs),
  // Hotels that are too small to have an MCC of their own
  allMCCs["7011"].ID,
]);

/**
 * Similar to MCCGroups.carRentals
 *
 * MCCs 3351 through 3500: Car Rental Services
 * We also include the "not elsewhere classified" 7512
 */
export const vehicleRentalMCCs = new Set<string>([
  ...Object.keys(allMCCs).filter(filterCarRentalSpecificMCCs),
  // Rental companies that are too small to have an MCC of their own
  allMCCs["7512"].ID,
]);

/**
 * Similar to MCCGroups.airline
 *
 * MCCs 3000 through 3350: Airlines & Air Travel Services
 * We also include the "not elsewhere classified" 4511
 *
 * TODO? Should we also include 4582 "Airports, Airport Terminals, Flying Fields"?
 */
const airlineMCCs = new Set<string>([
  ...Object.keys(allMCCs).filter(filterAirlineSpecificMCCs),
  // Airlines that are too small to have an MCC of their own
  allMCCs["4511"].ID,
]);

/**
 * Corpay doesn't provide a rail group, so these MCCs have been extracted to
 * identify them.
 */
const railMCCs = new Set<string>([allMCCs["4011"].ID, allMCCs["4112"].ID]);

/** Considered as Misc too */
const laundryMCCs = new Set<string>([allMCCs["7210"].ID, allMCCs["7211"].ID, allMCCs["7216"].ID]);

/**
 * Travel-related MCCs that are not of a known category and/or could be any
 * of several categories. E.g. travel aggregators like Expedia.
 */
const unknownMCCs = new Set<string>([allMCCs["4722"].ID, allMCCs["4789"].ID]);

/**
 * A subset of MCCGroups.miscTransportation
 */
/** 300007 T & E Group, Misc. T */
const miscTravelMCCs = new Set<string>([
  // 4011, RAILROADS -> moved to railMCCs
  allMCCs["4111"].ID, // commute-related charges like busses/ferries
  // 4112, PASSENGER RAILWAYS -> moved to railMCCs
  allMCCs["4119"].ID,
  allMCCs["4121"].ID, // Including Uber, Lyft, et. al.
  allMCCs["4131"].ID,
  // 4722, TRAVEL AGENCIES -> moved to unknownMCCs
  allMCCs["4784"].ID,
  allMCCs["7375"].ID,
  allMCCs["7523"].ID,
  allMCCs["8675"].ID,
]);

/**
 * Similar to MCCGroups.restaurants
 */
const restaurantMCCs = new Set<string>([
  allMCCs["5811"].ID,
  allMCCs["5812"].ID,
  allMCCs["5813"].ID,
  allMCCs["5814"].ID,
]);

/**
 * A subset of MCCGroups.fuel that only includes service stations
 */
const fuelMCCs = new Set<string>([allMCCs["5541"].ID, allMCCs["5542"].ID]);

export function isAirfare(code: string): boolean {
  return airlineMCCs.has(code);
}

export function isFuel(code: string): boolean {
  return fuelMCCs.has(code);
}

export function isVehicleRental(code: string): boolean {
  return vehicleRentalMCCs.has(code);
}

export function isHotel(code: string): boolean {
  return hotelMCCs.has(code);
}

export function isRail(code: string): boolean {
  return railMCCs.has(code);
}

export function isMiscTravel(code: string): boolean {
  return miscTravelMCCs.has(code) || isLaundry(code);
}

export function isRestaurant(code: string): boolean {
  return restaurantMCCs.has(code);
}

export function isUnknown(code: string): boolean {
  return unknownMCCs.has(code);
}

export function isLaundry(code: string): boolean {
  return laundryMCCs.has(code);
}

export function isPossiblyTravel(code: string): boolean {
  return (
    isAirfare(code) ||
    isVehicleRental(code) ||
    isHotel(code) ||
    isRail(code) ||
    isMiscTravel(code) ||
    isUnknown(code) ||
    isRestaurant(code)
  );
}

export const getBookingType = (code: string | null | undefined): BookingType => {
  if (code) {
    switch (true) {
      case isAirfare(code):
        return BookingType.airfare;
      case isVehicleRental(code):
        return BookingType.vehicleRental;
      case isHotel(code):
        return BookingType.hotel;
      case isRail(code):
        return BookingType.rail;
      case isMiscTravel(code):
        return BookingType.misc;
      case isUnknown(code):
        return BookingType.unknown;
    }
  }
  return BookingType.none;
};
