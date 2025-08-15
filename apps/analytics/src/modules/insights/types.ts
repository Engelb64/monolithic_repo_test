import { BookingType } from "@core/center-sdk";

export type ChartsWithPeriodInfoOverview =
  | "totalSpent"
  | "airfareSpent"
  | "carSpent"
  | "hotelSpent"
  | "totalTravelers";
export type ChartsWithPeriodInfoAir =
  | "totalSpent"
  | "totalTravelers"
  | "averageCost"
  | "numberOfBookings";
export type ChartsWithPeriodInfoCar =
  | "totalSpent"
  | "totalTravelers"
  | "averageCost"
  | "rentals"
  | "rideShare";
export type ChartsWithPeriodInfoHotel =
  | "totalSpent"
  | "totalTravelers"
  | "averageCost"
  | "numberOfBookings";

export type TravelCategory =
  | BookingType.airfare
  | BookingType.vehicleRental
  | BookingType.hotel
  | BookingType.misc;
