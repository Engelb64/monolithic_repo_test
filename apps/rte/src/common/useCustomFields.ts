import { useMemo } from "react";
import { get, isArray } from "lodash";
import { useQuery } from "react-apollo";

import { GET_EXPENSE_FIELDS } from "../services/graphql/queries";

const useCustomFields = (
  canBeUsedOn: string | undefined = undefined,
  showDeleted = false,
  skip = false,
) => {
  const { data, loading } = useQuery(GET_EXPENSE_FIELDS, {
    fetchPolicy: "cache-and-network",
    skip,
  });

  const customFields = useMemo(() => {
    if (loading || !data) {
      return [];
    }

    let expenseFields = get(data, "expenseFields", []);

    if (!showDeleted) {
      expenseFields = expenseFields.filter((field) => !field.isDeleted);
    }

    // filter by canBeUsedOn criteria
    if (canBeUsedOn) {
      expenseFields = expenseFields.filter(
        (field) => isArray(field.canBeUsedOn) && field.canBeUsedOn.includes(canBeUsedOn),
      );
    }

    // can be extended with any others properties of expenseField
    return expenseFields.map(({ property, name, ID }) => ({
      property,
      name,
      ID,
    }));
  }, [loading, data, canBeUsedOn, showDeleted]);

  // returns fields like { property, name }
  return { customFields, loading };
};

export default useCustomFields;
