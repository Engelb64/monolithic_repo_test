import type { ILevel2Airfare } from "./ILevel2Airfare";
import type { ILevel2ForEx } from "./ILevel2ForEx";
import type { ILevel2Hotel } from "./ILevel2Hotel";
import type { ILevel2Rail } from "./ILevel2Rail";
import type { ILevel2Rental } from "./ILevel2Rental";

export type IExpenseSummary = {
  approvalCode: number;
  cardToken: string;
  controlNumber: number;
  idMatchNumber: string;
  internalTransactionNumber: string;
  last4: string;
  level2Data: ILevel2Data;
  postedDateTime: string;
  product: ISummaryProduct[];
  transactionDateTime: string;
  type: "Debit" | "Credit";
  // TODO: make this not-optional as part of https://centerid.atlassian.net/browse/TRAV-241
  ID?: string;
  amountDue?: number;
  env?: string;
  firstName?: string;
  lastName?: string;
  location?: string;
  merchant?: string;
  orgID?: string;
  userID?: string;
};

export type ILevel2Data = {
  airfare?: ILevel2Airfare[];
  forex?: ILevel2ForEx[];
  hotel?: ILevel2Hotel[];
  rail?: ILevel2Rail[];
  rental?: ILevel2Rental[];
};

export type ISummaryProduct = {
  goodsOrServices: "Goods" | "Services";
  price: number;
  total: number;
  description?: string;
  quantity?: number;
  tax?: number;
  unitOfMeasure?: string;
};

export type IItemSummary = {
  description: string;
  grossAmount: number;
  price: number;
  quantity: number;
  totalAmount: number;
  discountAmount?: number | null;
  discountRate?: number;
  goodsOrServices?: "Goods" | "Services";
  taxAmount?: number;
  taxRate?: number;
  unitOfMeasure?: string;
};
