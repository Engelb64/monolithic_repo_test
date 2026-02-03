import type {
  TCadenceCycleMonthDays,
  TCadenceCycleWeekdays,
  TCadenceFrequency,
} from "@core/cards-sdk";
import type { MCCGroupCode, ValidMCC } from "@core/merchants-sdk";

export type IBaseCardControls = {
  amountBalance: number;
  amountHold: number;
  amountUsed: number;
  cycleTransactionCount: number;
  cycleTransactionCountBalance: number;
  cycleTransactionCountHold: number;
  cycleTransactionCountUsed: number;
  dailyAmountLimit: number;
  dailyAmountLimitBalance: number;
  dailyAmountLimitHold: number;
  dailyAmountLimitUsed: number;
  dailyTransactionCount: number;
  dailyTransactionCountBalance: number;
  dailyTransactionCountHold: number;
  dailyTransactionCountUsed: number;
  transactionAmountLimit: number;
  amount?: number;
};

export type IIndividualControls<T = IBaseCardControls> = T & {
  billingCycle: TCadenceFrequency;
  billingCycleDay?: TCadenceCycleWeekdays | TCadenceCycleMonthDays;
};

export type IIndividualMccControls<T = IBaseCardControls> = T & {
  amount: number;
  mcc: ValidMCC;
  open: true;
};

export type IMccGroupControls<T = IBaseCardControls> = T & {
  amount: number;
  groupName: MCCGroupCode;
  open: true;
};

export type ICorpayAddress = {
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  zipCode: string;
  country?: string;
  shipToName?: string;
};

export type ICardDetailsResponse = {
  amount: number;
  billingAddress: ICorpayAddress;
  cvc2: string;
  emailAddress: string;
  expirationDate: string;
  firstName: string;
  individualControls: IIndividualControls;
  individualMccControls: IIndividualMccControls[];
  lastName: string;
  mccGroupControls: IMccGroupControls[];
  mobilePhoneNumber: string;
  number: string;
  setAlertServiceFlag: boolean;
  statusCode: string;
  token: string;
  type: "Virtual" | "Ghost" | "Physical";
};

export type IUpdatableBaseCardControls = {
  cycleTransactionCount: number;
  dailyAmountLimit: number;
  dailyTransactionCount: number;
  transactionAmountLimit: number;
};

export type ICreateCardRequest = {
  amount: number;
  emailAddress: string;
  firstName: string;
  individualControls: IIndividualControls<IUpdatableBaseCardControls>;
  individualMccControls: IIndividualMccControls<IUpdatableBaseCardControls>[];
  lastName: string;
  mccGroupControls: IMccGroupControls<IUpdatableBaseCardControls>[];
  mobilePhoneNumber: string;
  statusCode: "B";
  type: "Virtual" | "Ghost" | "Physical";
  billingAddress?: ICorpayAddress;
  currency?: "USD" | "CAD";
  employeeNumber?: string;
  metadata?: Record<string, string>;
  setAlertServiceFlag?: boolean;
  shippingAddress?: ICorpayAddress;
  shippingMethod?: 0 | 1 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  typeFormat?: string;
};

export type ICardDetailsRequest = Partial<{
  amount: number;
  billingAddress: ICorpayAddress;
  emailAddress: string;
  firstName: string;
  individualControls: Partial<IIndividualControls>;
  individualMccControls: Partial<IIndividualMccControls>[];
  lastName: string;
  mccGroupControls: Partial<IMccGroupControls>[];
  mobilePhoneNumber: string;
  statusCode: string;
}>;

export type IListOfCardsFilter = {
  alertServiceFlag?: string;
  cardStatus?: string;
  cardsPerPage?: string;
  creationDate?: string;
  lastTransactionDate?: string;
  page?: string;
};

export type IListOfCardsItem = {
  alertServiceFlag: boolean;
  createdTimestamp: string;
  ghostFlag: boolean;
  statusCode: string;
  token: string;
};

export type IListOfCardsResponse = {
  cards: IListOfCardsItem[];
  cardsPerPage: string;
  page: string;
  totalPages: string;
};

export type ICardReplacementRequest = {
  replacementReason: "Lost" | "Stolen" | "Damaged" | "Fraud" | "Other";
  shippingAddress: ICorpayAddress & { shipToName: string };
  shippingMethod: 0 | 1 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
};

export type ICorpayCardsApiRestClient = {
  createCard: (card: ICreateCardRequest) => Promise<ICardDetailsResponse>;
  getCardDetails: (cardReferenceID: string) => Promise<ICardDetailsResponse | null>;
  getCards: (filter: IListOfCardsFilter) => Promise<IListOfCardsResponse>;
  replaceCard: (cardReferenceID: string, options: ICardReplacementRequest) => Promise<void>;
  updateCardDetails: (cardReferenceID: string, updates: ICardDetailsRequest) => Promise<void>;
};
