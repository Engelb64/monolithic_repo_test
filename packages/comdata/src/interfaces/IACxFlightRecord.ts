// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

// Record ID 1016, may be multiples of this record
export type IACxFlightRecord = {
  TravelDate: string; // YYMMDD Effective ticket date
  CarrierCode: string; //
  ServiceClassCode: string; // Left Justified cannot contain all spaces Service Type, ie Coach, First Class
  CityOfOriginAirportCode: string; // Left Justified cannot contain all spaces, all low values, all high values Originating airport or railway names standard abbreviation
  CityOfDestinationAirportCode: string; // Left Justified cannot contain all spaces, all low values, all high values Destination airport or railway names standard abbreviation
  StopOverCode: string; // No all low values, no all high values may contain a space Non direct flight or route on the same ticket number
  ConjunctionTicket: string; // Left Justified cannot contain all spaces Ticket that contains additional coupons on an itinerary that is more than four segments
  ExchangeTicket: string; // Original ticket number replaced by a new ticket number
  CouponNumber: string; // May contain a space No all low values, no all high values Each leg of travel would have a separate coupon number
  FareBasisCode: string; // Carrier assigned Particular ticket type such as business class or discounted / non refundable cannot contain all spaces, all low values or all high values
  FlightNumber: string; // Left Justified cannot contain all spaces all low values or all high values
  DepartureTime: string; // HHMMA or HHMMP A=0000-1159 P=1200-2359 Provided by airline or railway per trip leg
  ArrivalTime: string; // HHMMA or HHMMP A=0000-1159 P=1200-2359 Provided by airline or railway per trip leg
  Fare: string; // 9999999999v99 Can contain all zeros Ticket amount per trip leg
  Fee: string; // 9999999999v99 Can contain all zeros Fee amount per trip leg
  Taxes: string; // 9999999999v99 Can contain all zeros Tax amount per trip leg
  EndorsementsRestrictions: string; // Left Justified cannot contain all spaces, all low values, all high values Agency added notations such as non refundable, Three day stay or Value Added Tax
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
