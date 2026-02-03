// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

// Record ID 1022
export type IACxRailRecord = {
  BillingType: string; // C=Controlled Spending E=eCash E=Not presently used
  PassengerName: string; //
  TicketNumber: string; // contains the number on the primary ticket
  TravelAgencyCode: string; // a code assigned to a travel agency
  TravelAgencyName: string; // the name of the travel agency issuing the ticket
  TravelDate: string; // the effective date of the ticket (previously designated as departure date)
  SequenceNumber: string; // a sequence number indicating the sequence that this rail segment falls within the trip
  ProcedureID: string; // contains identification of the Rail Server procedure or the order in which service was booked or cancellation was done
  ServiceType1: string; // a 2 digit code to indicate the TYPE of service provided
  ServiceType2: string; // a 2 digit code to indicate the NATURE of service provided
  ServiceAmount: string; // Service Amount charged for the service provided 999999999999v99999
  ServiceAmountSign: string; // Whether the Service Amount charged is a Debit or Credit
  FullVATGrossAmount: string; // Gross Amount subject to VAT tax
  FullVATGrossAmountSign: string; // Whether Gross Amount subject to VAT tax is Debit or Credit
  FullVATTaxAmount: string; // Amount of VAT tax applied to service (ticket) purchased
  FullVATTaxAmountSign: string; // Whether VAT tax Amount is credit or debit
  HalfVATGrossAmount: string; // Gross Amount subject to Half VAT tax
  HalfVATGrossAmountSign: string; // Whether Gross Amount subject to Half VAT tax is debit or credit
  HalfVATTaxAmount: string; // Amount of Tax applied at HALF VAT tax rate
  HalfVATTaxAmountSign: string; // Whether amount of Tax applied at HALF VAT tax rate is debit or credit
  TrafficCode: number; // contains a code of the service provider (dependency to PDS 652 value)
  SampleNumber: number; // contains a type of service reservation (provided only when PDS 652 has a cancellation code applied).
  StartStation: string; // contains name of the railway start station
  DestinationStation: string; // contains name of the destination station
  GenericCode: string; // contains general information about rail service
  GenericNumber: string; // contains general information about rail service
  GenericOtherCode: number; // contains general information about rail service
  GenericOtherNumber: string; // contains general information about rail service
  ReductionCode: number; // Comdata - Ac Data AC18/AC19
  ReductionNumber: string; // contains reduction data about rail service
  ReductionOtherCode: number; // contains reduction data about rail service
  ReductionOtherNumber: string; // contains reduction data about rail service
  TransportationOtherCode: number; // contains a code of the service provider (dependency to PDS 652 value)
  NumberOfAdults: number; // number of adults traveling on ticket
  NumberOfChildren: number; // number of children traveling on ticket
  ServiceClass: string; // Service Class code
  TransportationServiceProvider: string; // contains the name of the service provider
  TransportationServiceOffered: string; // contains the services the provider offered
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
