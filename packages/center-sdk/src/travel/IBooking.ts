import type { RentalRateIndicator } from "../acxscraper";
import type { ExpenseStatusType } from "../expenses";

/**
 * Various allowed types of booking data. Each value us also used as the key for
 * the "details" properties for each matching booking type.
 */
export enum BookingType {
  airfare = "airfare",
  hotel = "hotel",
  limo = "limo",
  misc = "misc",
  rail = "rail",
  vehicleRental = "vehicleRental",
  /**
   * Designates something as a fee, even if the data looks like another type.
   * E.g. airline baggage fees have an IAirfareDetails[] property
   */
  fee = "fee",
  /**
   * Allows users to specify "this is not a booking" and override things like
   * airline fees that were misidentified as Booking data.
   */
  none = "none",
  /**
   * This type is reserved for "aggregators" like Expedia where we can't identify
   * the exact type and expect the user to provide it to us on the expense form.
   */
  unknown = "unknown",
}

/**
 * We can't use Omit/Exclude with enums, so this is a list of IBooking key values that
 * correspond with the BookingType values. Note that 'none' and 'unknown' are excluded
 * because those types do not project any type-specific properties.
 */
type BookingTypeKeys = "airfare" | "hotel" | "limo" | "misc" | "rail" | "vehicleRental" | "fee";

/**
 * This is a list of the IBooking properties that correspond to booking types. Note that
 * a couple like "none" are not present. This is exported mostly so we can validate PATCH
 * requests attempting to modify a booking.
 */
export const AllowedBookingTypeKeys: BookingTypeKeys[] = [
  BookingType.airfare,
  BookingType.hotel,
  BookingType.limo,
  BookingType.misc,
  BookingType.rail,
  BookingType.vehicleRental,
  BookingType.fee,
];

/**
 * These are all of the potential sources for booking data.
 */
export enum BookingDataSource {
  amadeus = "amadeus",
  level2 = "level2", // Also includes level1 data
  spotnana = "spotnana",
  user = "user",
  // center = 'center' Old value no longer in use. but might exist on legacy data
}

/**
 * Interface for a BookingSourceData ID an IBooking gets its data from.
 */
export type IBookingSourceID = {
  /**
   * This will be true if this sourceID is locked to the booking and cannot be
   * detached. The most likely case for this is Level2BookingSource or
   * UserBookingSource associated with a specific expense, which in turn is
   * associated back to a specific Booking. If a locked source becomes
   * detached, it would result in a new booking also claiming to be associated
   * with that same expense (something not currently allowed).
   */
  locked: boolean;
  sourceID: {
    ID: string;
    orgID: string; // redundant but this is part of the MongoDB schema
  };
  sourceName: BookingDataSource;
};

// Form field representation of booking.isUnmanaged and booking.tmc.hasTMC
export enum BookingPlatform {
  external = "External",
  spotnana = "Spotnana",
}

/**
 * A high level log of a run of the booking-matching algorithm.
 * See `IBooking.matchResults` for more details about implementation.
 */
export type IBookingMatchResults = {
  matches: IBookingMatchResult[];
  note: string;
  timestamp: string;
};

/**
 * One entry documenting a booking match result.
 */
export type IBookingMatchResult = {
  bookingID: string;
  confidence: number;
  reverseMatches?: Omit<IBookingMatchResult, "reverseMatches">[];
};

/**
 * This is a polymorphic interface used to represent all possible booking data
 * (airfare, hotel, etc.) available from the travel service. Use it via
 * generics, or via one of the direct alias types defined above.
 */
