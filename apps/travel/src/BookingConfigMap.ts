import * as _ from "lodash";

import {
  AllowedBookingTypeKeys,
  BookingDataSource,
  type IAirfareDetails,
  type IBooking,
  type IFeeDetails,
  type IFlightDetails,
  type IHotelDetails,
  type ILimoDetails,
  type IMiscDetails,
  type IRailDetails,
  type IVehicleDetails,
} from "@core/center-sdk";

import type { IProjectedBooking } from "./Booking";

export type IBookingsBySource = {
  [BookingDataSource.amadeus]: null | Partial<IBooking>;
  [BookingDataSource.level2]: null | IBooking;
  [BookingDataSource.spotnana]: null | IBooking;
  [BookingDataSource.user]: null | Partial<IBooking>;
};

// Used to re-map all properties of a type as non-optional, and set each to
// be a BookingDataSource[];
type ConfigMap<T> = {
  [key in keyof T]-?: BookingDataSource[];
};

/**
 * If you ever need to re-generate all possible values used in the config map in S3,
 * you will have to use `ExpandRecursively` from:
 * https://stackoverflow.com/questions/57683303/how-can-i-see-the-full-expanded-contract-of-a-typescript-type
 *
 * Additionally, you will need to apply the noErrorTruncation and defaultMaximumTruncationLength changes from:
 * https://stackoverflow.com/questions/53113031/how-to-see-a-fully-expanded-typescript-type-without-n-more-and/53131824#53131824
 */
export type IBookingConfigMap = {
  _search: ConfigMap<IProjectedBooking["_search"]>;
  airfare: Omit<ConfigMap<IAirfareDetails>, "flightLegs"> & {
    flightLegs: ConfigMap<IFlightDetails>;
  };
  bookerUserID: BookingDataSource[];
  confirmationNumber: BookingDataSource[];
  expenseID: BookingDataSource[];
  fee: ConfigMap<IFeeDetails>;
  hotel: ConfigMap<IHotelDetails>;
  isCredit: BookingDataSource[];
  isOOP: BookingDataSource[];
  isUnmanaged: BookingDataSource[];
  limo: ConfigMap<ILimoDetails>;
  misc: ConfigMap<IMiscDetails>;
  rail: ConfigMap<IRailDetails>;
  spenderUserID: BookingDataSource[];
  tmc: Omit<ConfigMap<IBooking["tmc"]>, "isLocked">;
  transaction: ConfigMap<IBooking["transaction"]>;
  type: BookingDataSource[];
  userID: BookingDataSource[];
  vehicleRental: ConfigMap<IVehicleDetails>;
};

export const defaultPriorityMap: BookingDataSource[] = [
  BookingDataSource.user,
  BookingDataSource.spotnana,
  BookingDataSource.amadeus,
  BookingDataSource.level2,
];

