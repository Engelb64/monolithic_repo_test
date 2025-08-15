import type { UserType } from "../../common/types";

export type CardInfoColumnProps = {
  actionLabel: string;
  cardCount: number;
  loading: boolean;
  onAction: (user: UserType) => void;
  pendingCardRequestCount: number;
  user: UserType;
  actionDisabled?: boolean;
};

export type CurrentCardsLabelProps = {
  cardsAmount: number;
};

export type PendingCardRequestsLabelProps = {
  pendingCardRequests: number;
};
