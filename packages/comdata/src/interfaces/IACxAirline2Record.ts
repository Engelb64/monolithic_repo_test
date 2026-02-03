// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

/*
Record ID 2015
All codes were taken from "Comdata - AC Data AC18/AC29  AC19/30  AC24/31   AC41"
excel sheet, last updated 10/07/2019
All attributes were taken from 'ACxRecordDescriptors.json'
*/

export type IACxAirline2Record = {
  FareBlock1: string;
  FareBlock2: string;
  FareBlock3: string;
  FareBlock4: string;
  TravelAgencyProductCode: string;
  TMCISMerchant: string;
  OriginalIssueTicketNumber: string;
  ExchangeTicketNumber: string;
  TMCClientAccountNumber: string;
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
