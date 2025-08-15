import _forEach from "lodash/forEach";

export { userHasFeatures } from "../userHasFeatures";

export const urlToList = (url) => {
  if (url === "/") return ["/"];
  const urllist = url.split("/").filter(Boolean);
  return urllist.map((urlItem, index) => `/${urllist.slice(0, index + 1).join("/")}`);
};

export const constructFilterQuery = (filters) =>
  Object.entries(filters ?? {})
    .map(
      ([field, { operator, value }]) =>
        `${field}[${operator}]:${
          Array.isArray(value)
            ? value.map((item) => (operator.includes("range") ? item : `"${item}"`)).join(",")
            : value
        }`,
    )
    .join(";") || undefined;
