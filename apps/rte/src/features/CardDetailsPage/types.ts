import type { Dispatch, SetStateAction } from "react";
import type { ApolloError, ApolloQueryResult } from "apollo-client";

import type { Cardholder, CardType } from "../../common/types";
import type { CardsQueryResponse } from "../CardsPage/types";

export type GetCardQueryResponse = {
  card: CardType;
};

export type GetCardholderQueryResponse = {
  user: Cardholder;
};

export type RefetchCard = () => Promise<
  ApolloQueryResult<GetCardQueryResponse | CardsQueryResponse>
>;

export type useDataResponse = {
  loading: boolean;
  refetchCard: RefetchCard;
  card?: CardType;
  cardholder?: Cardholder;
  error?: ApolloError;
};

export type PageMode = "admin" | "spender";

export type CardDetailsSectionProps = {
  card: CardType;
};

export type CardholderDetailsSectionProps = {
  cardholder: Cardholder;
  mode: PageMode;
};

export type CardOverviewSectionProps = {
  card: CardType;
  cardholder: Cardholder;
  mode: PageMode;
};

export type CardPreviewProps = {
  card: CardType;
  cardName: string;
  loading: boolean;
  mode: PageMode;
  setActiveCardID: Dispatch<SetStateAction<string | null>>;
  activeCardID?: string | null;
  cardSecurityInfo?: CardSecurityInfo;
};

export type CardSecurityInfo = {
  securityCode: string;
  unmaskedCardNumber: string;
};