export type IBooking<T = BookingType> = {
  ID: string;

  /**
   * A list of allowed possible types for this Booking, for situations where
   * the user might be prompted to change it (e.g. from unknown to a specific
   * type like airfare)
   */
  allowedTypes: BookingType[];

  /** true if this booking is a credit/refund */
  isCredit: boolean;

  orgID: string;

  /**
   * Summary information about the BookingSource records this Booking is composed from.
   * Do not use these values to affect how bookings are rendered to end users. We have
   * other properties in `tmc` and `transaction` to handle that.
   */
  sourceIDs: IBookingSourceID[];

  /** Additional properties related to the TMC booking */
  tmc: {
    /** true if this booking has TMC data */
    hasTMC: boolean;
    /** e.g. spotnana's pnrID */
    bookingID?: string;
    /** If true, booking/bookingSource is locked to a specific expense */
    isLocked?: boolean;
    /** Some day may support additional TMC names */
    tmcName?: BookingDataSource.spotnana;
    /** e.g. spotnana's tripID */
    tripID?: string;
    /** If paid for using a shared/centralized card */
    usesSharedPaymentCard?: boolean;
  };

  /** Additional properties related to the transaction/expense */
  transaction: {
    /** true if this booking includes level2 data (not just Level2BookingSource, which could be only level1 data)  */
    hasLevel2: boolean;
    /** total amount charged for the expense associated with this booking */
    amount?: number;
    /** cardID from level1 event  */
    cardID?: string;
    cardLast4?: string;
    /** transaction date time set by user when create booking expense */
    createdDateTime?: string;
    /** Status */
    expenseStatus?: ExpenseStatusType;
    /** if the transaction is settled or not, used to modify confidences */
    isSettled?: boolean;
    /** merchant category code set by user when create booking expense */
    mcc?: string;
    /** merchantID if we were able to match a merchant in our system  */
    merchantID?: string;
    /** name of merchant, canonical Center name if found otherwise as seen in source */
    merchantName?: string;
  };

  /**
   * Booking details are polymorphic and depend on the type. Unfortunately,
   * the `never` values don't work as well as they could and must also be
   * declared as optional: https://github.com/microsoft/TypeScript/issues/43954
   * Note that "none" and "unknown" types do not project additional data.
   */
  type: T;

  /** Type-specific properties for airfare bookings */
  airfare?: T extends BookingType.airfare ? IAirfareDetails[] : never;

  /**
   * The booker userID (if available), for TMC sources like Spotnana where the booker might
   * be a different person than either spender or traveler.
   */
  bookerUserID?: string;

  /** confirmation number as found in some merchant strings and on TMC bookings */
  confirmationNumber?: string;

  /**
   * Creation date of booking database record itself; does not reflect times on the content of the booking
   */
  createdDateTime?: string;

  /** The end date-time associated with this booking, if we have if (e.g. level1 data doesn't) */
  endDate?: string;

  /** The ID of the expense that "owns" this booking (if one exists). */
  expenseID?: string;

  /**
   * Type-specific properties for "fee" type bookings
   * Note: We do not yet support fee booking data.
   */
  fee?: T extends BookingType.fee ? IFeeDetails[] : never;

  /** Type-specific properties for "hotel" type bookings */
  hotel?: T extends BookingType.hotel ? IHotelDetails[] : never;

  /** true if this booking was NOT paid for with a CenterCard, but allow null for unknown */
  isOOP?: boolean | null | undefined;

  /**
   * Users can explicitly mark bookings as "external" in the UI. External
   * bookings are those done outside of Center TMCs. If a Center card was
   * used, we may still have level2data. */
  isUnmanaged?: boolean;

  /**
   * Type-specific properties for "limo" type bookings
   * Note: We do not yet support limo booking data.
   */
  limo?: T extends BookingType.limo ? ILimoDetails[] : never;

  /**
   * A log of the most recent (unsuccessful match) run of the booking-matching algorithm. This is
   * required for metrics, but can also serve to provide hints that a booking needs manual
   * intervention, and to help identify bookings to be re-matched when one of their possible
   * matches is matched to another booking instead (thus possibly reducing conflicts and allowing
   * a "good enough" match).
   *
   * This should be null if a booking is already matched to "completeness" (i.e. TMC + card).
   */
  matchResults?: IBookingMatchResults | null | undefined;

  /** Type-specific properties for "misc" type bookings (incidental expenses) */
  misc?: T extends BookingType.misc ? IMiscDetails[] : never;

  platform?: BookingPlatform;

  /** Type-specific properties for "rail" type bookings */
  rail?: T extends BookingType.rail ? IRailDetails[] : never;

  /**
   * The spender/expense userID (if available), for better matching with sources
   * like Spotnana that don't have their own expense context.
   */
  spenderUserID?: string;

  /** The start date-time associated with this booking, if we have if (e.g. level1 data doesn't) */
  startDate?: string;

  /**
   * This value is intended to be updated every time the database record is altered.
   */
  updatedDateTime?: string;

  /** The traveler's userID (if available), who may be different from the spender. */
  userID?: string;

  /** Type-specific properties for "rental" type bookings */
  vehicleRental?: T extends BookingType.vehicleRental ? IVehicleDetails[] : never;
};

