import { useEffect, useMemo } from "react";
import { useLazyQuery } from "react-apollo";

import { RoleCode } from "@core/access-checker";

import { getNextExpenseIdsQuery } from "../services/graphql/queries";
import { EXPENSE_HUB_VIEW_NAME } from "../utils/constants";
import { ExpenseStatuses, getTableFilterByID, TabName } from "../utils/expense";
import {
  EXPENSEHUB_EXPENSE_DETAILS,
  MY_APPROVALS_EXPENSE_DETAILS,
  MYCARD_EXPENSE_DETAILS,
  SPEND_EXPENSE_DETAILS,
} from "../utils/routes";
import { buildSortString } from "./buildSortString";
import { constructFilterQuery } from "./core-refactor/utils";
import usePersistentCache from "./usePersistentCache";
import usePersistentStorage, { MY_EXPENSES_PAGE_SORT_VALUE } from "./usePersistentStorage";

const settingForMyExpenses = {
  status: `${ExpenseStatuses.Unsubmitted},${ExpenseStatuses.ReadyToSubmit},${ExpenseStatuses.PendingSettlement}`,
  notNeedToCheckFilter: true,
  pageName: "myexpenses",
  additionalFields: `
      isOOP
      isMileage
    `,
  keySortValue: MY_EXPENSES_PAGE_SORT_VALUE,
  cachingKey: "myExpensePageFilterQuery",
};

const settingForExpenseHub = {
  prioritizeRole: RoleCode.FM,
  cachingKey: "ExpenseHubPage",
  notNeedToCheckFilter: false,
  pageName: "expensehub",
  additionalFields: "",
  keySortValue: "ExpenseHubPageSort",
};

const settingForMyApprovals = {
  prioritizeRole: RoleCode.EA,
  cachingKey: "MyApprovalsPage",
  notNeedToCheckFilter: false,
  pageName: "myapprovals",
  additionalFields: "",
  keySortValue: "MyApprovalsPageSort",
};

const excludedTabs = new Set([TabName.TAB_DONE, TabName.TAB_ARCHIVED]);
const pageSettings = {
  [EXPENSEHUB_EXPENSE_DETAILS]: settingForExpenseHub,
  [MY_APPROVALS_EXPENSE_DETAILS]: settingForMyApprovals,
  [MYCARD_EXPENSE_DETAILS]: settingForMyExpenses,
  [SPEND_EXPENSE_DETAILS]: settingForMyExpenses,
};

const useLoadNextExpenseIDs = ({ expenseID, pathPage, delegateOf }) => {
  const setting = pageSettings[pathPage];
  const [defaultFilter] = usePersistentCache(setting?.cachingKey);
  const [sortValue] = usePersistentStorage(setting?.keySortValue);
  const [getNextExpenseIds, { data: { nextExpenseIDs = [] } = {}, loading, error }] = useLazyQuery(
    getNextExpenseIdsQuery(setting?.additionalFields),
    {
      fetchPolicy: "network-only",
    },
  );

  const isFilterQueryConstructed = defaultFilter?.isQueryConstructed ?? false;
  const filterQuery = defaultFilter?.tileQuery?.query;
  const selectedTab = defaultFilter?.selectedTab;
  const query = getTableFilterByID(selectedTab, defaultFilter);
  const searchQuery = query?.searchQuery;

  const filter = useMemo(
    () =>
      isFilterQueryConstructed
        ? defaultFilter?.filterQuery
        : constructFilterQuery({ ...filterQuery, ...searchQuery }),
    [isFilterQueryConstructed, defaultFilter, filterQuery, searchQuery],
  );
  const approvalStatus = query?.approvalStatus;
  const viewName = EXPENSE_HUB_VIEW_NAME[selectedTab];
  const sort = buildSortString(sortValue?.sortFieldId, sortValue?.sortDirection);

  const variables = useMemo(
    () => ({
      searchParams: {
        limit: 1,
        expenseID,
        pageName: setting?.pageName,
        searchParams: {
          viewName,
          filter,
          prioritizeRole: setting?.prioritizeRole,
          approvalStatus,
          status: setting?.status,
          delegateOf,
          sort: sort || undefined,
        },
      },
    }),
    [expenseID, viewName, filter, setting, approvalStatus, delegateOf, sort],
  );

  useEffect(
    () => {
      if (
        (defaultFilter != null || setting?.notNeedToCheckFilter) &&
        !excludedTabs.has(selectedTab)
      ) {
        getNextExpenseIds({
          variables,
        });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [defaultFilter, variables, setting, selectedTab],
  );
  return {
    // this property for expense from expense hub or my approval page
    returnOnExpenseHubOrMyApproval: defaultFilter == null && !setting?.notNeedToCheckFilter,
    nextExpenseIDs,
    loading,
    error,
  };
};

export default useLoadNextExpenseIDs;
