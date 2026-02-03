/*
+ Travel Date
+ Carrier Code
+ Service Class Code
+ City of Origin/AirportCode
+ City of Destination/Airport Cod
+ Stop Over Code
+ Fare Basis Code
+ Flight Number
+ Passenger Name
+ Ticket Number
+ Issuing Carrier
+ Customer Code
+ Issue Date
+ Travel Agency Code
+ Travel Agency Name
+ Total Fare
+ Total Taxes
+ Total Fees
*/

export type ILevel2Flight = {
  arrivalTime?: string;
  carrierCode?: string;
  departureTime?: string;
  destinationAirportCode?: string;
  fare?: number;
  fareBasisCode?: string;
  fee?: number;
  flightNumber?: string;
  originAirportCode?: string;
  serviceClassCode?: string;
  stopOverCode?: string;
  travelDate?: string;
};

export type ILevel2Airfare = {
  customerCode?: string;
  finalDestinationCity?: string;
  flightLegs?: ILevel2Flight[];
  issueDate?: string;
  issuingCarrier?: string;
  passengerName?: string;
  ticketNumber?: string;
  totalFare?: number;
  totalFees?: number;
  totalTaxes?: number;
  travelAgencyCode?: string;
  travelAgencyName?: string;
};