export type IBookingPagination = {
  count: number;
  items: IBooking[] | [];
  offset: string;
  totalCount: number;
};

// Specific interfaces for the various booking types. Due to the not-a-bug
// referenced in IBooking, we need to do a bit more work to make these match up
// with how we expect the data to actually be used.
export type IAirfareBooking = {
  airfare: IAirfareDetails[];
} & Omit<IBooking<BookingType.airfare>, Exclude<BookingTypeKeys, "airfare">>;
export type IHotelBooking = {
  hotel: IHotelDetails[];
} & Omit<IBooking<BookingType.hotel>, Exclude<BookingTypeKeys, "hotel">>;
export type IRailBooking = {
  rail: IRailDetails[];
} & Omit<IBooking<BookingType.rail>, Exclude<BookingTypeKeys, "rail">>;
export type ILimoBooking = {
  limo: ILimoDetails[];
} & Omit<IBooking<BookingType.limo>, Exclude<BookingTypeKeys, "limo">>;
export type IVehicleBooking = {
  vehicleRental: IVehicleDetails[];
} & Omit<IBooking<BookingType.vehicleRental>, Exclude<BookingTypeKeys, "vehicleRental">>;
export type IFeeBooking = {
  fee: IFeeDetails[];
} & Omit<IBooking<BookingType.fee>, Exclude<BookingTypeKeys, "fee">>;
export type IMiscBooking = {
  misc: IMiscDetails[];
} & Omit<IBooking<BookingType.misc>, Exclude<BookingTypeKeys, "misc">>;
export type INoneBooking = {} & Omit<IBooking<BookingType.none>, BookingTypeKeys>;
export type IUnknownBooking = {} & Omit<IBooking<BookingType.unknown>, BookingTypeKeys>;

export type IHotelDetails = {
  address?: IHotelAddress;
  // YYYY-MM-DD nullable
  arrivalDate?: string;
  // probably arrivalDate
  checkInDate?: string;
  checkInTime?: string;
  // probably departureDate
  checkOutDate?: string;
  checkOutTime?: string;
  customerServiceNumber?: string;
  // YYYY-MM-DD nullable
  departureDate?: string;
  // level2
  folioName?: string;
  merchantName?: string;
  propertyPhoneNumber?: string;
  // Added details
  // I'm assuming this is customer? probably use renterName to match vehicle?
  renterName?: string;
  roomRate?: number;
  roomTax?: number;
};

export type IRailDetails = {
  arrivalDate?: string;
  // These additional values are added in the `travel` service
  departureDate?: string;
  destinationStation?: string;
  fare?: number;
  numberOfAdults?: number;
  numberOfChildren?: number;
  originStation?: string;
  // The following fields come directly from ACx level2
  passengerName?: string;
  serviceClass?: string;
  serviceProvider?: string;
  ticketNumber?: string;

  travelAgencyCode?: string;
  travelAgencyName?: string;
};

