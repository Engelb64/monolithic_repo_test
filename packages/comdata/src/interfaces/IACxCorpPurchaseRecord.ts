// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

/*
Record ID 1011
All codes were taken from "Comdata - AC Data AC18/AC29  AC19/30  AC24/31   AC41"
excel sheet, last updated 10/07/2019
All attributes were taken from 'ACxRecordDescriptors.json'
*/

export type IACxCorpPurchaseRecord = {
  CreditOrDebit: string;
  BillingType: string;
  CustomerCode: string;
  MerchantType: string;
  MerchantTaxID: string;
  TaxAmount: number;
} & IACxRecordBase;
