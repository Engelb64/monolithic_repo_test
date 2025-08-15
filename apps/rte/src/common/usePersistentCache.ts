import { useCallback, useState } from "react";
import _get from "lodash/get";
import { useApolloClient } from "react-apollo";

import { COMPONENT_STATE_FRAGMENT } from "../services/graphql/fragments";
import { SET_COMPONENT_STATE } from "../services/graphql/mutations";

export const MY_EXPENSE_PAGE_FILTER = "myExpensePageFilter";
export const MY_EXPENSE_ACTIVE_TAB = "myExpenseActiveTab";

const usePersistentCache = <T>(
  key: string,
  defaultValue: T,
): [T, (v: T | ((v: T) => T)) => void] => {
  const client = useApolloClient();
  // State to store our value
  // Pass initial state function to useState so logic is only executed once
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      // Get from cache by key
      const cacheData = client.readFragment({
        id: `ComponentState:${key}`,
        fragment: COMPONENT_STATE_FRAGMENT,
      });
      const state = _get(cacheData, "state", null);
      // Parse stored json or if none return defaultValue
      if (state) {
        return JSON.parse(state);
      }
      return defaultValue;
    } catch (error) {
      console.error(error);
      return defaultValue;
    }
  });

  // Return a wrapped version of useState's setter function that ...
  // ... persists the new value to cache.
  const setValue = useCallback(
    (value: T | ((v: T) => T)) => {
      try {
        // Allow value to be a function so we have same API as useState
        const valueToStore = value instanceof Function ? value(storedValue) : value;
        // Save state
        setStoredValue(valueToStore);
        // Save to cache
        client.mutate({
          mutation: SET_COMPONENT_STATE,
          variables: {
            id: key,
            state: valueToStore,
          },
        });
      } catch (error) {
        // A more advanced implementation would handle the error case

        console.error(error);
      }
    },
    [client, key, storedValue],
  );

  return [storedValue, setValue];
};

export default usePersistentCache;
