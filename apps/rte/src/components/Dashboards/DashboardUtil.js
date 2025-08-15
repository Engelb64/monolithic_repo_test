import CostCenterIcon from "../../assets/imgs/cost-center-icon.svg?react";
import ExpenseTypeIcon from "../../assets/imgs/expense-type-icon.svg?react";
import MerchantIcon from "../../assets/imgs/merchant-icon.svg?react";
import { stringifyObjectArrayByProperty } from "../../utils";

export const PivotNames = {
  costCenter: "costcenter",
  expenseType: "expensetype",
  employee: "employee",
  merchant: "merchant",
  customFields: "customfields",
};

export const PivotTypes = {
  costcenter: {
    name: "costcenter",
    expenseProperty: "costCenterID",
    icon: CostCenterIcon,
  },
  expensetype: {
    name: "expensetype",
    expenseProperty: "expenseTypeID",
    icon: ExpenseTypeIcon,
  },
  employee: { name: "employee", expenseProperty: "userID", icon: "" },
  merchant: {
    name: "merchant",
    expenseProperty: "merchant.ID",
    icon: MerchantIcon,
  },
  customFields: {
    name: "customFields",
    expenseProperty: "customFields",
    icon: ExpenseTypeIcon,
  },
};

/**
 * Returns an encoded string to represent the path of a breadcrumb
 * @param breadcrumb
 * @returns {string}
 */
export const encodePageID = (breadcrumb) =>
  encodeURI(btoa(stringifyObjectArrayByProperty(breadcrumb, "type")));

/**
 * Returns an array of the path of a breadcrumb from an encoded string
 * @param breadcrumb
 * @returns {string[]}
 */
export const decodePageID = (breadcrumb) => atob(decodeURI(breadcrumb)).split(":");

/**
 * Builds the following structure for the InsightsDetail page to display tiles:
 *
 * [
 *   { type: '1', id: '111', label: 'Software' },
 *   { type: '2', id: '222', label: 'Engineering' },
 *   { type: '3', id: '333', label: 'Timothy Kim' },
 *   { type: '4', id: '444', label: 'Acme' },
 * ]
 *
 * @param path
 * @param breadcrumbData
 * @returns {Array}
 */
export const buildBreadcrumb = (path, breadcrumbData) => {
  const bc = [];
  path.forEach((value) => {
    if (breadcrumbData[value]) {
      bc.push({ type: value, ...breadcrumbData[value] });
    }
  });
  return isValidBreadcrumb(bc) ? bc : [];
};

/**
 * Check if breadcrumb is valid
 * @returns {boolean}
 */
export const isValidBreadcrumb = (breadcrumb) => {
  let isValid = true;

  // Check the number of elements
  if (!breadcrumb?.length || breadcrumb.length > Object.keys(PivotTypes).length) {
    return false;
  }

  // Check that all elements have data
  const types = [];
  breadcrumb.forEach((bc) => {
    if (
      !Object.keys(PivotTypes).includes(bc.type) ||
      types.includes(bc.type) ||
      !bc.id ||
      !bc.label
    ) {
      isValid = false;
    }
    types.push(bc.type);
  });

  return isValid;
};

/**
 * Builds a queryFilter using date range and breadcrumb
 * @param {
 *   dateRange
 *   breadcrumb
 *   wrapCustomFields = false
 * }
 */
export const buildQueryFilter = ({ dateRange, breadcrumb, wrapCustomFields = false }) => {
  const filter = {
    postedDateTime: {
      operator: "range",
      value: [dateRange.start.format(), dateRange.end.format()],
    },
  };

  breadcrumb.forEach(({ type, id, label }) => {
    const { name, expenseProperty } = PivotTypes[type];

    const key = name === "customFields" ? `${expenseProperty}.${id}` : expenseProperty;
    const customLabel = wrapCustomFields ? `"${label}"` : label;

    filter[key] = {
      operator: "eq",
      value: name === "customFields" ? customLabel : id,
    };
  });

  return filter;
};
