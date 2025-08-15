import type { ICardEntry } from "@core/cards-sdk";

export type Filter = (card: ICardEntry) => boolean;

export type IDsFilterData = {
  key: "ID" | "cardholderID" | "cardReferenceID";
  values: Set<string>;
};
