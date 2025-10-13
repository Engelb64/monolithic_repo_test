import _ from "lodash";

import { filterGetPropertyArray } from "@core/api";
import { Users, type IExpense } from "@core/center-sdk";
import { AccessChecker, Permissions, RoleCode, type IContext } from "@core/common";

import { CostCenters } from "../CostCenters";
import { ExpenseTypes } from "../ExpenseTypes";
import { SortOrderType } from "../Types";
import viewSortScripts from "../viewSortScripts";

export const DEFAULT_SIZE_LIMIT = 25;
export const DEFAULT_SORT_FIELD = "postedDateTime";

const convertArrayToMap = (arr) =>
  arr.reduce((map, obj) => {
    const key = obj.name.toLowerCase();
    map[key] = map[key] ? `${map[key]},${obj.ID}` : obj.ID;
    return map;
  }, {});

export const getNameIDMaps = async (filter: string, orgID: string, ctx: IContext) => {
  // Define requests to execute later if necessary
  const requestsMap = {
    costcentername: () => CostCenters.getAll(orgID, ctx),
    expensetypename: () =>
      ExpenseTypes.get(
        orgID,
        { showDeleted: true, showHidden: true, includeGLCodes: false, sortByName: false },
        ctx,
      ),
    userfullname: async () => {
      //TODO: get users from requested org (for CR)
      const properties = ["ID", "firstName", "lastName"];
      const users = await Users.getAllInOrgPrivate(ctx, {
        archived: true,
        properties,
      });
      return users.map((user) => ({ ...user, name: `${user.firstName} ${user.lastName}` }));
    },
  };

  // Only use keys that are present in filter string
  const requestKeys = Object.keys(requestsMap).filter((key) =>
    (filter || "").toLowerCase().includes(key),
  );

  // Execute requests and wait for results
  const requests = requestKeys.map((key) => requestsMap[key]());
  const results = await Promise.all(requests);

  // Convert results into name to ID mappings
  return requestKeys.reduce((res, key, i) => {
    res[key] = convertArrayToMap(results[i]);
    return res;
  }, {});
};

export const fetchSortFieldAndDirection = (sort?: string, isReversed = false) => {
  let sortField = null;
  let direction: SortOrderType = SortOrderType.DESC;

  if (sort) {
    const segments = sort.split("|");
    if (segments.length === 2 && segments[0] && segments[1]) {
      // @ts-expect-error TS2322
      [sortField] = segments;
      direction =
        (segments[1].toLowerCase() as SortOrderType) === SortOrderType.ASC
          ? SortOrderType.ASC
          : SortOrderType.DESC;
      // isReversed is used for pagination for the back navigation
      if (isReversed) {
        direction = direction === SortOrderType.ASC ? SortOrderType.DESC : SortOrderType.ASC;
      }
    }
  }

  return {
    sortField,
    direction,
  };
};

export const validateSortAndOffsetValues = (sort?: string, offset?: string): boolean => {
  if (sort && offset) {
    const [sortField] = sort.split("|");
    const [offsetValue] = offset.split("|");
    // @ts-expect-error TS2538
    const viewSortScript = viewSortScripts[sortField];

    if (viewSortScript) {
      const type = viewSortScript.type || "string";

      if (type === "number") {
        // @ts-expect-error TS2345
        const parsedValue = Number.parseInt(offsetValue);

        return !_.isNaN(parsedValue) && _.isNumber(parsedValue);
      }
    }
  }
  return true;
};

export const getReimbursementFilterValues = (values: string[]) => {
  return values.reduce<{
    isDeniedPaymentExist: boolean;
    isTransferPendingExist: boolean;
    isUnpaidExist: boolean;
    statuses: string[];
  }>(
    (acc, curr) => {
      if (curr === "Reimbursable") {
        return acc;
      }
      if (curr === "Pending Transfer") {
        acc.isTransferPendingExist = true;
        return acc;
      }
      if (curr === "Unpaid") {
        acc.isUnpaidExist = true;
        return acc;
      }
      if (curr === "Denied Payment") {
        acc.isDeniedPaymentExist = true;
        return acc;
      }
      if (curr === "Payment Error") {
        /**
         * For expenses, we display the "Payment Error" bubble instead of the "Payment Cancelled" bubble.
         * Therefore, we need to include this status in the filter results for "Payment Error".
         */
        acc.statuses.push("Payment Cancelled");
      }
      acc.statuses.push(curr);
      return acc;
    },
    {
      statuses: [],
      isTransferPendingExist: false,
      isUnpaidExist: false,
      isDeniedPaymentExist: false,
    },
  );
};

