import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import queryString from "query-string";
import { useHistory, useLocation } from "react-router-dom";

import { buildSortString } from "./buildSortString";
import usePersistentStorage, { EXPENSE_SORT_VALUE } from "./usePersistentStorage";

type UseExpenseListSortingProps = {
  keySortValue: string;
  onPageChanged: (newOffset: string | null, newPageSize: number) => void;
};

type SortValue = {
  direction: string;
  fieldId: string;
};

export type StoredSortValue = {
  sortDirection: string | string[] | null;
  sortFieldId: string | string[] | null;
};

type UseExpenseListSorting = (props: UseExpenseListSortingProps) => {
  sort: StoredSortValue;
  sortChanged: (currentSortValue: SortValue) => void;
  sortString: string | null;
};

const useExpenseListSorting: UseExpenseListSorting = ({
  keySortValue = EXPENSE_SORT_VALUE,
  onPageChanged,
}: UseExpenseListSortingProps) => {
  const persistentStorage = usePersistentStorage<StoredSortValue | null>(keySortValue, null);

  const [storedSortValue, setStoredSortValue] = persistentStorage;

  const history = useHistory();
  const location = useLocation();

  const pushToQuerySearchSortParams = useCallback(
    (sortValue: StoredSortValue | null) => {
      let search = "";
      if (sortValue) {
        const parsedQueryForReplace = queryString.parse(location.search);
        parsedQueryForReplace.sortFieldId = sortValue.sortFieldId;
        parsedQueryForReplace.sortDirection = sortValue.sortDirection;
        search = `?${queryString.stringify(parsedQueryForReplace)}`;
      }
      history.replace({ search });
    },
    [history, location.search],
  );

  const parsedQuery = queryString.parse(location.search);
  const { sortFieldId = null, sortDirection = null } = parsedQuery;
  const [sort, setSort] = useState<StoredSortValue>(() => {
    return {
      sortFieldId: storedSortValue?.sortFieldId,
      sortDirection: storedSortValue?.sortDirection,
    } as StoredSortValue;
  });

  useEffect(() => {
    const value: StoredSortValue = {
      // @ts-expect-error this needs to be looked at
      sortFieldId: storedSortValue?.sortFieldId || sortFieldId,
      // @ts-expect-error this needs to be looked at
      sortDirection: storedSortValue?.sortDirection || sortDirection,
    };

    if (value.sortFieldId) {
      if (storedSortValue?.sortFieldId) {
        // We need to use the saved sort if the user navigates back from the expense details.
        pushToQuerySearchSortParams(value);
      } else {
        // reset isStoredSort property on first render
        setStoredSortValue(value);
      }
    }
  }, []);

  const sortString = useMemo(() => {
    return buildSortString(storedSortValue?.sortFieldId, storedSortValue?.sortDirection);
  }, [sortDirection, sortFieldId, storedSortValue]);

  const sortChanged = useCallback(
    (currentSortValue: SortValue) => {
      const sortValueForStorage = {
        sortFieldId: currentSortValue.fieldId,
        sortDirection: currentSortValue.direction,
      };
      onPageChanged(null, 1);
      // if same sort option clicked twice - clear sort
      if (
        sort.sortFieldId === sortValueForStorage.sortFieldId &&
        sort.sortDirection === sortValueForStorage.sortDirection
      ) {
        setSort({
          sortFieldId: "",
          sortDirection: "",
        });
        setStoredSortValue(null);
        pushToQuerySearchSortParams(null);
        return;
      }
      setSort(sortValueForStorage);
      setStoredSortValue(sortValueForStorage);
      pushToQuerySearchSortParams(sortValueForStorage);
    },
    [
      onPageChanged,
      pushToQuerySearchSortParams,
      setStoredSortValue,
      sort.sortDirection,
      sort.sortFieldId,
    ],
  );

  return { sort, sortChanged, sortString };
};

export default useExpenseListSorting;
