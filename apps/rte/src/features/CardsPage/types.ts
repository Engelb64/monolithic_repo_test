import type { TableRowSelection } from "antd/es/table/interface";
import type { FormComponentProps } from "antd/lib/form";
import type { ApolloError } from "apollo-client";

import type { CardBehavior, CardType } from "../../common/types";
import type { CardRequest } from "../../components/CardPreview/types";
import type { GraphQLPagination, PaginationParams } from "../../components/Table";
import type { FeatureFlag } from "../../utils/featureFlags";
import type { SortingValue } from "./hooks/useSorting";

export type StateProps = {
  selectedAction: Action | null;
  selectedCards: CardType[];
};

export type CardsListProps = {
  cards: CardType[];
  error: ApolloError | undefined;
  loading: boolean;
  onActionClick: (cards: CardType[], action: Action) => void;
  paginationParams: PaginationParams;
  rowSelection: {
    getCheckboxProps: TableRowSelection<CardType>["getCheckboxProps"];
    onChange: (selectedRowKeys: string[] | number[] | undefined, selectedRows: CardType[]) => void;
    selectedRowKeys: string[] | number[] | undefined;
    selectedItems?: CardType[];
  };
  sortingParams: SortingParams;
  toggles: FeatureFlag[];
};

export type Card = {
  ID: string;
  balance: number;
  cardFormat: CardType;
  cardProgramInstanceID: string;
  cardReferenceID: string;
  cardholder: Cardholder;
  cardholderID: string;
  expirationYYMM: string;
  firstName: string;
  isAdminLocked: boolean;
  last4: string;
  lastName: string;
  limit: number;
  orgID: string;
  statusCode: string;
  type: string;
  cardBehavior?: CardBehavior;
  isActive?: boolean;
};

type Cardholder = {
  firstName: string;
  lastName: string;
};

export type ActionButton = {
  disabled: boolean;
  key: string;
  onClick: () => void;
  title: string;
  type: "primary" | "danger-btn" | "quaternary" | undefined;
};
export type CardsPageProps = { authUser: { toggles: FeatureFlag[] } };

type SortingParams = {
  onChange: (value: SortingValue) => void;
  value: SortingValue;
};

export type PaginatedResponse<T> = {
  items: T[];
  pagination: GraphQLPagination;
};

export type CardsQueryResponse = {
  cards: PaginatedResponse<CardType>;
};

export type UpdateCardModalProps = {
  cards: CardType[];
  form: FormComponentProps["form"];
  onCancel: () => void;
  onOk: (props: OnCompleteProps) => void;
  actionType?: Action;
};

export type ApplyTemplateCardModalProps = {
  cards: CardType[];
  onCancel: () => void;
  actionType?: Action;
};

export type ReplaceCardModalProps = Omit<UpdateCardModalProps, "onOk"> & {
  onOk: ({ message, description, newCardID, refetchData }: OnReplaceCardCompleteProps) => void;
};

export type OnCompleteProps = {
  description?: string;
  message?: string;
  refetchData?: boolean;
};

export type OnReplaceCardCompleteProps = OnCompleteProps & {
  newCardID: string;
};

export type Action =
  | "autoCloseCards"
  | "updateCardLimit"
  | "closeCard"
  | "editLock"
  | "unlockCard"
  | "lockCard"
  | "cardsLimitChange"
  | "applyTemplate"
  | "cardsClose"
  | "lockCards"
  | "unlockCards"
  | "editCardControls"
  | "replaceCard";

export type CardsBulkActionsProps = {
  cards: CardType[];
  onAction: (cards: CardType[], action: Action) => void;
  selectedItems: CardType[];
  setSelectedItems: (items: CardType[]) => void;
};

export type MenuItem = {
  actionLabel: string;
  "data-testid": string;
  onClick: () => void;
  disabled?: boolean;
};
export type LockMultiCardsModalProps = {
  cards: CardType[];
  onCancel: () => void;
  onOk: () => void;
};

export type CardholderStyledProps = {
  card: CardType;
  hasCustomName: boolean;
  hasCardManagementEnhancements?: boolean;
};

export type BalanceStyledProps = {
  card: CardType;
};

export type DeleteCardModalProps = {
  cards: CardRequest[];
  onCancel: () => void;
  onOk: ({ message, description, refetchData }: OnCompleteProps) => void;
};
