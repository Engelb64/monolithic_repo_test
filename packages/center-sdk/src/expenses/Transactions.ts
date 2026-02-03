export enum TransactionMessageType {
  auth = 0,
  fee = 1,
  reverse = 2,
  settle = 3,
}

type ComDataIntradayStatus = "Authorized" | "Posted" | "Credit" | "Declined";
type ComDataWebhookStatus =
  | "AUTHORIZATION"
  | "PRE_AUTHORIZATION"
  | "POST"
  | "FORCE POST"
  | "CREDIT"
  | "DECLINE";
export type ComDataTransactionStatus = ComDataIntradayStatus | ComDataWebhookStatus;

/**
 * This base interface exists because some areas of our service code don't
 * want/use the extended/calculated properties added in ComdataTransactionInfo.
 */
export type IBaseComdataTransactionInfo = {
  amount: number;
  approvalCode: number;
  cardToken: string;
  idMatchNumber: string;
  reversalFlag: string;
  status: ComDataTransactionStatus;
};

export type IComdataTransactionInfo = {
  date: string;
  dateTime: string;
  type: TransactionMessageType;
  time?: string;
} & IBaseComdataTransactionInfo;

export type ITransactionInfo = {
  // i2c TransactionAmount
  amount: number;
  // i2c TransactionId; see Expenses.parseTransactionInfoId()
  id: string;
  // internal message handler type
  type: TransactionMessageType | string;
  // unique transaction fingerprint, consists of multiple transaction components, including exact transaction timestamp
  fingerprint?: string;
  // sourced from i2c RetrievalReferenceNo
  postControlNumber?: string;
  // i2c TransactionResponseCode
  responseCode?: string;
};
