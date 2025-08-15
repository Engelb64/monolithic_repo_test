import { useMemo } from "react";
import gql from "graphql-tag";
import { useQuery } from "react-apollo";

import { EXPENSE_FIELD_FRAGMENT } from "../services/graphql/fragments";
import { GET_CONDITION_BUILDER_CONTEXT } from "../services/graphql/queries";
import { isReceiptField, RECEIPT_VALUES } from "../utils/rules";

export const GET_EXPENSE_FIELDS = gql`
  query ($sortFields: String) {
    expenseFields(sort: $sortFields) {
      ...expenseField
      operators @client
      valuesQuery @client
    }
  }
  ${EXPENSE_FIELD_FRAGMENT}
`;

const useConditionBuilderContext = (
  canBeUsedOn,
  excludedFieldProperty = null,
  loadACtxData = false,
) => {
  const { data, loading, error } = useQuery(
    loadACtxData ? GET_CONDITION_BUILDER_CONTEXT : GET_EXPENSE_FIELDS,
  );
  const { expenseFields = [], ...context } = data || {};

  const { outputFields, unusedExpenseFields } = useMemo(
    () =>
      expenseFields.reduce(
        (acc, field) => {
          const output = {
            ...field,
            field: field.property,
            defaultValueLabel: null,
          };
          if (isReceiptField(field.property)) {
            output.values = RECEIPT_VALUES;
            output.valuesQuery = {
              optionKey: "ID",
              optionValue: "name",
            };
          }
          if (
            Array.isArray(field.canBeUsedOn) &&
            field.canBeUsedOn.includes(canBeUsedOn) &&
            field.property !== excludedFieldProperty
          ) {
            acc.outputFields.push(output);
          } else {
            acc.unusedExpenseFields.push(output);
          }
          return acc;
        },
        { outputFields: [], unusedExpenseFields: [] },
      ),
    [canBeUsedOn, excludedFieldProperty, expenseFields],
  );

  return {
    loading,
    error,
    expenseFields: outputFields,
    unusedExpenseFields,
    context,
  };
};

export default useConditionBuilderContext;
