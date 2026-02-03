// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

/*
Record ID 9011
All codes were taken from "Comdata - AC Data AC18/AC29  AC19/30  AC24/31   AC41"
excel sheet, last updated 10/07/2019
All attributes were taken from 'ACxRecordDescriptors.json'
*/

export type IACxCorpPurchaseTaxRecord = {
  SequenceNumber: string;
  CreditOrDebit: string;
  TotalTaxAmount: number;
  TotalTaxAmountSign: string;
  TotalTaxCollectedIndicator: string;
  TaxAmount1_ExemptFleet: number;
  TaxAmount2_ExemptFleet: number;
  TaxAmountIndicator1: string;
  TaxAmount1: number;
  TaxRate1: number;
  TaxTypeIdentifier1: string;
  CardAcceptorTaxID1: string;
  TaxAmount1Sign: string;
  TaxAmountIndicator2: string;
  TaxAmount2: number;
  TaxRate2: number;
  TaxTypeIdentifier2: string;
  CardAcceptorTaxID2: string;
  TaxAmount2Sign: string;
  TaxAmountIndicator3: string;
  TaxAmount3: number;
  TaxRate3: number;
  TaxTypeIdentifier3: string;
  CardAcceptorTaxID3: string;
  TaxAmount3Sign: string;
  TaxAmountIndicator4: string;
  TaxAmount4: number;
  TaxRate4: number;
  TaxTypeIdentifier4: string;
  CardAcceptorTaxID4: string;
  TaxAmount4Sign: string;
  TaxAmountIndicator5: string;
  TaxAmount5: number;
  TaxRate5: number;
  TaxTypeIdentifier5: string;
  CardAcceptorTaxID5: string;
  TaxAmount5Sign: string;
  TaxAmountIndicator6: string;
  TaxAmount6: number;
  TaxRate6: number;
  TaxTypeIdentifier6: string;
  CardAcceptorTaxID6: string;
  TaxAmount6Sign: string;
  Filler: string;
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
