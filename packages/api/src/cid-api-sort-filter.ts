import moment from "moment";

import type { IContext } from "@core/common";

import { performFilter } from "./filters";
import { performSort } from "./sorters";

export const filterGetPropertyArray = (filterValue: any, property: any) => {
  return filterValue
    ? parseFilters(`${filterValue};`)?.filter((filter) => filter.property === property)
    : [];
};

export type TPerformFilterAndSort = {
  ctx: IContext | null;
  filterValue: string | null | undefined;
  items: any[];
  sortValue: string | null;
};

export type TFilter = {
  operator: any;
  property: any;
  value: any;
};

export const performFilterAndSort = ({
  filterValue,
  sortValue,
  items,
  ctx,
}: TPerformFilterAndSort) => {
  let processedData = items;

  const startTime = Date.now();
  if (filterValue) {
    const filters = parseFilters(`${filterValue};`);
    ctx?.logger.verbose(`Filter value ${filterValue}`);

    filters?.forEach((filter) => {
      ctx?.logger.verbose("Items length before filtering", processedData.length);
      processedData = performFilter({
        property: filter?.property,
        values: getFilterValuesArray(filter?.value),
        operator: filter?.operator,
        items: processedData,
      });
      ctx?.logger.verbose(
        "Items length after filtering by ${filter?.property}",
        processedData.length,
      );
    });

    // Tracking time taken in filtering for performance measure
    const endTime = Date.now();
    const diff = moment.duration(endTime - startTime);

    ctx?.logger.verbose("Total time in filtering ", diff.asSeconds());
    ctx?.logger.verbose("Items length after filtering ", processedData.length);
  }

  if (sortValue) {
    const sortResults = parseSortOptions(sortValue);
    ctx?.logger.verbose(`Sort value after parsing ${sortValue}`);

    processedData = performSort(sortResults.properties, sortResults.sortOrders, processedData);
  }

  ctx?.logger.verbose("Returning filtered data.");

  return processedData;
};

// This function matches regex patterns and returns all matching substrings
const matchAll = function (input: string, regex: RegExp) {
  let match;
  const allMatches: string[] = [];
  do {
    match = regex.exec(input);
    if (match?.[0]) {
      allMatches.push(match);
    }
  } while (match?.[0]);
  return allMatches;
};

const parseFilters = (input: string): TFilter[] | undefined => {
  /* eslint-disable-next-line no-useless-escape */
  const filterRegex = /([a-zA-Z.]*)\[(\w*)\]\:(.*?)\;|$/g; // This regex works with a limitation that filter string should have ';' at the end
  const matches = matchAll(input, filterRegex);
  return matches.map((match) => {
    const [, property, operator, value] = match;
    return {
      property,
      operator,
      value,
    };
  });
};

const parseSortOptions = (input: string): { properties: string[]; sortOrders: string[] } => {
  const properties: any[] = [];
  const sortOrders: any[] = [];
  const sortRegex = /([a-zA-Z.]*?)\[(\w*)\]/g;

  const normalizedSortValue = normalizeSortValue(input.split(";"));
  const matches = matchAll(normalizedSortValue, sortRegex);

  matches.forEach((match) => {
    const [, property, order] = match;
    properties.push(property);
    sortOrders.push(order);
  });

  return { properties, sortOrders };
};

const normalizeSortValue = function (sortValuesArray: any[]) {
  return sortValuesArray
    .map((sortValue) => {
      const hasSortOrder = validateSortOrder(sortValue);
      return hasSortOrder ? sortValue : `${sortValue}[asc]`;
    })
    .join(";");
};

const validateSortOrder = function (sortValue: string) {
  if (sortValue.includes("[") && sortValue.includes("]", sortValue.length - 1)) {
    return sortValue.includes("desc") || sortValue.includes("asc");
  }
  return false;
};

const getFilterValuesArray = function (filterValues: string) {
  if (!filterValues) {
    return [];
  }
  return filterValues.split(",");
};
