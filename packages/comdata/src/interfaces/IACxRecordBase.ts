// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
// All the I*Record interface definitions came from "Comdata AC Data Layout - AC18-29 AC19-30 AC24-31_AC41.xls"
export type IACxRecordBase = {
  RecordIdentifier: string | number; // Constant
  TransactionIdentifier: number; // This Identifier will be on all addendum records for tracking purposes - ie 0000001. This number identifies all records for any given transaction for a given day.
};
