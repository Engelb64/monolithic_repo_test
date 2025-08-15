import { useCallback, useMemo } from "react";

import type { CardBehavior } from "../../../common/types";
import usePersistentCache from "../../../common/usePersistentCache";
import { cardBehaviorEnum, cardStatusCodesEnums } from "../../../utils";
import type { FilterChangeHandler, Filters } from "../FilterBar/types";

const initialFilters: Filters = {
  search: "",
  cardTypes: [],
  cardStatuses: [],
  templateIds: [],
  showGuestCards: false,
};

const DEFAULT_STATUS_QUERY_VARIABLE = `${cardStatusCodesEnums.Open},${cardStatusCodesEnums.Inactive},${cardStatusCodesEnums.IssuedInactive},${cardStatusCodesEnums.FraudBlocked}`;
const DEFAULT_BEHAVIOR_QUERY_VARIABLE = `${cardBehaviorEnum.STANDARD},${cardBehaviorEnum.NEVER_RESET},${cardBehaviorEnum.SINGLE_TRANSACTION}`;
const useFiltering = () => {
  const [filters, setFilters] = usePersistentCache<Filters>("CARDS_PAGE_FILTERING", initialFilters);

  const queryVariables = useMemo(() => {
    const { search, cardTypes, showGuestCards, cardStatuses, templateIds } = filters;

    const cardFormats = cardTypes.filter((type) => type !== "singleTransaction");
    const cardBehaviors = cardTypes.filter(
      (type) => type === "singleTransaction",
    ) as CardBehavior[];

    const cardStatusFilters = cardStatuses.filter((status) => status !== "isPendingClose");
    const isPendingClose = cardStatuses.includes("isPendingClose");

    if (cardFormats.length) {
      cardBehaviors.push(cardBehaviorEnum.STANDARD, cardBehaviorEnum.NEVER_RESET);
    }
    const behavior =
      cardBehaviors.length > 0 ? cardBehaviors.join(",") : DEFAULT_BEHAVIOR_QUERY_VARIABLE;

    const status =
      cardStatusFilters.length > 0 ? cardStatuses.join(",") : DEFAULT_STATUS_QUERY_VARIABLE;

    const format = cardFormats.length > 0 ? cardFormats.join(",") : "";

    return {
      behavior,
      format,
      includeguestcards: showGuestCards,
      ispendingclose: isPendingClose,
      search,
      status,
      templateids: templateIds?.length ? templateIds.join(",") : "",
    };
  }, [filters]);

  const onChange = useCallback<FilterChangeHandler>(
    (filterKey, filterValue) => {
      setFilters((prevFilters) => ({
        ...prevFilters,
        [filterKey]: filterValue,
      }));
    },
    [setFilters],
  );

  const clear = useCallback(() => {
    setFilters(initialFilters);
  }, [setFilters]);

  return {
    filters,
    queryVariables,
    onChange,
    clear,
  };
};

export default useFiltering;
