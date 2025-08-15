import type { IAPBillLine } from "./IAPBillLine";

export type IAPBill = {
  baseCurrency: string;
  billNumber: string;
  dueDate: Date;
  exchangeRateDate: Date;
  exchangeRateValue: number;
  glPostingDate: Date;
  lines: IAPBillLine[];
  transactionCurrency: string;
  transactionDate: Date;
  vendorId: string;
  approved?: boolean;
};
