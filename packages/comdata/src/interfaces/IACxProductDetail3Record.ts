// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

/*
Record ID 3006
All codes were taken from "Comdata - AC Data AC18/AC29  AC19/30  AC24/31   AC41"
excel sheet, last updated 10/07/2019
All attributes were taken from 'ACxRecordDescriptors.json'
*/

export type IACxProductDetail3Record = {
  SequenceNumber: number; // 9999999v99
  ShipDate: number;
  OrderDate: number;
  MidServiceHiNum: number;
  ContactNumber: string;
  MedSerivePriceAdj: string; // Typo was taken directly from sheet, should double check this
  MedServiceProdNum: string;
  ZeroCostIndicator: string;
  UniqueVAT: string;
  Filler: string;
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
