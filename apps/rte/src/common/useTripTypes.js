import { useMemo } from "react";
import gql from "graphql-tag";
import { clone, get } from "lodash";
import { useMutation, useQuery } from "react-apollo";

export const ADD_EXPENSE_FIELD_VALUE = gql`
  mutation addExpenseFieldValue($fieldID: ID!, $input: ExpenseFieldValueInput!) {
    addExpenseFieldValue(fieldID: $fieldID, input: $input) {
      appliedChanges {
        ID
        name
        category
      }
      notAppliedChanges {
        changes {
          name
        }
        reason
      }
    }
  }
`;

export const UPDATE_EXPENSE_FIELD_ITEM_VALUES = gql`
  mutation updateExpenseFieldItemValues(
    $fieldID: ID!
    $listItemID: ID!
    $input: ExpenseFieldValueNameInput!
  ) {
    updateExpenseFieldItemValues(fieldID: $fieldID, listItemID: $listItemID, input: $input) {
      ID
      name
      category
      isDeleted
    }
  }
`;

export const GET_PAGE_CONTEXT = gql`
  {
    expenseFields(showDeleted: false) {
      ID
      property
      name
    }
  }
`;

export const GET_TRIP_TYPES_VALUES = gql`
  query expenseFieldValues($fieldID: ID!) {
    expenseFieldValues(fieldID: $fieldID, showDeleted: true, showHidden: true) {
      items {
        ID
        name
        category
        isDeleted
      }
    }
  }
`;

export const GET_CATEGORY_VALUES = gql`
  query expenseFieldValues($fieldID: ID!) {
    expenseFieldValues(fieldID: $fieldID, showDeleted: true, showHidden: true) {
      items {
        ID
        name
        isDeleted
      }
    }
  }
`;

const getActionTripType = ({ query, fieldID, getParam }) => {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const [actionTripType, { loading }] = useMutation(query, {
    awaitRefetchQueries: true,
    refetchQueries: [
      {
        query: GET_TRIP_TYPES_VALUES,
        variables: { fieldID },
      },
    ],
  });

  const mutationRequest = async (tripType, listItemID = null) => {
    const variables = {
      fieldID,
      input: tripType,
    };
    if (listItemID) variables.listItemID = listItemID;

    const { data: responseData } = await actionTripType({
      variables,
    });

    const result = get(responseData, getParam);
    const notAppliedChanges = result?.notAppliedChanges?.find(
      (c) => c?.changes?.name === tripType.name,
    );

    if (notAppliedChanges) {
      throw new Error(notAppliedChanges.reason);
    }

    return result;
  };

  return {
    mutationRequest,
    loading,
  };
};

export const useUpdateTripType = (fieldID) =>
  getActionTripType({
    query: UPDATE_EXPENSE_FIELD_ITEM_VALUES,
    fieldID,
    getParam: "updateExpenseFieldItemValues",
  });

export const useAddTripType = (fieldID) =>
  getActionTripType({
    query: ADD_EXPENSE_FIELD_VALUE,
    fieldID,
    getParam: "addExpenseFieldValue",
  });

export default () => {
  const {
    data,
    loading: loadingExpenseFields,
    error: errorExpenseFields,
  } = useQuery(GET_PAGE_CONTEXT, {
    fetchPolicy: "network-only",
    nextFetchPolicy: "cache-first",
  });

  const tripTypeField = useMemo(
    () => data?.expenseFields?.find((item) => item.property === "fields.travel.tripTypeID"),
    [data],
  );

  const tripTypeCategoryField = useMemo(
    () => data?.expenseFields?.find((item) => item.property === "fields.travel.tripTypeCategory"),
    [data],
  );

  const {
    data: tripTypesData,
    error: errorTripTypes,
    loading: loadingTripTypes,
  } = useQuery(GET_TRIP_TYPES_VALUES, {
    variables: { fieldID: tripTypeField?.ID },
    skip: !tripTypeField?.ID,
  });

  const {
    data: tripTypeCategories,
    error: errorTripTypeCategories,
    loading: loadingTripTypeCategories,
  } = useQuery(GET_CATEGORY_VALUES, {
    variables: { fieldID: tripTypeCategoryField?.ID },
    skip: !tripTypeCategoryField?.ID,
  });

  const CATEGORIES = useMemo(
    () => clone(get(tripTypeCategories, "expenseFieldValues.items", [])),
    [tripTypeCategories],
  );

  return {
    tripTypes: get(tripTypesData, "expenseFieldValues.items", []),
    tripTypeCategories: CATEGORIES,
    loading: loadingExpenseFields || loadingTripTypes || loadingTripTypeCategories,
    error: errorExpenseFields || errorTripTypes || errorTripTypeCategories,
    tripTypeField,
  };
};
