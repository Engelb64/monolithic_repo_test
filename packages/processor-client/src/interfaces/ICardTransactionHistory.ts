import type { ComdataSOAP } from "./ComdataSOAP";

export type ICardTransactionHistoryTransaction = {
  ID: string;
  amount: number;
  // i2c AvailableBalance
  balance: number;
  cardReferenceID: string;
  description: string;
  deviceType: string;
  // i2c RemainingBalance
  ledgerBalance: number;
  location: string;
  merchantCategoryCode: string;
  merchantCode: string;
  messageType: string;
  panSequenceNumber: string;
  retrievalReferenceNo: string;
  transID: string;
  transactionDate: string;
  transactionType: string;
  merchantName?: string;
  postedDate?: string;
};

export type ICardTransactionHistory = {
  balance: number;
  statementBalance: number;
  transactions: ICardTransactionHistoryTransaction[];
};

export type IMFACardTransactionHistoryTransaction = {
  ID: string;
  amount: number;
  // i2c AvailableBalance
  balance: number;
  cardReferenceID: string;
  description: string;
  deviceType: string;
  // i2c RemainingBalance
  ledgerBalance: number;
  location: string;
  merchantCategoryCode: string;
  merchantCode: string;
  messageType: string;
  panSequenceNumber: string;
  retrievalReferenceNo: string;
  transID: string;
  transactionDate: string;
  transactionType: string;
  merchantName?: string;
  postedDate?: string;
  // differentiate user transactions
  userID?: string;
};

export type IMFACardTransactionHistory = {
  balance: number;
  statementBalance: number;
  transactions: IMFACardTransactionHistoryTransaction[] | ComdataSOAP.IRtTransactionRecordV03[];
};
