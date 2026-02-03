// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

export type IACxProductDetailRecord = {
  CreditOrDebit: string; // C=Credit D=Debit
  ServiceType: string; // F= Full Service M=Mini Service S=Self Service T=Terminal W=Mobile Refueler or Wet Hoser
  BillingFlag: string; // F=Funded D=Direct Bill T=Terminal
  ProductCode: string; // See Table of Product Codes
  ProductDescription: string; // See Table of Product Codes for description
  ProductQuantity: string; // 999999v999999
  ProductPriceNetDue: string; // 99999v99999
  ProductTotalCostNetDue: string; // 9999999v99
  MerchantDiscountIndicator: string; // N = Net or C = Invoice Credit (From Comdata's Discount program only)
  MerchantDiscountAmountNet: string; // 9999999v99 Field will have value if Merchant Discount Indicator = N else zero's sent
  CommodityCode: string; // Identifier assigned by the acceptor that best categorizes the items being purchased Left Justified
  TaxAmountIndicator1: string; // Y= Tax included in total purchase amount N=Tax not included in total purchase amount
  TaxAmount1: string; // 9999999V99
  TaxRate1: string; // v99999
  TaxID1: string; // Indicates type of tax collected, uses MasterCard Codes
  CardAcceptorTaxID1: string; // ID # used by the Card Acceptor with the taxing authority relating to a specific tax amount
  TaxAmountIndicator2: string; // Y= Tax included in total purchase amount N=Tax not included in total purchase amount
  TaxAmount2: string; // 9999999V99
  TaxRate2: string; // v99999
  TaxID2: string; // Indicates type of tax collected
  CardAcceptorTaxID2: string; // ID # used by the Card Acceptor with the taxing authority relating to a specific tax amount
  TaxAmountIndicator3: string; // Y= Tax included in total purchase amount N=Tax not included in total purchase amount
  TaxAmount3: string; // 9999999V99
  TaxRate3: string; // v99999
  TaxID3: string; // Indicates type of tax collected, uses MasterCard Codes
  CardAcceptorTaxID3: string; // ID # used by the Card Acceptor with the taxing authority relating to a specific tax amount
  TaxAmountIndicator4: string; // Y= Tax included in total purchase amount N=Tax not included in total purchase amount
  TaxAmount4: string; // 9999999V99
  TaxRate4: number; // Comdata - Ac Data AC18/AC19
  TaxID4: string; // Indicates type of tax collected, uses MasterCard Codes.
  CardAcceptorTaxID4: string; // ID # used by the Card Acceptor with the taxing authority relating to a specific tax amount
  TotalTaxAmountIndicator: string; // Y= Tax included in total purchase amount N=Tax not included in total purchase amount
  TotalTaxAmount: string; // 9999999V99
  TotalTaxRate: string; // v99999
  TotalTaxID: string; // TTL
  TotalTaxCardAcceptorTaxID: string; // ID # used by the Card Acceptor with the taxing authority relating to a specific tax amount
  TaxExemptIndicator: string; // Blank or 0 = Not applicable; 1 = Tax Exempt
  GrossPrice: string; // 999999v999999
  GrossTotalCost: string; // 99999999v99
  ProductTypeCode: string; // F=Fuel P=Product C=Credit X=Other
  BasePricePerUnit: string; // 99v999 Component data for Mobile Fuel
  DeliveryFee: string; // 99v999 Component data for Mobile Fuel
  TotalTaxPPU: string; // 99v999 Component data for Mobile Fuel
  OdometerReading: number; // 9999999
  PreviousOdometerReading: number; // 999999
  YearToDateMPG: string; // 99V99
  MPGForThisFillUp: string; // 99V99
  MilesDriven: number; // 999999
  CostPerMile: string; // 999v99
  TrailerHubReading: string; // 999999V9
  _10062006RecordKey: string; //
  AlternateTaxID: string; // Card Acceptor's Tax ID Number
  ItemDiscountRate: string; // 999999v999999 Each items discount amount divided by item gross total cost
  TypeOfSupply: number; // 00=Goods 01=Services
  UniqueVATInvoiceReferenceNumber: string; // Additional sub element used to identify the Value Added Tax invoice or tax receipt Not presently populated
  CustomerMiscNumber: string; // Mobile Fuel miscellaneous number / Aviation Product Reference(Trim to LEN 17)
  UnitOfMeasure: string; // Only appears for MasterCard Corporate fleet cards and is a 1-digit code. G=Gallon, L=Liter, P=Pound, K=Kilo, I=Imperial Gallon T=Tank C=Canister Q=Quart Space is unapplicable
  TankCapacityException: string; // Y=Yes N=No or blank
  MilesPerGallonException: string; // Y=Yes N=No or blank
  CostPerGallonException: string; // Y=Yes N=No or blank
  ProductException: string; // R=Propane K=Kerosene B=Marine V=Aviation U=Unleaded Regular N=Unleaded Mid-Grade F=Unleaded Premium S=Unleaded Super D=#2 Diesel I=Premium Diesel E=Ethanol Q=Methanol
  HighGradeFuelExceptionFlag: string; // Y=Yes
  OtherFuelExceptionFlag: string; // Y=Yes
  TotalChargesForCycleFlag: string; // E = Exclude when totaling "Product Total Cost - Net" for Current Total Charges/ New Activity
  RebateIndicator: string; // N = Net on current invoice C = Invoice Credit paid at a later date
  RebateAmountNet: string; // 9999999v99 Field will have value is Rebate Indicator = "N" else zero loaded
  ComdataDiscountRebateDetail2006: string; // Number of Addendums attached to this record
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