export const getFilterValuesArray = (filterValues: string): string[] => {
  if (!filterValues) {
    return [];
  }
  const filtersArray: any[] = splitFilterValues(filterValues);

  if (filtersArray.length === 1) {
    if (filtersArray[0] === "false") {
      filtersArray[0] = false;
    } else if (filtersArray[0] === "true") {
      filtersArray[0] = true;
    }
  }

  return filtersArray;
};

export const splitFilterValues = (filterValues: string): any[] => {
  // Handle quoted values with commas inside
  if (filterValues.includes('","') || (filterValues.startsWith('"') && filterValues.endsWith('"'))) {
    return filterValues.split('","').map(prepareFilterValue);
  }
  
  // For date ranges in ISO format (e.g., "2024-08-03T00:00:00.000Z,2024-08-09T23:59:59.999Z")
  // Split only on commas that are followed by a year pattern (YYYY-)
  // This prevents splitting on commas within milliseconds (.000Z,2024)
  const dateRangePattern = /,(?=\d{4}-)/;
  if (dateRangePattern.test(filterValues)) {
    return filterValues.split(dateRangePattern).map(prepareFilterValue);
  }
  
  // Default: split by comma
  return filterValues.split(",").map(prepareFilterValue);
};

export const prepareFilterValue = (value: string) => value.replace(/^"?|"?$/gm, "");

export const getQueryFilterByRole = (filter: string, ctx: IContext): string => {
  let overrideFilter = filter; // Do not initialize to empty string here. Keep it null
  // If user is an Insights Viewer but not a FM then restrict response to only accessible cost centers
  const hasDirectAccess = AccessChecker.callerHasAccess(ctx.user, {
    roles: [RoleCode.FM],
    permissions: [Permissions.expenses.read, Permissions.expenses.edit],
  });

  if (ctx.user.hasRole("insightsViewer") && !hasDirectAccess) {
    overrideFilter = overrideFilter || "";
    ctx.logger.verbose("The user is an Insights Viewer so override the query filter");
    // Extract the cost center IDs the user has access to for Insights

    // @ts-expect-error TS2339
    const accessibleCCs = _.get(ctx.user.insightsViewerOf, "costCenters", []).map((cc) => cc.ID);

    if (!_.isEmpty(accessibleCCs)) {
      // Extract the cost center IDs from the request filter
      const costCenterIDsFilter = filterGetPropertyArray(overrideFilter, "costCenterID");
      if (costCenterIDsFilter?.length) {
        // Select only the IDs in common
        const commonIDs = _.intersectionWith(
          accessibleCCs,
          costCenterIDsFilter,
          (a, b) => a === b.value,
        );
        const newFilter = `costCenterID[eq]:${commonIDs.join(",")}`;
        // eslint-disable-next-line no-useless-escape
        overrideFilter.replace(/costCenterID\[\w*\]\:.*?\;|$/, newFilter); // costCenterID[eq]:1a2b3c
      } else {
        const newFilter = `costCenterID[eq]:${accessibleCCs.join(",")}`;
        const prependSeparator = overrideFilter.length ? ";" : "";
        overrideFilter = `${overrideFilter}${prependSeparator}${newFilter}`;
      }
    }
    ctx.logger.verbose("Override query filter with:", { overrideFilter });
  }
  return overrideFilter;
};

export const isNeedToSendExpenseToTinybird = (expense: IExpense): boolean => {
  const { isTransactionSettled, fields } = expense;
  return !!fields?.travel && isTransactionSettled;
};
