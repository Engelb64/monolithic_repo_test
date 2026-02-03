import type { ICardInfo } from "./ICardInfo";
import type { IMerchant } from "./IMerchant";
import type { IPOSInfo } from "./IPOSInfo";
import type { TTransactionType } from "./TransactionType";

export type ICardTransactionElement = {
  acquirerId: string;
  approvalCode: number;
  authorizationTime: string;
  bin: string;
  card: ICardInfo;
  /** YYMM string */
  expirationDate: string;
  idMatchNumber: string;
  merchant: IMerchant;
  pos: IPOSInfo;
  postControlNumber: number;
  postedAmount: number;
  preAuthAmount: number;
  reversalFlag: string;
  transactionTime: string;
  type: TTransactionType;
  cardProfile?: {
    companyStandardId: string;
  };
  correctiveAction?: string;
  declineCode?: string;
  declineMessage?: string;
  requestedAmountCurrency?: string;
  transactionCurrency?: string;
};
