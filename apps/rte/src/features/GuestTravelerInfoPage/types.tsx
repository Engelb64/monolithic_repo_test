import type { ApolloError } from "apollo-client";
import type { RouteComponentProps } from "react-router-dom";

import type { CardType, UserType } from "../../common/types";
import type { CardRequest } from "../../components/CardPreview/types";

export type GuestTravelerInfoPageProps = {
  authUser: UserType;
  history: RouteComponentProps["history"];
  match: { params: { id: string } };
};

export type ActionDropdownProps = {
  card: CardType;
  handleActionClick: (card: CardType, cardRequest: CardRequest | null, action: ActionsEnum) => void;
  isUserFM: boolean;
};

export type RequestCardActionsProps = {
  cardRequest: CardRequest;
  handleActionClick: (
    card: CardType | null,
    cardRequest: CardRequest | null,
    newAction: ActionsEnum | null,
  ) => void;
};

export type StateProps = {
  selectedAction: ActionsEnum | null;
  selectedCards: CardType[];
  selectedRequests: CardRequest[];
};

export enum ActionsEnum {
  deactivateUser = "deactivateUser",
  createCardRequest = "createCardRequest",
  issueCard = "issueCard",
  closeCard = "closeCard",
  lockCard = "lockCard",
  editLock = "editLock",
  unlockCard = "unlockCard",
  reviewCardRequest = "reviewCardRequest",
  adjustLimit = "adjustLimit",
  replaceCard = "replaceCard",
  deleteCardRequest = "deleteCardRequest",
  editCardRequest = "editCardRequest",
  editCard = "editCard",
}

export type GuestPageCardsTabProps = {
  cardRequests: CardRequest[];
  cardRequestsLoading: boolean;
  onActionClick: (
    card: CardType | null,
    cardRequest: CardRequest | null,
    newAction: ActionsEnum | null,
  ) => void;
  user: UserType;
  userLoading: boolean;
  cardRequestsError?: ApolloError;
};

export type CardRequestDetailsProps = {
  cardRequest: CardRequest;
  onActionClick: (
    card: CardType | null,
    cardRequest: CardRequest | null,
    newAction: ActionsEnum | null,
  ) => void;
};

export type CardRequestDetailsActionsProps = {
  cardRequest: CardRequest;
  onActionClick: (
    card: CardType | null,
    cardRequest: CardRequest | null,
    newAction: ActionsEnum | null,
  ) => void;
};

export type CardDetailsProps = {
  card: CardType;
  onActionClick: (
    card: CardType | null,
    cardRequest: CardRequest | null,
    newAction: ActionsEnum | null,
  ) => void;
};
