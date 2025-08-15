import { useReducer } from "react";

function reducer(state, action) {
  let idx;
  switch (action.type) {
    case "add":
      return [...state, action.payload];
    case "remove":
      // remove one instance of the fieldName
      idx = state.indexOf(action.payload);
      return state.slice(0, idx).concat(state.slice(idx + 1));
    default:
      return state;
  }
}

export const useLoadingFieldsReducer = (initialArgs = []) => useReducer(reducer, initialArgs);
