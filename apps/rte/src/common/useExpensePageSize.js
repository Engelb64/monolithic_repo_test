import { useCallback, useState } from "react";

const useExpensePageSize = (pageName, defaultSize) => {
  const getPageSizeFromLocalStorage = useCallback(() => {
    const json = localStorage.getItem(pageName);
    if (json) {
      return JSON.parse(json);
    }
    return null;
  }, [pageName]);

  const [pageSize, setPageSize] = useState(() => getPageSizeFromLocalStorage() ?? {});

  const getTabPageSize = useCallback(
    (tab) => pageSize[tab] ?? defaultSize,
    [defaultSize, pageSize],
  );

  const setPageSizeToLocalStorage = useCallback(
    (newPageSize) => {
      if (Object.keys(newPageSize).length === 0) {
        localStorage.removeItem(pageName);
      }
      localStorage.setItem(pageName, JSON.stringify(newPageSize));
    },
    [pageName],
  );

  const setTabPageSize = useCallback(
    (tab, newPageSize) => {
      const currentPageSize = getTabPageSize(tab);
      if (currentPageSize !== newPageSize) {
        const newPageSizeValue = { ...pageSize };
        if (newPageSize === defaultSize) {
          delete newPageSizeValue[tab];
        } else {
          newPageSizeValue[tab] = newPageSize;
        }
        // save new value to the internal state
        setPageSize(newPageSizeValue);
        // persist it
        setPageSizeToLocalStorage(newPageSizeValue);
      }
    },
    [defaultSize, getTabPageSize, pageSize, setPageSizeToLocalStorage],
  );

  return { getTabPageSize, setTabPageSize };
};

export default useExpensePageSize;
