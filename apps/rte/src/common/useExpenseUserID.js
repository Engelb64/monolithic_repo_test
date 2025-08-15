import { useApolloClient } from "react-apollo";
import { useRouteMatch } from "react-router-dom";

import { RoleCode } from "@core/access-checker";

import { GET_EXPENSE } from "../services/graphql/queries";
import { definePriorityRole } from "../utils";

export const useExpenseUserID = (expenseID, delegateOf) => {
  const client = useApolloClient();
  const match = useRouteMatch();
  const prioritizeRole = definePriorityRole(match) || RoleCode.SP;

  try {
    const expenseFromCacheData =
      expenseID &&
      client.readQuery({
        query: GET_EXPENSE,
        variables: {
          id: expenseID,
          delegateOf,
          prioritizeRole,
        },
      });

    return expenseFromCacheData?.expense?.userID;
  } catch {
    return undefined;
  }
};
