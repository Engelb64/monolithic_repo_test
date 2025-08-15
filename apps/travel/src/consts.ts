import {
  AirlinePrefFlightTypeEnum,
  AlliancePrefAlliancesEnum,
  FarePrefFareTypesEnum,
  MealPrefInclMealPrefsEnum,
  SeatAmenityPrefSeatAmenityTypesEnum,
  SeatLocationPrefCabinsEnum,
  SeatLocationPrefPositionEnum,
} from "@core/tmcs";

export const flightTypes = new Set<string>([
  AirlinePrefFlightTypeEnum.UNKNOWN_FLIGHT_TYPE,
  AirlinePrefFlightTypeEnum.DOMESTIC,
  AirlinePrefFlightTypeEnum.INTERNATIONAL,
  AirlinePrefFlightTypeEnum.ALL,
]);

export const alliances = new Set<string>([
  AlliancePrefAlliancesEnum.STAR_ALLIANCE,
  AlliancePrefAlliancesEnum.ONEWORLD,
  AlliancePrefAlliancesEnum.SKYTEAM,
]);

export const fareTypes = new Set<string>([
  FarePrefFareTypesEnum.CHANGEABLE,
  FarePrefFareTypesEnum.REFUNDABLE,
]);

export const mealPrefs = new Set<string>([
  MealPrefInclMealPrefsEnum.AVML,
  MealPrefInclMealPrefsEnum.BLML,
  MealPrefInclMealPrefsEnum.CHML,
  MealPrefInclMealPrefsEnum.DBML,
  MealPrefInclMealPrefsEnum.FPML,
  MealPrefInclMealPrefsEnum.GFML,
  MealPrefInclMealPrefsEnum.HNML,
  MealPrefInclMealPrefsEnum.KSML,
  MealPrefInclMealPrefsEnum.LCML,
  MealPrefInclMealPrefsEnum.LFML,
  MealPrefInclMealPrefsEnum.LSML,
  MealPrefInclMealPrefsEnum.MOML,
  MealPrefInclMealPrefsEnum.NLML,
  MealPrefInclMealPrefsEnum.NSML,
  MealPrefInclMealPrefsEnum.PFML,
  MealPrefInclMealPrefsEnum.RVML,
  MealPrefInclMealPrefsEnum.SFML,
  MealPrefInclMealPrefsEnum.SPML,
  MealPrefInclMealPrefsEnum.VGML,
  MealPrefInclMealPrefsEnum.VLML,
  MealPrefInclMealPrefsEnum.VOML,
]);

export const seatAmenityTypes = new Set<string>([
  SeatAmenityPrefSeatAmenityTypesEnum.FLAT_BED,
  SeatAmenityPrefSeatAmenityTypesEnum.IN_SEAT_POWER,
  SeatAmenityPrefSeatAmenityTypesEnum.WIFI,
]);

export const cabins = new Set<string>([
  SeatLocationPrefCabinsEnum.ECONOMY,
  SeatLocationPrefCabinsEnum.PREMIUM_ECONOMY,
  SeatLocationPrefCabinsEnum.BUSINESS,
  SeatLocationPrefCabinsEnum.FIRST,
]);

export const positions = new Set<string>([
  SeatLocationPrefPositionEnum.UNKNOWN_POSITION,
  SeatLocationPrefPositionEnum.AISLE,
  SeatLocationPrefPositionEnum.WINDOW,
  SeatLocationPrefPositionEnum.AISLE_OR_WINDOW,
]);
