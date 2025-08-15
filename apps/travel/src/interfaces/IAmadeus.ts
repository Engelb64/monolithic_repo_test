/**
 * https://developers.amadeus.com/self-service/category/air/api-doc/on-demand-flight-status
 **/
export type ISegment = {
  boardPointIataCode: string; // origin airport code
  offPointIataCode: string; // destination airport code
  scheduledSegmentDuration: string; // ISO 8601 "PT2H5M"
};

export type ILeg = {
  aircraftEquipment: {
    aircraftType: string;
  };
  // origin airport code
  boardPointIataCode: string;
  // destination airport code
  offPointIataCode: string;
  scheduledLegDuration: string; // ISO 8601 "PT2H5M"
};

export type IDepartureOrArrival = {
  timings: {
    qualifier: string; // "STA"
    value: string; // "2021-03-13T13:15+01:00"
    delays?: {
      // marked optional until we can confirm this is always present
      duration: string; // "PT25M"
    }[];
  }[];
  // marked optional until we can confirm this is always present
  gate?: { mainGate: string };
  // marked optional until we can confirm this is always present
  terminal?: { code: string };
};

export type IFlightInfo = {
  flightDesignator: {
    carrierCode: string; // iata carrier code
    flightNumber: number;
  };
  flightPoints: {
    iataCode: string;
    arrival?: IDepartureOrArrival;
    departure?: IDepartureOrArrival;
  }[];
  legs: ILeg[];
  // "2021-03-13",
  scheduledDepartureDate: string;
  segments: ISegment[];
  // "DatedFlight",
  type: string;
};

/**
 * https://developers.amadeus.com/self-service/category/air/api-doc/airline-code-lookup
 */
export type IAmadeusAirline = {
  businessName: string;
  commonName: string;
  iataCode: string;
  icaoCode: string;
  type: "airline";
};

export type IAmadeusAirlines = IAmadeusAirline[];

/**
 * https://developers.amadeus.com/self-service/category/air/api-doc/airport-and-city-search
 */
export type IAmadeusLocation = {
  address: {
    cityCode: string;
    cityName: string;
    countryCode: string;
    countryName: string;
    regionCode: string;
    stateCode: string;
  };
  analytics: any;
  detailedName: string;
  geoCode: {
    latitude: number;
    longitude: number;
  };
  iataCode: string;
  id: string;
  name: string;
  subType: "AIRPORT" | "CITY";
  timeZoneOffset: string;
  type: "location";
};

export type IAmadeusCredentials = {
  clientId: string;
  clientSecret: string;
  hostname?: "test" | "production" | void;
};
