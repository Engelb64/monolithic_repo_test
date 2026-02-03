// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

// Record ID 9999
export type IACxTrailerRecord = {
  AccountCode: string; // 000000000XX999 or 000000000X-XXX
  AccountName: string; // Name on account from ADDR
  ProcessDate: string; // YYMMDD Date the data was compiled
  PostDate: string; // YYMMDD Post Date of transactions only for the AC18/19 Record transaction
  FileType: string; // Reflects the file name
  TransactionCount: number; // Number of 1001's in file
  RecordCount: number; // Number of records in entire file (includes header and trailer records)
  USDSpendRepresentedInBaseBillingCurrency: string; // 999999999v99
  USDSpendRepresentedInBaseBillingCurrencyIndicator: string; // C=Credit D=Debit
  NonUSDSpendRepresentedInBaseBillingCurrency: string; // 999999999v99
  NonUSDSpendRepresentedInBaseBillingCurrencyIndicator: string; // C=Credit D=Debit
} & IACxRecordBase;
