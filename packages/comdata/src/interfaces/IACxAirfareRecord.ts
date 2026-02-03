// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

// Record ID 1015
export type IACxAirfareRecord = {
  CreditOrDebit: string; // C=Credit D=Debit
  BillingType: string; // C=Controlled Spending E=eCash E=Not presently used
  PassengerName: string; // Left Justified cannot contain all spaces Name of passenger to whom the ticket was issued
  TicketNumber: string; // Left Justified cannot contain all spaces, all low values or all high values Contains the number of the ticket, Primary ticket number is provided if multiple tickets are purchased using a single transaction
  IssuingCarrier: string; // Left Justified no spaces, no all low values, no all high values Standard abbreviation for airliner or railway carrier issuing the ticket
  CustomerCode: string; // Code that the cardholder supplied to the card acceptor
  IssueDate: string; // YYMMDD Date the ticket was issued to customer
  TravelAgencyCode: string; // Left Justified no spaces, no all low values, no all high values Code assigned to travel agency
  TravelAgencyName: string; // Name of Travel Agency
  TotalFare: string; // 9999999v99 Cannot contain all zeros Amount of the ticket
  TotalFees: string; // 9999999999v99 Fees Associated with ticket can contain all zeros
  TotalTaxes: string; // 9999999999v99 Amount of the taxes associated with ticket can contain all zeros
  CommodityCode: string; // Identifier assigned by the card acceptor that best categorizes the item being purchased Left Justified
  TaxAmountIndicator1: string; // Y= Tax included in total purchase amount N=Tax not included in total purchase amount Spaces not supported
  TaxAmount1: string; // 9999999v99 Must be numeric Provides additional tax info such as tax rate, tax amount, tax type
  TaxRate1: string; // v99999 Must be numeric Tax rate applied in relationship to a specific tax amount
  TaxTypeIdentifier1: string; // Indicates type of tax collected
  CardAcceptorTaxID1: string; // ID # used by the Card Acceptor with the taxing authority relating to a specific tax amount
  TaxAmountIndicator2: string; // Y= Tax included in total purchase amount N=Tax not included in total purchase amount Spaces not supported
  TaxAmount2: string; // 9999999v99 Must be numeric Provides additional tax info such as tax rate, tax amount, tax type
  TaxRate2: string; // v99999 Must be numeric Tax rate applied in relationship to a specific tax amount
  TaxTypeIdentifier2: string; // Indicates type of tax collected
  CardAcceptorTaxID2: string; // ID # used by the Card Acceptor with the taxing authority relating to a specific tax amount
  TaxAmountIndicator3: string; // Y= Tax included in total purchase amount N=Tax not included in total purchase amount Spaces not supported
  TaxAmount3: string; // 9999999v99 Must be numeric Provides additional tax info such as tax rate, tax amount, tax type
  TaxRate3: string; // v99999 Must be numeric Tax rate applied in relationship to a specific tax amount
  TaxTypeIdentifier3: string; // Indicates type of tax collected
  CardAcceptorTaxID3: string; // ID # used by the Card Acceptor with the taxing authority relating to a specific tax amount
  TaxExemptIndicator: string; // Comdata - Ac Data AC18/AC19
  RestrictedTicketIndicator: number; // 0= No restriction; 1=Restricted Ticket (non-refundable)
  ExchangeTicketAmount: string; // 9999999999v99 Amount of new purchase on an exchanged ticket must be numeric
  ExchangeFeeAmount: string; // 9999999999v99 Fee Paid to exchange ticket must be numeric
  TravelAuthorizationCode: string; // Code provided by company to travel agent authorizing ticket issuance Left Justified cannot contain all spaces
  IATAClientCode: string; // International Air Transport Association (IATA) code identifying company that purchased ticket Left Justified cannot contain all spaces
  ExpandedCustomerCode: string; // Code that the cardholder supplied to the card acceptor
  ExchangeTicketNumber: string; // is the original ticket number replaced by a new ticket number
  ComputerReservations: string; //
  RefundIndicator: string; //
  NumberOfLegs: string; //
  TravelAgencyInvoiceNumber: string; //
  RefundNumber: string; //
  DepartureTaxAmount: number; // 999999999.99
  DepartureTaxAmountSign: string; //
  DomesticIndicator: string; //
  TicketType: string; //
  PNRRecordLocator: string; //
  FinalDestinationCity: string; //
  FareCalculationModeIndicator: string; //
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