export type IVehicleDetails = {
  // The following fields come directly from ACx level2
  checkoutDate?: string;
  customerServiceNumber?: string;
  // Identifies special circumstances such as frequent renter
  programCode?: string;
  rentalAgreementNumber?: string;
  rentalClassID?: string;
  // derived from rentalClassID
  rentalClassName?: string;
  // derived from rentalClassID, need for policy
  rentalClassType?: string;
  // Additional properties from other sources
  // merchant name, or from TMC data
  rentalCompany?: string;
  // Where auto was rented
  rentalLocationCity?: string;
  // Country where the vehicle was rented
  rentalLocationCountry?: string;
  // Agency code, phone #, or address abbreviation used to identify the auto rental
  rentalLocationID?: string;
  // State or Province where auto was rented
  rentalLocationState?: string;
  rentalRate?: number;
  rentalRateIndicator?: RentalRateIndicator;
  renterName?: string;
  returnCity?: string;
  returnCountry?: string;
  returnDate?: string;
  returnLocationID?: string;
  returnState?: string;
  totalMiles?: number;
};

export type IAirfareDetails = {
  customerCode?: string;
  finalDestinationCity?: string;
  flightLegs?: IFlightDetails[];
  issueDate?: string;
  issuingCarrier?: string;
  // These additional values are added in the `travel` service
  issuingCarrierName?: string;
  // The following fields come directly from ACx level2
  passengerName?: string;
  ticketNumber?: string;
  totalFare?: number;
  totalFees?: number;
  totalTaxes?: number;
  travelAgencyCode?: string;
  travelAgencyName?: string;
};

export type IFlightDetails = {
  airlineName?: string;
  arrivalDate?: string;
  // If we have it, the timezone for the arrival
  arrivalTZ?: string;
  arrivalTime?: string;
  bookingWindow?: number | null | undefined;
  cabinClassLevel?: number;
  // The following fields come directly from level2
  carrierCode?: string;
  departureDate?: string;
  // If we have it, the timezone for the departure
  departureTZ?: string;
  departureTime?: string;
  destinationAirportCode?: string;

  destinationAirportCountry?: string;

  // These additional values are added in the `travel` service
  destinationAirportName?: string;
  fare?: number;
  fareBasisCode?: string;
  fee?: number;
  // ISO 8601 "PT2H5M"
  flightDuration?: string;
  flightNumber?: string;
  flightType?: FlightType;
  isOvernight?: boolean;
  originAirportCode?: string;
  originAirportCountry?: string;
  originAirportName?: string;

  serviceClassCode?: string;
  serviceClassName?: string;

  stopOverCode?: string;
  /**
   * @deprecated prefer departureDate
   * TODO: delete as part of https://centerid.atlassian.net/browse/TRAV-984
   * */
  travelDate?: string;
};

export type IFeeDetails = {
  type: Exclude<BookingType, BookingType.fee>;
  // TODO: specific details via https://centerid.atlassian.net/browse/TRAV-1668
};

export type IMiscDetails = {
  // TODO https://centerid.atlassian.net/browse/TRAV-1274 and https://centerid.atlassian.net/browse/TRAV-1669
};

export type ILimoDetails = {
  // TODO https://centerid.atlassian.net/browse/TRAV-1274
};

export type IBookingRecord = {
  /** @deprecated use merchantID instead */
  mcc?: string;
  merchantID?: string;
  /**
   * If possible, send merchantID instead and let the travel service get the booking type from the merchant record.
   * However, this is not deprecated because there are times when the user should override an `unknown` type.
   */
  type?: BookingType;
};

export type IBookingPatch = {
  op: string;
  path: string;
  value: any;
};

export enum FlightType {
  domestic = "domestic",
  international = "international",
  unknown = "",
}

/** String representation of the match type */
export enum MatchType {
  /** confidence >= 1.0 */
  perfect = "perfect",
  /** 0 < confidence < 1.0 */
  good = "good",
  /** confidence == 0 */
  none = "none",
}

export type IHotelAddress = {
  country: string;
  address?: string;
  address1?: string;
  address2?: string;
  address3?: string;
  address4?: string;
  address5?: string;
  city?: string;
  phone?: string;
  postalCode?: string;
  state?: string;
  taxID?: string;
};

/** Return the corresponding MatchType (confidence string) for a given confidence number */
export function getMatchType(confidence: number): MatchType {
  if (confidence >= 1) {
    return MatchType.perfect;
  }
  if (confidence > 0) {
    return MatchType.good;
  }
  return MatchType.none;
}
