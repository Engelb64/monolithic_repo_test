/**
 * Enum that maps common property names to the deeply nested property location in a PNR
 */
export enum CarPNRDataMap {
  /** when auto was rented/picked up */
  checkoutDate = "pnrDetails.carPnr.carReservationDetails.pickupDetails.pickupDateTime.iso8601",
  rentalAgreementNumber = "pnrDetails.carPnr.carReservationDetails.vendorConfirmationId",
  customerServiceNumber = "pnrDetails.carPnr.carReservationDetails.",
  rentalCompany = "pnrDetails.carPnr.carDetails.carVendor.name",
  rentalCompanyCode = "pnrDetails.carPnr.carDetails.carVendor.code",
  /** where auto was rented */
  rentalLocationCity = "pnrDetails.carPnr.carReservationDetails.pickupDetails.pickupLocation.address.locality",
  /** State or Province where auto was rented */
  rentalLocationState = "pnrDetails.carPnr.carReservationDetails.pickupDetails.pickupLocation.address.administrativeArea",
  /** Country where the vehicle was rented */
  rentalLocationCountry = "pnrDetails.carPnr.carReservationDetails.pickupDetails.pickupLocation.address.regionCode",
  /* Agency code, phone #, or address abbreviation used to identify the auto rental */
  rentalLocationID = "pnrDetails.carPnr.carReservationDetails.pickupDetails.pickupLocation.address.locationCode",
  /** Usually ACRISS, but maybe national depending on upstream source */
  rentalClassID = "pnrDetails.carPnr.carDetails.carTypeCode",
  /** not available; is "Unknown" at prod dump samples */
  rentalRateIndicator = "pnrDetails.carPnr.carReservationDetails.carRateDetails.rateType",
  // not available
  // _rentalRate= number,
  /** where auto was dropped off */
  returnCity = "pnrDetails.carPnr.carReservationDetails.dropOffDetails.dropOffLocation.address.locality",
  /** State or Province where auto was dropped off */
  returnState = "pnrDetails.carPnr.carReservationDetails.dropOffDetails.dropOffLocation.address.administrativeArea",
  /** Country where the vheicle was dropped off */
  returnCountry = "pnrDetails.carPnr.carReservationDetails.dropOffDetails.dropOffLocation.address.regionCode",
  returnDate = "pnrDetails.carPnr.carReservationDetails.dropOffDetails.dropOffDateTime.iso8601",
  returnLocationID = "pnrDetails.carPnr.carReservationDetails.dropOffDetails.dropOffLocation.address.locationCode",
  /** derived from rentalClassID from Level2Data, but is already normalized in Spotnana */
  rentalClassName = "pnrDetails.carPnr.carDetails.displayName",
  /** total amount provided by suppliers */
  rentalRateArray = "pnrDetails.carPnr.carReservationDetails.carRateDetails.carRateComponents",
  // _programCode= string, // Identifies special circumstances such as frequent renter
  // _renterName= string,
}

export enum AirPNRDataMap {
  /** in TMCTrips.splitAirPnrByTraveler(), we split the passengers */
  ticketNumber = "pnrDetails.airPnr.ticketInfos[0].ticketNumber",
  bookerInfoRole = "pnrDetails.bookingHistory.bookerInfo.role",
  /** passenger Infos */
  paxInfos = "pnrDetails.airPnr.paxInfos",
  farePerPaxFromPaxInfo = "pnrDetails.airPnr.paxInfos[0].farePerPax",
  /** array of all tickets */
  ticketInfo = "pnrDetails.airPnr.ticketInfos",
  /** not available if ticketNumber is not set */
  fareFromTicketInfo = "pnrDetails.airPnr.ticketInfos[0].amount",
  /** if bookerInfoRole is AGENT, & passenger list is >1,
   * totalFareInfo could be the sum of all tickets / expenses incurred, since 1 ticket = 1 expense
   * */
  totalFareInfo = "pnrDetails.airPnr.totalFareInfo",
  flightLegs = "pnrDetails.airPnr.itineraryInfo.legs",
}

export enum HotelPNRDataMap {
  /** Hotel Name */
  hotelName = "pnrDetails.hotelPnr.hotelInfo.name",
  /** Hotel Chain Code */
  hotelChainCode = "pnrDetails.hotelPnr.hotelInfo.hotelChainCode",
  /** checkin/checkout dates and times */
  bookingCheckinInfo = "pnrDetails.hotelPnr.reservationInfo.bookingInfo",
  hotelPhone = "pnrDetails.hotelPnr.hotelInfo.phone",
  roomRate = "pnrDetails.hotelPnr.reservationInfo.roomInfos[0].roomRateInfo.totalRate.base.convertedAmount",
  roomTax = "pnrDetails.hotelPnr.reservationInfo.roomInfos[0].roomRateInfo.totalRate.tax.convertedAmount",
  confirmationNumber = "pnrDetails.hotelPnr.reservationInfo.bookingInfo.vendorConfirmationNumber",
}

export enum CommonPNRProperties {
  /** traveler first name */
  renterFirstName = "travelerDetails[0].travelerInfo.user.name.given",
  /** traveler last name */
  renterLastName = "travelerDetails[0].travelerInfo.user.name.family1",
  /** traveler email */
  renterEmail = "travelerDetails[0].travelerInfo.user.email",
  // SPENDER
  bookingDate = "createdAt.iso8601",
  /** booker/spender's email */
  bookerEmail = "bookingHistory[0].bookingInfo.email",
  /** booker/spender's name */
  bookerName = "bookingHistory[0].bookingInfo.name",
}
