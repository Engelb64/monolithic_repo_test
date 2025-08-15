import { useCallback, useMemo } from "react";

import usePersistentCache from "../../../common/usePersistentCache";

export type SortingValue = {
  direction: "asc" | "desc";
  fieldId: string;
};

export const DEFAULT_SORTING_VALUE: SortingValue = {
  fieldId: "cardholderName",
  direction: "asc",
};

const useSorting = () => {
  const [value, setValue] = usePersistentCache<SortingValue>(
    "CARDS_PAGE_SORTING",
    DEFAULT_SORTING_VALUE,
  );

  const queryVariable = useMemo(() => {
    if (!value) {
      return undefined;
    }

    return `${value.fieldId}|${value.direction}`;
  }, [value]);

  const clear = useCallback(() => {
    setValue(DEFAULT_SORTING_VALUE);
  }, [setValue]);

  return {
    value,
    queryVariable,
    onChange: setValue,
    clear,
  };
};

export default useSorting;
