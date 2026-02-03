export enum RentalRateIndicator {
  Daily = "D",
  Weekly = "W",
  Monthly = "M",
  Unknown = "U",
  None = "",
}

export type ILevel2Rental = {
  rentalRateIndicator: RentalRateIndicator;
  checkoutDate?: string;
  customerServiceNumber?: string;
  // Identifies special circumstances such as frequent renter
  programCode?: string;
  // YYMMDD
  rentalAgreementNumber?: string;
  rentalClassID?: string;
  // Where auto was rented
  rentalLocationCity?: string;
  // Country where the vehicle was rented
  rentalLocationCountry?: string;
  // Agency code, phone #, or address abbreviation used to identify the auto rental
  rentalLocationID?: string;
  // State or Province where auto was rented
  rentalLocationState?: string;
  rentalRate?: number;
  renterName?: string;
  returnCity?: string;
  returnCountry?: string;
  returnDate?: string;
  returnLocationID?: string;
  returnState?: string;
  totalMiles?: number;
};
