import type { ICardCustomer } from "./ICardCustomer";
import type { ICardMiscInfo } from "./ICardMiscInfo";

export type IEventEnvelope<T> = {
  cardToken: string;
  content: T;
  contentType: string;
  customer: ICardCustomer;
  partitionHash?: number;
} & ICardMiscInfo;
