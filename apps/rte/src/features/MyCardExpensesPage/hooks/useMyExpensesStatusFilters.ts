import { useMemo } from "react";
import { useQuery } from "react-apollo";

import { GET_MY_EXPENSE_FILTERS } from "../../../services/graphql/queries";
import { ExpenseStatuses, MyExpenseFilters } from "../../../utils/expense";
import type { ExpenseFilter, GetMyExpenseFiltersQueryResponse } from "../types";

const useMyExpensesStatusFilters = (delegateOf?: string | null) => {
  const { data, loading, error, refetch } = useQuery<GetMyExpenseFiltersQueryResponse>(
    GET_MY_EXPENSE_FILTERS,
    {
      variables: {
        delegateOf,
      },
    },
  );

  const filters = useMemo<ExpenseFilter[] | null>(() => {
    if (!data) {
      return null;
    }

    const todoStatuses = [
      ExpenseStatuses.Unsubmitted,
      ExpenseStatuses.PendingSettlement,
      ExpenseStatuses.ReadyToSubmit,
    ];

    const doneStatuses = [
      ExpenseStatuses.Submitted,
      ExpenseStatuses.ReadyToPost,
      ExpenseStatuses.Approved,
      ExpenseStatuses.Rejected,
    ];

    const counts = data.myExpenseFilters.reduce(
      (acc, { code, count }) => {
        if (todoStatuses.includes(code)) {
          return {
            ...acc,
            todo: acc.todo + count,
          };
        }

        if (doneStatuses.includes(code)) {
          return {
            ...acc,
            done: acc.done + count,
          };
        }

        return acc;
      },
      {
        todo: 0,
        done: 0,
      },
    );

    const todo: ExpenseFilter = {
      key: MyExpenseFilters.NotSubmitted,
      filter: todoStatuses.join(","),
      count: counts.todo,
      showCount: true,
      label: "To do",
    };

    const done: ExpenseFilter = {
      key: MyExpenseFilters.Submitted,
      filter: doneStatuses.join(","),
      count: counts.done,
      showCount: false,
      label: "Done",
    };

    return [todo, done];
  }, [data]);

  return {
    filters,
    loading,
    error,
    refetch,
  };
};

export default useMyExpensesStatusFilters;
