// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

// Record ID 1001
export type IACxSummaryRecord = {
  SystemNetworkProcessedTransaction: string; // C=Comdata M=MasterCard
  CustomerCorporateCodeOrNumber: string; // Customer Corporate Code or Number
  AccountCode: string; // XX999 or X-XXX
  CustomerID: string; // Currently Left Justified- 5 bytes Alpha Numeric or blank (ie.. 02563, 95623, AYG45 ) no zero padding
  CreditOrDebit: string; // C=Credit D=Debit
  BillingType: string; // C=Controlled Spending E=eCash B = Both
  SourceCurrencyCode: string; // MasterCard currency code from any country (Point of Sale Currency)
  BillingAndReportingCurrencyCode: string; // US = 840; Canada = 124 (How Comdata Customer is billed by Comdata )
  ConversionRate: string; // 99V99999999 (Merchant to the Company) Rate estimated by MasterCard
  AutomatedTransaction: string; // Y=Automated or swiped N=Keyed Blank=Unknown
  TransactionDate: string; // YYMMDD - Date transaction takes place, unknown year defaults to 01/01/YY YY = current year
  TransactionTime: string; // HHMMSS - Transaction time based on customer setup, See byte 448 for time type. Unknown time defaults to 23:59:59
  PostedDate: string; // YYMMDD - Date Comdata receives transaction and posts
  PostedTime: string; // HHMMSS - Time Comdata receives transaction to post (Uses Central Time Zone)
  AdjustedTransactionNumber: number; // Comes from FMLOG
  AdjustedTransactionDate: string; // YYMMDD Comes from FMLOG
  Invoiced: string; // Y= Yes N=No - AC18/29 = N AC19/30 = Y
  CycleDateOrInvoiceDate: string; // YYMMDD - Compile Date
  PaymentDueDate: string; // YYMMDD - Due Date set by terms in GEAC AC19/30 Only
  InternalTransactionNumber: string; // Comdata invoice number assigned each day
  ControlNumber: number; // Comdata Control number
  MerchantInvoiceNumber: string; // Blank is valid - Service Center Invoice Number if Comdata Direct
  BankcardAuthorizationNumber: number; // Comdata Authorization to MasterCard; MasterCard only field - same number in XCMH 99965 for force post items
  BillingFlag: string; // F=Funded Blank=see product addendums
  TotalAmountDueNet: string; // 999999999V99 (Includes Gross Cost - Net Merchant Discount - Net Comdata Rebate + Transaction Fees for that entire transaction)
  LegacyDiscountAmount: string; // 99999V99 DEPRECATED FIELD (truncation problem) use bytes 428-436
  TransactionFees: string; // 999999V99
  ReportingLevel: string; // F= Full L=Limited N=None Default=None In the IPM first presentment data, if the location passes a product code in data element 623 it is reported as an L=Limited.
  CardNumber: string; // Comdata Issued Card number
  MerchantCode: string; // Left Justified - MC901 for MasterCard - For Comdata Direct Service Center assigned to that transaction
  MultipleTransactionSameDayException: string; // Comdata - Ac Data AC18/AC19
  AfterHoursException: string; // If Yes =Y No=Blank Host sets - FMLog off hours warning
  DailyDollarLimitExceededException: string; // If Yes =Y No=Blank
  DailyTransactionLimitExceededException: string; // If Yes =Y No=Blank
  WeekendService: string; // If Yes =Y No=Blank
  DuplicateTransaction: string; // If Yes =Y No=Blank
  IDMatchNumber: string; // Number to match the Auth wth AC Data.
  ReeferHours: number; // Comdata Direct only - comes from FMLOG
  FleetCardPrompting: string; // 1= ID/Odometer 2=Vehicle/Odometer 3= Driver ID/Odometer 4= Odometer 5= None; Cust F6 or Card F11
  FleetCardRestrictFlag: string; // 1= Fuel Products; 2=Fuel Only; Blank if Product Code = A25 - Product code is in the 1006 Comes from FMLOG
  NotLimitedNetworkLocationFlag: string; // Y= In Network; N=Out of Network or No Network set-up; Blank if Product Code = A25
  CheaperFuelAvailable: string; // Y=Yes N=No or blank Comes from FMLOG
  Filtered: string; // Y=Yes N=No Y=Filtered transaction from the database, T = Data integrity failed - discount could not be calculated
  MerchantAddendum1002: number; // Number of Addendums attached to this record May be zero or one occurrence
  CardVehicleAddendum1003: number; // Number of Addendums attached to this record May be zero or one occurrence
  CardAddress1004: number; // Number of Addendums attached to this record May be zero or one occurrence
  Hierarchy1005: number; // Number of Addendums attached to this record May be zero or one occurrence
  ProductDetail1006: number; // Number of Addendums attached to this record May be up to 999 occurrences
  CostPlus1007: number; // Number of Addendums attached to this record May be zero or one occurrence
  SecurityAddendum1008: number; // Number of Addendums attached to this record May be zero or one occurrence
  Hotel1009: number; // Number of Addendums attached to this record May be zero or one occurrence
  Rental1010: number; // Number of Addendums attached to this record May be zero or one occurrence
  CorporateCardPurchaseSummary1011: number; // Number of Addendums attached to this record May be zero or one occurrence
  PhoneAddendum1012: number; // Number of Addendums attached to this record May be zero or one occurrence
  ECashAddendum1013: number; // Number of Addendums attached to this record May be zero or one occurrence
  AdjustmentsAndPaymentsAddendum1014: number; // Number of Addendums attached to this record May be zero or one occurrence
  PassengerTicketAddendum1015: number; // Number of Addendums attached to this record May be zero or one occurrence
  TripLegDetailItineraryAddendum1016: number; // Number of Addendums attached to this record May be up to 999 occurrences
  GLCodeAddendum1017: number; // Number of Addendums attached to this record May be up to 999 occurrences
  AviationFuelAddendum1018RETIRED: number; // Number of Addendums attached to this record May be zero or one occurrence
  MobileFuelAddendum1019: number; // Number of Addendums attached to this record May be zero or one occurrence
  PropaneAddendum1020: number; // Number of Addendums attached to this record May be zero or one occurrence
  TemporaryServicesAddendum1021: number; // Number of Addendums attached to this record May be up to 999 occurrences
  ComdataDiscountDetail2006: number; // Number of 2006 Addendums attached to this record
  RailAddendum: number; // Number of Addendums attached to this record May be up to 999 occurrences
  ShippingAddendum: number; // Number of Addendums attached to this record May be up to 999 occurrences
  TravelAgencyAddendum: number; // Number of Addendums attached to this record May be up to 999 occurrences
  HealthCareAddendum: number; // Number of Addendums attached to this record May be up to 999 occurrences
  FillerForNewAddendums: number; // spaces
  TransactionWasNotAuthorizedForcedPostByMerchant: number; // Y=Yes N=No No auth at POS- force post when settled with MasterCard.
  VirtualTemporaryDifferentThanDollarAmountAssignedToCard: number; // Y=Yes Blank or N=No Yes = If there is one transaction and the full amount assigned is NOT used. No = If there is one transaction and all of the amount IS used.
  CustomerPONumber: number; // Comdata Direct or Virtual Card Purchase Order Number
  VirtualCardTotalPartsCost: string; // 9999999v99
  VirtualCardTotalLaborCost: string; // 9999999v99
  VirtualCardTotalTaxCost: string; // 9999v99
  VirtualCardMiscellaneousCost: string; // 9999999v99
  AccountLevelDefaultGLCodeAssignment: string; // Y=Bypass GL Code Process for this transaction N or Blank = not applicable All A26 product codes will be flagged with a "Y"
  OriginalTransactionId: string; // Populated on AC00024 records only
  SaturdayExceptionFlag: string; // Y=Yes
  SundayExceptionFlag: string; // Y=Yes
  InternationalFlag: string; // Y=Yes, transaction is cross borders
  HierarchyID: string; //
  Node: string; //
  ChargebackRepresentmentFlag: string; //
  DiscountAmount: string; // 9999999V99 (will have value if Discount Indicator = N, reflects discounts from either network) (Comdata Program Discounts)
  RebateAmount: string; // 9999999V99 (will have value if Rebate Indicator = N reflects rebates from either network)
  RebateIndicator: string; // N = Net or C = Credited later via other methods, or blank ( "C" will not post values in the amount field )
  DiscountIndicator: string; // N = Net or C = Credited later via other methods, or blank ( "C" will not post values in the amount field )
  TransactionTimeIndicator: string; // UTC= Universal GMT Time, CST = Central Standard Time, MPT = Merchant Purchase Time, UNK = Unknown Time sent from Merchant
  CrossBorderFee: string; // Cross Border Fee charged when card is used outside base currency of the account
  PYTXNDAddendum: string; //
  EINVTXNAddendum: string; //
  EINVPRTYAddendum: string; //
  ICACode: string; // A = ICA 7903, ‘B’ = ICA 13638 and blank = proprietary transaction.
  CardToken: string; // Token number Card Xref
  CustomerID2: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
