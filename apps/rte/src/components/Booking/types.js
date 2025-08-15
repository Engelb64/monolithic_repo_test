export const BookingType = {
  airfare: "airfare",
  vehicleRental: "vehicleRental",
  hotel: "hotel",
  none: "none",
  unknown: "unknown",
};

export const SectionByBookingType = {
  [BookingType.airfare]: "Airfare",
  [BookingType.hotel]: "Lodging",
  [BookingType.vehicleRental]: "Car rental",
};