// We need a concrete object to loop over in order to build the mapped IBooking.
// This will also ensure that typescript can validate the property names, and gives
// us a way to validate the format of the imported configMap.
const defaultConfigMap: IBookingConfigMap = {
  // We need to be very specific here
  expenseID: [BookingDataSource.level2, BookingDataSource.user], // user data should only be for OOP but ensure card data always overrides
  type: [BookingDataSource.spotnana, BookingDataSource.user, BookingDataSource.level2],
  isUnmanaged: [BookingDataSource.spotnana, BookingDataSource.user, BookingDataSource.level2], // existence of TMC data should override user "managed" preference
  isCredit: [BookingDataSource.level2, BookingDataSource.spotnana],
  isOOP: [BookingDataSource.level2, BookingDataSource.user, BookingDataSource.spotnana], // Possible for a booking to have only one of these, so include all.
  bookerUserID: [BookingDataSource.spotnana],
  spenderUserID: [BookingDataSource.level2, BookingDataSource.spotnana],
  userID: [BookingDataSource.spotnana, BookingDataSource.level2], // level2 doesn't have reliable data to identify traveler
  confirmationNumber: [BookingDataSource.spotnana, BookingDataSource.level2],
  transaction: {
    amount: [BookingDataSource.level2, BookingDataSource.spotnana, BookingDataSource.user],
    cardID: [BookingDataSource.level2, BookingDataSource.spotnana],
    cardLast4: [BookingDataSource.level2, BookingDataSource.spotnana],
    createdDateTime: [BookingDataSource.level2, BookingDataSource.spotnana, BookingDataSource.user],
    expenseStatus: [BookingDataSource.level2],
    hasLevel2: [BookingDataSource.level2], // user source also includes this data but we want to ignore it
    isSettled: [BookingDataSource.level2, BookingDataSource.user],
    mcc: [BookingDataSource.user, BookingDataSource.level2, BookingDataSource.spotnana],
    merchantID: [BookingDataSource.user, BookingDataSource.level2, BookingDataSource.spotnana],
    merchantName: [BookingDataSource.user, BookingDataSource.level2, BookingDataSource.spotnana],
  },
  tmc: {
    bookingID: [BookingDataSource.spotnana],
    hasTMC: [BookingDataSource.spotnana],
    tmcName: [BookingDataSource.spotnana],
    tripID: [BookingDataSource.spotnana],
    usesSharedPaymentCard: [BookingDataSource.spotnana],
  },
  _search: {
    otherAmounts: [BookingDataSource.level2, BookingDataSource.spotnana],
  },
  // The rest should be ok with default values
  airfare: {
    customerCode: defaultPriorityMap,
    finalDestinationCity: defaultPriorityMap,
    issueDate: defaultPriorityMap,
    issuingCarrier: defaultPriorityMap,
    issuingCarrierName: defaultPriorityMap,
    passengerName: defaultPriorityMap,
    ticketNumber: defaultPriorityMap,
    totalFare: defaultPriorityMap,
    totalFees: defaultPriorityMap,
    totalTaxes: defaultPriorityMap,
    travelAgencyCode: defaultPriorityMap,
    travelAgencyName: defaultPriorityMap,
    flightLegs: {
      airlineName: defaultPriorityMap,
      arrivalDate: defaultPriorityMap,
      arrivalTime: defaultPriorityMap,
      arrivalTZ: defaultPriorityMap,
      bookingWindow: defaultPriorityMap,
      cabinClassLevel: defaultPriorityMap,
      carrierCode: defaultPriorityMap,
      departureDate: defaultPriorityMap,
      departureTime: defaultPriorityMap,
      departureTZ: defaultPriorityMap,
      destinationAirportCode: defaultPriorityMap,
      destinationAirportCountry: defaultPriorityMap,
      destinationAirportName: defaultPriorityMap,
      fare: defaultPriorityMap,
      fareBasisCode: defaultPriorityMap,
      fee: defaultPriorityMap,
      flightDuration: defaultPriorityMap,
      flightNumber: defaultPriorityMap,
      flightType: defaultPriorityMap,
      isOvernight: defaultPriorityMap,
      originAirportCode: defaultPriorityMap,
      originAirportCountry: defaultPriorityMap,
      originAirportName: defaultPriorityMap,
      serviceClassCode: defaultPriorityMap,
      serviceClassName: defaultPriorityMap,
      stopOverCode: defaultPriorityMap,
      /** @deprecated */
      travelDate: defaultPriorityMap,
    },
  },
  fee: {
    type: defaultPriorityMap,
  },
  hotel: {
    address: defaultPriorityMap,
    arrivalDate: defaultPriorityMap,
    checkInDate: defaultPriorityMap,
    checkInTime: defaultPriorityMap,
    checkOutDate: defaultPriorityMap,
    checkOutTime: defaultPriorityMap,
    customerServiceNumber: defaultPriorityMap,
    departureDate: defaultPriorityMap,
    folioName: defaultPriorityMap,
    merchantName: defaultPriorityMap,
    propertyPhoneNumber: defaultPriorityMap,
    renterName: defaultPriorityMap,
    roomRate: defaultPriorityMap,
    roomTax: defaultPriorityMap,
  },
  limo: {
    /* to be filled in later once we have a schema */
  },
  misc: {
    /* to be filled in later once we have a schema */
  },
  rail: {
    arrivalDate: defaultPriorityMap,
    departureDate: defaultPriorityMap,
    destinationStation: defaultPriorityMap,
    fare: defaultPriorityMap,
    numberOfAdults: defaultPriorityMap,
    numberOfChildren: defaultPriorityMap,
    originStation: defaultPriorityMap,
    passengerName: defaultPriorityMap,
    serviceClass: defaultPriorityMap,
    serviceProvider: defaultPriorityMap,
    ticketNumber: defaultPriorityMap,
    travelAgencyCode: defaultPriorityMap,
    travelAgencyName: defaultPriorityMap,
  },
  vehicleRental: {
    checkoutDate: defaultPriorityMap,
    customerServiceNumber: defaultPriorityMap,
    programCode: defaultPriorityMap,
    rentalAgreementNumber: defaultPriorityMap,
    rentalClassID: defaultPriorityMap,
    rentalClassName: defaultPriorityMap,
    rentalClassType: defaultPriorityMap,
    rentalCompany: defaultPriorityMap,
    rentalLocationCity: defaultPriorityMap,
    rentalLocationCountry: defaultPriorityMap,
    rentalLocationID: defaultPriorityMap,
    rentalLocationState: defaultPriorityMap,
    rentalRate: defaultPriorityMap,
    rentalRateIndicator: defaultPriorityMap,
    renterName: defaultPriorityMap,
    returnCity: defaultPriorityMap,
    returnCountry: defaultPriorityMap,
    returnDate: defaultPriorityMap,
    returnLocationID: defaultPriorityMap,
    returnState: defaultPriorityMap,
    totalMiles: defaultPriorityMap,
  },
};

