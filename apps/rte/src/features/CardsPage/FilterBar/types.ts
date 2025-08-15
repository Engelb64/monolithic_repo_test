import type { CardFormat, CardStatus } from "../../../common/types";

export type FilterChangeHandler = <T extends keyof Filters>(
  filterKey: T,
  filterValue: Filters[T],
) => void;

export type FilterBarProps = {
  filters: Filters;
  onClear: () => void;
  onFilterChange: FilterChangeHandler;
};

export type CardFormatFilter = CardFormat | "singleTransaction";

export type Filters = {
  cardStatuses: CardStatusFilter[];
  cardTypes: CardFormatFilter[];
  search: string;
  showGuestCards: boolean;
  templateIds: string[];
};

export type CardStatusFilter = CardStatus | "isPendingClose";
