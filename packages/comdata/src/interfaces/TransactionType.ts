/**
 * These are the known values for webhook transaction 'type'.
 * They  have been extracted from CloudWatch via the following query:
 *
 *   filter @message like 'card/transaction'
 *   | fields meta.body.elements.0.type as transactionType
 *   | stats count(transactionType) by transactionType
 */
export const TransactionType = {
  authorization: "AUTHORIZATION",
  decline: "DECLINE",
  preAuthorization: "PRE_AUTHORIZATION",
  authorizedPurchaseReturn: "AUTHORIZED PURCHASE RETURN",
  reversal: "REVERSAL",
  expire: "EXPIRE",
  post: "POST",
  credit: "CREDIT",
  forcePost: "FORCE POST",
} as const;

export type TTransactionType = (typeof TransactionType)[keyof typeof TransactionType];
