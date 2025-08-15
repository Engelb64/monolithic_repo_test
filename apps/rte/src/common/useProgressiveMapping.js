import { useCallback, useEffect, useRef } from "react";
import { keyBy } from "lodash";

const defaults = {
  getValue: (x) => x,
};

// Produces mutable dictionary from collection of entities using provided key
// Can be used to find if items with specified keys already exist in the collection
// Can be updated incrementally when new items are added or existing items updated
// Optionally transforms entities before storing as dictionary values
// Supports asynchronously loaded collections
// Returns dictionary and function to update dictionary
const useProgressiveMapping = (items, getKey, getValue = defaults.getValue) => {
  const mappingRef = useRef({});
  useEffect(() => {
    Object.assign(mappingRef.current, keyBy((items || []).filter(Boolean).map(getValue), getKey));
  }, [items, getKey, getValue]);

  const update = useCallback(
    (newItems) => {
      (newItems || [])
        .filter(Boolean)
        .map(getValue)
        .filter(getKey)
        .forEach((item) => {
          mappingRef.current[getKey(item)] = item;
        });
    },
    [getKey, getValue],
  );
  return [mappingRef.current, update];
};

export default useProgressiveMapping;
