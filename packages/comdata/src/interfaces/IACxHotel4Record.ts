// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

/*
Record ID 4009
All codes were taken from "Comdata - AC Data AC18/AC29  AC19/30  AC24/31   AC41"
excel sheet, last updated 10/07/2019
All attributes were taken from 'ACxRecordDescriptors.json'
*/

// NOTE: Comdata spec sheet did not include units of format

export type IACxHotel4Record = {
  DebitOrCredit: string;
  PurchaseDate: string;
  CustomerCode: string;
  ProductCode: string;
  ProductCodeQual: string;
  ProductCodeDescription: string;
  ProductQty: number;
  UnitOfMeasure: string;
  ProductPrice: number;
  GrossTotalCost: number;
  DiscountInd: string;
  DiscountAmount: number;
  ItemDiscountRate: number;
  CommodityCode: string;
  TotalTaxAmount: number;
  SupplyType: string;
  TaxExemptInd: string;
  VATInvoiceAmount: number;
  TotalLineAmount: number;
  POLineAmount: number;
  SpecialCondition: string;
  GeneralText: string;
  ZeroCost: string;
  Filler: string;
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
