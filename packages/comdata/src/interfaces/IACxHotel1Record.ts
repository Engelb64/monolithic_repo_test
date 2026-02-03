// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

// Record ID 1009
export type IACxHotel1Record = {
  CreditOrDebit: string; // C=Credit D=Debit
  BillingType: string; // C=Controlled Spending E=eCash
  CustomerServiceNumber: string; // Hotels Customer Service Telephone Number
  ArrivalDate: string; // YYMMDD
  DepartureDate: string; // YYMMDD
  FolioName: string; // Merchant's internal invoice or billing ID reference
  PropertyPhoneNumber: string; // Hotel Phone Number
  BillingAdjustmentIndicator: string; // Y=Yes N=No or Blank This is for charges incurred after departure
  BillingAdjustmentAmount: string; // 99999999999V99 If Yes above this field is populated
  RoomRate: string; // 9999999v99
  RoomTax: string; // 9999999999V99
  ProgramCode: string; // Indicates special circumstances
  PhoneCharges: string; // 9999999999V99
  RestaurantRoomCharges: string; // 9999999999V99
  BarMiniBarCharges: string; // 9999999999V99
  GiftShopCharges: string; // 9999999999V99
  LaundryDryCleanCharges: string; // 9999999999V99
  OtherServicesCode: string; // Not edited - Hotel assigned code for other services
  OtherServicesCharges: string; // 9999999V99
  CommodityCode: string; // Identifier assigned by the card acceptor that best categorizes the item being purchased Left Justified
  TaxAmountIndicator1: string; // Y= Tax included in total purchase amount N=Tax not included in total purchase amount
  TaxAmount1: string; // 9999999V99
  TaxRate1: string; // v99999
  TaxTypeIdentifier1: string; // Indicates type of tax collected
  CardAcceptorTaxID1: string; // Contains US Fed Tax Id# or Value Added Tax number
  TaxAmountIndicator2: string; // Y= Tax included in total purchase amount N=Tax not included in total purchase amount
  TaxAmount2: string; // 9999999V99
  TaxRate2: string; // v99999
  TaxTypeIdentifier2: string; // Comdata - Ac Data AC18/AC19
  CardAcceptorTaxID2: string; // Contains US Fed Tax Id# or Value Added Tax number
  TaxAmountIndicator3: string; // Y= Tax included in total purchase amount N=Tax not included in total purchase amount
  TaxAmount3: string; // 9999999V99
  TaxRate3: string; // v99999
  TaxTypeIdentifier3: string; // Indicates type of tax collected
  CardAcceptorTaxID3: string; // Contains US Fed Tax Id# or Value Added Tax number
  TaxExemptIndicator: string; // Blank or 0 = Not applicable; 1 = Tax Exempt
  NoShowIndicator: number; // 0 = Not applicable 1=No Show
  TotalAuthorizedAmount: number; // Amount Reserved on Credit Card
  TotalTaxAmount: string; // 9999999999V99
  BillAdjustmentAmountS: string; //
  RoomTax2: string; //
  PhoneCharges2: string; //
  RestRoomCharges: string; //
  BarCharges: string; //
  GiftShopCharges2: string; //
  LaundryCharges: string; //
  OtherServicesCharges2: string; //
  TotalAuthAmount: string; //
  TotalTaxAmount2: string; //
  TotalRoomNights: number; // Total number of nights contracted during a lodging stay
  PrepaidExpenses: string; // 9999999999V99
  TotalNonRoomTaxAmount: number; // Total amount of taxes for all items not specifically associated with room rental during stay
  CashAdvances: string; // 9999999999V99
  ValetCharges: string; // 9999999999V99
  MovieCharges: string; // 9999999999V99
  BusinessCenterCharges: string; // 9999999999V99
  HealthClubCharges: string; // 9999999999V99
  FireSafetyActIndicator: string; // Y= In compliance with Fire Safety Act N= Not in compliance
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
