import type { DeepPartial } from "@core/common";

import type { ExpenseStatusType, IApproverStatus, IExpense } from ".";

/**
 * Merchant name reserved for mileage expenses.
 */
export const MILEAGE_MERCHANT_NAME = "Mileage";

export type SendBackType = "manager" | "approver" | "automatic" | "policy";

export type ISentBack = {
  timeStamp: string;
  message?: string;
  type?: SendBackType;
};

export type TEventData =
  | Partial<IExpense>
  | IBatchEventData
  | ISendBackEventData
  | IAddCommentEventData;

export type IBatchEventData = {
  ID: string;
  batch: IBatchEvent;
};

export type IBatchEvent = {
  addComment?: IAddCommentEventData;
  addFlag?: any;
  approve?: IApproveEventData;
  reject?: any;
  removeFlag?: any;
  sendBack?: ISendBackEventData;
  setApprover?: any;
  submit?: any;
  update?: DeepPartial<IExpense>;
};

export type IApproveEventData = {
  ID: string;
  status: "approved";
  userFullName: string;
  userID: string;
  /** @deprecated Redundant copies of user info added by `policies` service. Not sure if used anywhere because we don't have typing everywhere. */
  approvedBy?: {
    fullName: string;
    userID: string;
  };
};

export type ISendBackEventData = {
  ID: string;
  message: string;
  status: ExpenseStatusType;
  type: SendBackType;
  approvers?: IApproverStatus[];
  splits?: any[];
  userFullName?: string;
  userID?: string;
};

export type IAddCommentEventData = {
  ID: string;
  comment: string;
  userFullName: string;
  userID: string;
};

/** This type was ported from expenses service but now seems to be unused.
export type ISettleEventData = {
  ID: string;
  merchant: {
    categoryCode: string;
    name: string;
    // untouched full NameAndLocation from issuer-processor
    rawName: string;
    ID?: string;
  };
  merchantName: string;
  postedDateTime: string;
  transactionInfo: ITransactionInfo;
};
 */
