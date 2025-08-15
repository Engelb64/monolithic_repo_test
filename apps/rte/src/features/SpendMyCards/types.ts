import type { SortOrder } from "antd/lib/table/interface";
import type { ApolloError } from "apollo-client";

import type { CardType } from "../../common/types";
import type { PaginationParams, TableProps } from "../../components/Table";

export type MyCardsListProps = {
  cards: CardType[];
  loading: boolean;
  paginationParams: PaginationParams;
  setCardToActivate: React.Dispatch<React.SetStateAction<CardType | undefined>>;
  setIsActivateCardWizard: React.Dispatch<React.SetStateAction<boolean>>;
  sortChange: NonNullable<TableProps<CardType>["onChange"]>;
  sorter: Sorter;
  error?: ApolloError;
};

export type ActionModalsType = "lock" | "unlock" | "replace";

export type Sorter = {
  columnKey: string;
  order: SortOrder;
};

export type Filters = {
  prevOffsets: string[];
  searchFieldValue: string | null;
  offset?: string;
  pageNumber?: number;
};

export type CardSecurityInfo = {
  securityCode: string;
  unmaskedCardNumber: string;
};

export type CardSecurityInfoQueryResponse = {
  cardSecurityInfo: CardSecurityInfo;
};
