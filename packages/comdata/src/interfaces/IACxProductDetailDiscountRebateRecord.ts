// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

/*
Record ID 2006
All codes were taken from "Comdata - AC Data AC18/AC29  AC19/30  AC24/31   AC41"
excel sheet, last updated 10/07/2019
All attributes were taken from 'ACxRecordDescriptors.json'
*/

export type IACxProductDetailDiscountRebateRecord = {
  CreditOrDebit: string; // C=Credit D=Debit
  ProductCode: string; // See Table of Product Codes
  ProductDescription: string; // From corresponding Product Detail 1006 Record
  ComdataDRPriority: string; // Priority assigned to this specific Comdata D/R Discount
  ComdataDRGroup: string; // Comdata Discount D/R Group Number
  ComdataDRGroupDescription: string; // Description of Comdata Discount  D/R Group
  ComdataRateMeasureDiscountType: string; // C=Cost,  P=Price Per Gallon, Q=Quantity
  ComdataDRRate: number; // 9V99999
  ComdataDRRateType: string; // C=Cents,   P=Percent,  F=Fixed
  ComdataDRIndicator: string; // D=Discount,   R=Rebate
  ComdataDRAmount: number; // 9999999v99
  DisbursementMethod: string; // See table of disbursement method codes
  DRClass: string; // C = CDFN (only with POS Net),  B = Basis Points,  M = MC Merchant
  SequenceNumber: number; // 9999999v99
  Filler: string;
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
