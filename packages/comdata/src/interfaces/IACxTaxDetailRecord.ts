// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

/*
Record ID 9006
All codes were taken from "Comdata - AC Data AC18/AC29  AC19/30  AC24/31   AC41"
excel sheet, last updated 10/07/2019
All attributes were taken from 'ACxRecordDescriptors.json'
*/

export type IACxTaxDetailRecord = {
  SequenceNumber: number;
  CreditOrDebit: string; // C=Credit D=Debit
  TotalTaxAmount: number; // Total Tax Amount charged for the service provided
  TotalTaxAmountSign: string; // Whether the Total Tax Amount charged is a Debit or Credit
  TotalTaxCollectedIndicator: string; // Y= Tax included in total purchase amount    N=Tax not included in total purchase amount
  TaxAmount1_ExemptFleet: number; // Contains the Tax Amount (Tax Amount 1) for tax exempt fleets
  TaxAmount2_ExemptFleet: number; // Contains the Tax Amount (Tax Amount 2) for tax exempt fleets
  TaxAmountIndicator1: string; // Y= Tax included in total purchase amount    N=Tax not included in total purchase amount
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
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
