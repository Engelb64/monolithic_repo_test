// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

// Record ID 1010
export type IACxRentalRecord = {
  CreditOrDebit: string; // C=Credit D=Debit
  BillingType: string; // C=Controlled Spending E=eCash E-not presently used
  RentalAgreementNumber: string; // Invoice Number of the original rental agreement
  RenterName: string; // Name of individual making the vehicle rental
  ReturnCity: string; // City where the vehicle was returned to rental agency
  ReturnState: string; // State where the vehicle was returned to rental agency
  RentalReturnCountry: string; // Country where the vehicle was returned to rental agency
  ReturnDate: string; // YYMMDD
  ReturnLocationID: string; // Agency code, phone #, or address abbreviation used to identify the auto rental return
  CheckoutDate: string; // YYMMDD
  CustomerServiceNumber: string; // Toll free number, customer service phone # to resolve questions or disputes
  RentalRateIndicator: string; // Daily, Weekly or Monthly
  RentalRate: string; // 9999999V99
  RatePerMileOrKilometers: string; // 9999999999V99
  TotalMiles: string; // Total miles or Kilometers Driven
  MaximumFreeMiles: string; // Free miles allowed for the duration of the rental
  MilesKilometerIndicator: string; // Indicates whether miles are M=Miles or K=Kilometers
  InsuranceIndicator: string; // Indicates whether the customer purchased insurance Y=Yes N=No or Blank
  VehicleInsuranceCharges: string; // 99999999999V99
  AdjustedAmount: string; // 99999999999V99 Miscellaneous charges were incurred after the vehicle was returned
  AdjustedAmountIndicator: string; // A=Drop off Charges B=Delivery Charges C=Parking Expenses D=Extra Hours E=Violations X=Multiple charges of the above Space=Unknown or no additional charges
  ProgramCode: string; // Identifies special circumstances such as frequent renter
  RentalLocationCity: string; // Where auto was rented
  RentalLocationStateProvince: string; // State or Province where auto was rented
  RentalLocationCountry: string; // Country where the vehicle was rented
  RentalLocationID: string; // Agency code, phone #, or address abbreviation used to identify the auto rental
  RentalClassID: string; // Classification of the vehicle, midsize, luxury, etc
  CommodityCode: string; // Identifier assigned by the acceptor that best categorizes the items being purchased Left Justified
  TaxAmountIndicator1: string; // Comdata - Ac Data AC18/AC19
  TaxAmount1: string; // 9999999v99
  TaxRate1: string; // v99999
  TaxTypeIdentifier1: string; // Indicates type of tax collected
  CardAcceptorTaxID1: string; // ID# used by card acceptor with the taxing authority relating to a specific tax amount
  TaxAmountIndicator2: string; // Y= Tax included in total purchase amount N=Tax not included in total purchase amount
  TaxAmount2: string; // 9999999v99
  TaxRate2: string; // v99999
  TaxTypeIdentifier2: string; // Indicates type of tax collected
  CardAcceptorTaxID2: string; // ID# used by card acceptor with the taxing authority relating to a specific tax amount
  TaxAmountIndicator3: string; // Y= Tax included in total purchase amount N=Tax not included in total purchase amount
  TaxAmount3: string; // 9999999v99
  TaxRate3: string; // v99999
  TaxTypeIdentifier3: string; // Indicates type of tax collected
  CardAcceptorTaxID3: string; // ID# used by card acceptor with the taxing authority relating to a specific tax amount
  TaxExemptIndicator: string; // Blank or 0 = Not applicable; 1 = Tax Exempt
  NoShowIndicator: number; // 0= Not applicable; 1 = No show transaction amount due
  DaysRented: string; // Number of days Rented
  WeeklyRentalAmount: string; // 9999999999V99 Amount charged for a 7 day rental period
  TotalAuthorizedAmount: string; // 9999999999V99 Amount reserved to cover the anticipated charges
  OneWayDropOffCharges: string; // 9999999999V99 Charges for not returning a vehicle
  RegularMileageCharge: string; // 9999999999V99 Amount charged for regular miles traveled during vehicle rental
  ExtraMileageCharge: string; // 9999999999V99 Charge for extra miles exceeding maximum allowed
  LateCharge: string; // 9999999999V99 Return charges after anticipated date of return
  FuelCharge: string; // 9999999999V99 Charges for amount of fuel used during rental
  TowingCharges: string; // 9999999999V99 Charge for towing the rental vehicle
  ExtraCharges: string; // 9999999999V99 Charge for any extra charges
  OtherCharges: string; // 9999999999V99 Charge for any other charges
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
