export type IGetMultiCardTransactionsHistory = {
  dateFrom: string;
  dateTo: string;
  includeFeeTransactions: boolean;
  includePreAuth: boolean;
  includeSettled: boolean;
  includeSharingBalanceCards: boolean;
  includeSupplementaryCards: boolean;
  langID?: string;
  rawResults?: boolean;
};
