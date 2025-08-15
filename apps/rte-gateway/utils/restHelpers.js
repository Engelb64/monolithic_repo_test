import _forEach from "lodash/forEach";
import _get from "lodash/get";

export const queryConstructor = (params) => {
  let queryString = "";
  const queryParam = [];
  const buildQueryString = (val, key) => {
    if (val !== null && val !== undefined) queryParam.push({ [key]: val });
  };
  _forEach(params, buildQueryString);
  if (queryParam.length > 0) {
    const qParams = queryParam.map((param, idx) => {
      const property = Object.keys(queryParam[idx])[0];
      const q = `${property.toLowerCase()}=${encodeURIComponent(queryParam[idx][property])}`;

      if (idx > 0) return `&${q}`;
      return q;
    });
    queryString = `?${qParams.join("")}`;
  }
  return queryString;
};

/**
 * Handles errors thrown by a resolver function and returns an error response object.
 * @param {Error} error - The error object thrown by the resolver function.
 * @param {function} cb - The callback function to be called with the error response object.
 * @returns {Object} - The error response object containing the error message, status code, and status text.
 */
export const resolverErrorResponse = (error) => {
  const { status, statusText, data = {} } = _get(error, "response", null);
  const { errorMessage } = data;

  const errorResponse = {
    message: errorMessage,
    status,
    statusText,
  };

  console.error(errorResponse);
  return JSON.stringify(errorResponse);
};
