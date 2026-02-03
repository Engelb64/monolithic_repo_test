/*
 * The response from the Comdata API when fetching card limits.
 */
export type ICardLimits = {
  cycleAmountLimit: number;
  cycleAmountLimitAvailable: number;
  cycleAmountLimitHold: number;
  cycleAmountLimitUsed: number;
  cycleTransactionLimit: number;
  cycleTransactionLimitAvailable: number;
  cycleTransactionLimitHold: number;
  cycleTransactionLimitUsed: number;
  dailyAmountLimit: number;
  dailyAmountLimitAvailable: number;
  dailyAmountLimitHold: number;
  dailyAmountLimitUsed: number;
  dailyTransactionLimit: number;
  dailyTransactionLimitAvailable: number;
  dailyTransactionLimitHold: number;
  dailyTransactionLimitUsed: number;
};
