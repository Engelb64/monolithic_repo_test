import type { ICardCustomer } from "./ICardCustomer";
import type { ICardStatusElement } from "./ICardStatusElement";
import type { ICardTransactionElement } from "./ICardTransactionElement";
import type { IEventMetadata } from "./IEventMetadata";

export type IEventHeader<T = ICardStatusElement | ICardTransactionElement> = {
  // almost ISO-8601
  creationTime: string;
  customer: ICardCustomer;
  elements: T[];
  event: "card-transaction-events" | "card-status-events";
  id: string;
  metadata: IEventMetadata;
};