/**
 * This function stitches together a single IBooking from multiple source-specific projections,
 * prioritizing individual property values based on the sources in configMap.
 */
export function stitchBookingProjections(
  booking: IProjectedBooking,
  sources: IBookingsBySource,
  configMap?: IBookingConfigMap,
): IProjectedBooking {
  // TODO: Use this to build the `sourceIDs` list
  const _configMap = configMap ?? defaultConfigMap;
  // The `path` property here is for debugging purposes.
  const walk = (allsources: { [key in BookingDataSource]?: any }, _path?: string) => {
    // Filter out any sources that don't have data.
    const sourcesFiltered = _.omitBy(allsources, (s) => s === undefined || s === null);
    // Return a callback function specific to this new list of courses
    return (nestedMap, key) => {
      // Map a single value (of any kind)
      if (Array.isArray(nestedMap)) {
        for (const source of nestedMap) {
          const value = sourcesFiltered[source]?.[key];
          if (value !== undefined && value !== null) {
            return value;
          }
        }
        return null;
      }
      // If nestedMap is an object, the booking property will either be a nested
      // object, or an array of nested objects, so we'll need to recurse.
      const nestedSources = _.omitBy(
        _.mapValues(sourcesFiltered, (source) => source[key]),
        (s) => s === undefined || s === null,
      );
      const path = _path ? `${_path}.${key}` : key;
      // Look at the first non-null value in the sources list to so we can decide what to do based on its type.
      const firstValue = Object.values(nestedSources).find(
        (data) => data !== null && data !== undefined,
      );
      // No more data to process, so just return the null/undefined final value.
      if (firstValue === null || firstValue === undefined) {
        return firstValue;
      }
      // If this is an array, we'll need to loop over the entries and recurse into them.
      if (Array.isArray(firstValue)) {
        const arrayValue = [];
        // find the length of the longest flight leg array
        const maxLength = _.max(_.map(nestedSources, (source) => source?.length || 0));
        for (let i = 0; i < maxLength; i++) {
          const arraySources = _.mapValues(nestedSources, (source) => source?.[i]);
          // @ts-expect-error TS2322
          arrayValue[i] = _.mapValues(nestedMap, walk(arraySources as any, `${path}[${i}]`));
        }
        return arrayValue;
      }
      // Othwerwise, this is a nested object that we can just recurse into directly
      return _.mapValues(nestedMap, walk(nestedSources as any, path));
    };
  };
  // Walk and map out all of the values.
  const mappedBooking = _.mapValues(_configMap, walk(sources)) as unknown as IProjectedBooking;
  // Copy over specific values that are allowed to be mapped
  booking.expenseID = mappedBooking.expenseID;
  booking.type = mappedBooking.type ?? booking.type;
  if (AllowedBookingTypeKeys.includes(booking.type as any)) {
    booking[booking.type] = mappedBooking[booking.type];
  }
  booking.bookerUserID = mappedBooking.bookerUserID ?? booking.bookerUserID;
  booking.spenderUserID = mappedBooking.spenderUserID ?? booking.spenderUserID;
  booking.userID = mappedBooking.userID ?? booking.userID;
  booking.transaction = mappedBooking.transaction;
  booking.transaction.hasLevel2 = !!booking.transaction.hasLevel2; // ensure this is a boolean, not just null
  booking.tmc = mappedBooking.tmc;
  booking.tmc.hasTMC = !!booking.tmc.hasTMC; // ensure this is a boolean, not just null
  booking.isUnmanaged = booking.isUnmanaged ?? !!mappedBooking.isUnmanaged; // ensure this is a boolean, not just null
  booking.isCredit = mappedBooking.isCredit;
  booking.isOOP = mappedBooking.isOOP ?? booking.isOOP;
  booking._search = mappedBooking._search;
  booking.confirmationNumber = mappedBooking.confirmationNumber;
  return booking;
}
