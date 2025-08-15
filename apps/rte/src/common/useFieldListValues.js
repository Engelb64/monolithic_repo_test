import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import gql from "graphql-tag";
import { get, isEmpty } from "lodash";
import { useMutation, useQuery } from "react-apollo";

import {
  FIELD_LIST_VALUES_PAGE_LIMIT,
  GET_EXPENSE_FIELD,
  GET_EXPENSE_FIELD_VALUES,
  GET_FIELD_LIST_VALUES,
} from "../services/graphql/queries";

const EXPENSE_FIELD_VALUE_UPDATING_RESULT_FRAGMENT = gql`
  fragment ExpenseFieldValuesUpdatingFragment on ExpenseFieldValuesUpdatingResult {
    appliedChanges {
      ID
      name
    }
    notAppliedChanges {
      changes {
        ID
        name
      }
      reason
    }
  }
`;

const getListValuesRefetchQueries = (
  fieldID,
  searchValue,
  refetchField = false,
  offset = null,
  skipFetchListValues = false,
  showDeleted = false,
) => {
  const queries = [];
  if (!skipFetchListValues) {
    queries.push({
      query: GET_FIELD_LIST_VALUES,
      variables: {
        fieldID,
        limit: FIELD_LIST_VALUES_PAGE_LIMIT,
        offset,
        contains: searchValue,
        showDeleted,
      },
    });
  }
  // refetch query for data selector
  queries.push({
    query: GET_EXPENSE_FIELD_VALUES,
    variables: {
      fieldID,
      showHidden: true,
    },
  });

  if (refetchField) {
    queries.push({
      query: GET_EXPENSE_FIELD,
      variables: { id: fieldID, injectusers: true, insertlistitems: false },
    });
  }
  return queries;
};

export const ADD_EXPENSE_FIELD_VALUE = gql`
  mutation addExpenseFieldValue($fieldID: ID!, $input: ExpenseFieldValueInput!) {
    addExpenseFieldValue(fieldID: $fieldID, input: $input) {
      ...ExpenseFieldValuesUpdatingFragment
    }
  }
  ${EXPENSE_FIELD_VALUE_UPDATING_RESULT_FRAGMENT}
`;

export const UPDATE_EXPENSE_FIELD_VALUE_NAMES = gql`
  mutation updateExpenseFieldValueNames($fieldID: ID!, $input: ExpenseFieldValueNamesInput!) {
    updateExpenseFieldValueNames(fieldID: $fieldID, input: $input) {
      ...ExpenseFieldValuesUpdatingFragment
    }
  }
  ${EXPENSE_FIELD_VALUE_UPDATING_RESULT_FRAGMENT}
`;

export const DEACTIVATE_LIST_ITEMS = gql`
  mutation deactivateExpenseFieldValues($fieldID: ID!, $listItemIDs: [ID!]) {
    deactivateExpenseFieldValues(fieldID: $fieldID, listItemIDs: $listItemIDs) {
      ID
      isDeleted
    }
  }
`;

export const REMOVE_PURPOSE = gql`
  mutation removePurpose($listItemID: ID!, $userID: ID!, $fieldID: ID!) {
    removePurpose(listItemID: $listItemID, userID: $userID, fieldID: $fieldID) {
      ID
    }
  }
`;

export const REACTIVATE_LIST_ITEMS = gql`
  mutation reactivateExpenseFieldValues($fieldID: ID!, $listItemIDs: [ID!]) {
    reactivateExpenseFieldValues(fieldID: $fieldID, listItemIDs: $listItemIDs) {
      ID
      isDeleted
    }
  }
`;

const useFieldListValues = (field) => {
  const defaultValues = useRef([]);

  const savedPageNumber = useRef(1);
  const savedOffset = useRef(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [searchValue, setSearchValue] = useState("");
  const [showDeleted, setShowDeleted] = useState(false);
  const [fieldListItems, setFieldListItems] = useState(defaultValues.current);

  const lowerCaseFieldListItemNames = useMemo(
    () => fieldListItems?.map(({ name }) => name?.toLowerCase() ?? []),
    [fieldListItems],
  );

  const setSavedPageNumber = (newValue) => {
    savedPageNumber.current = newValue;
  };

  const setSavedOffset = (newValue) => {
    savedOffset.current = newValue;
  };

  const updateExpenseFieldValuesInCache = (cache, obj, isDeleted) => {
    const prev = cache.readQuery({
      query: GET_FIELD_LIST_VALUES,
      variables: {
        fieldID: field?.ID,
        limit: FIELD_LIST_VALUES_PAGE_LIMIT,
        offset: savedOffset.current,
        contains: searchValue,
        showDeleted,
      },
    });
    cache.writeQuery({
      query: GET_FIELD_LIST_VALUES,
      variables: {
        fieldID: field?.ID,
        limit: FIELD_LIST_VALUES_PAGE_LIMIT,
        offset: savedOffset.current,
        contains: searchValue,
      },
      data: {
        expenseFieldValues: {
          ...prev.expenseFieldValues,
          items: prev.expenseFieldValues?.items?.map((item) => {
            const el = obj.find((val) => val.fieldID === item.ID);
            if (!el) return item;
            return {
              ...item,
              isDeleted,
            };
          }),
        },
      },
    });
  };

  const { data, loading, error, fetchMore, refetch } = useQuery(GET_FIELD_LIST_VALUES, {
    variables: {
      fieldID: field?.ID,
      limit: FIELD_LIST_VALUES_PAGE_LIMIT,
      showDeleted: false,
      includeVisibilityRules: field?.rulesExceedsPayloadSize ?? false,
    },
    fetchPolicy: "network-only",
    notifyOnNetworkStatusChange: true,
    skip: !field?.ID,
  });
  const setShowDeletedFieldValues = useCallback(
    (value) => {
      setShowDeleted(value);
      setPageNumber(1);
      setSavedPageNumber(1);
      setSavedOffset(null);
      refetch({
        fieldID: field?.ID,
        limit: FIELD_LIST_VALUES_PAGE_LIMIT,
        offset: null,
        contains: searchValue,
        showDeleted: value,
      });
    },
    [field, refetch, searchValue],
  );

  const [addListItemToES, { loading: addingListItem }] = useMutation(ADD_EXPENSE_FIELD_VALUE, {
    awaitRefetchQueries: true,
    refetchQueries: getListValuesRefetchQueries(
      field?.ID,
      searchValue,
      false,
      null,
      false,
      showDeleted,
    ),
  });

  const [renameListItemsInESMutation, { loading: renamingListItems }] = useMutation(
    UPDATE_EXPENSE_FIELD_VALUE_NAMES,
    {
      awaitRefetchQueries: true,
      refetchQueries: getListValuesRefetchQueries(
        field?.ID,
        searchValue,
        true,
        null,
        false,
        showDeleted,
      ),
    },
  );

  const [deactivateListItemsInESMutation, { loading: deactivatingListItems }] = useMutation(
    DEACTIVATE_LIST_ITEMS,
    {
      awaitRefetchQueries: true,
      refetchQueries: getListValuesRefetchQueries(
        field?.ID,
        searchValue,
        false,
        showDeleted ? savedOffset.current : null,
        false,
        showDeleted,
      ),
    },
  );

  const [reactivateListItemsInESMutation, { loading: reactivatingListItems }] = useMutation(
    REACTIVATE_LIST_ITEMS,
    {
      awaitRefetchQueries: true,
      refetchQueries: getListValuesRefetchQueries(
        field?.ID,
        searchValue,
        false,
        savedOffset.current,
        true,
        showDeleted,
      ),
      update: (cache, { data: { reactivateExpenseFieldValues } }) => {
        try {
          updateExpenseFieldValuesInCache(cache, reactivateExpenseFieldValues, false);
        } catch (err) {
          console.error(err);
        }
      },
    },
  );

  const [removePurposeInESMutation, { loading: removingPurpose }] = useMutation(REMOVE_PURPOSE, {
    awaitRefetchQueries: true,
    refetchQueries: getListValuesRefetchQueries(
      field?.ID,
      searchValue,
      false,
      savedOffset.current,
      true,
      showDeleted,
    ),
  });

  useEffect(() => {
    setFieldListItems(field?.values || defaultValues.current);
  }, [field]);

  const addNewListItem = async (item) => {
    if (lowerCaseFieldListItemNames.includes(item.name.toLowerCase())) {
      throw new Error("item already exists");
    } else {
      const newFieldListItems = [...fieldListItems, item];
      setFieldListItems(newFieldListItems);
      return newFieldListItems;
    }
  };

  const renameListItem = async (item) => {
    const newFieldListItems = [...fieldListItems];
    const itemToRename = newFieldListItems.find((i) => i.ID === item.ID);
    const duplicatedName = lowerCaseFieldListItemNames.find((n) => n === item.name.toLowerCase());
    if (
      !isEmpty(duplicatedName) &&
      itemToRename &&
      duplicatedName !== itemToRename.name.toLowerCase()
    ) {
      throw new Error("item already exists");
    } else {
      if (itemToRename) {
        itemToRename.ID = item.name;
        itemToRename.name = item.name;
        setFieldListItems(newFieldListItems);
      }
      return newFieldListItems;
    }
  };

  const addNewListItemToES = async (item) => {
    const { data: responseData } = await addListItemToES({
      variables: {
        fieldID: field.ID,
        input: {
          name: item.name,
          description: item.description,
        },
      },
    });

    const result = get(responseData, "addExpenseFieldValue");
    const appliedChanges = result?.appliedChanges?.find((changes) => changes.name === item.name);
    const notAppliedChanges = result?.notAppliedChanges?.find(
      (c) => c?.changes?.name === item.name,
    );
    if (notAppliedChanges) {
      throw new Error(notAppliedChanges.reason);
    }
    if (appliedChanges) {
      setPageNumber(1);
      setSavedPageNumber(1);
      setSavedOffset(null);
    }
  };

  const renameListItemsInES = async (item) => {
    const { data: responseData } = await renameListItemsInESMutation({
      variables: {
        fieldID: field.ID,
        input: {
          listItems: [item],
        },
      },
    });
    const result = get(responseData, "updateExpenseFieldValueNames");
    const appliedChanges = result?.appliedChanges?.find((changes) => changes.ID === item.ID);
    const notAppliedChanges = result?.notAppliedChanges?.find((c) => c?.changes?.ID === item.ID);
    if (notAppliedChanges) {
      throw new Error(notAppliedChanges.reason);
    }
    if (appliedChanges) {
      setPageNumber(1);
      setSavedPageNumber(1);
      setSavedOffset(null);
    }
  };

  const deactivateListItemsInES = async (expenseFieldID, listItemIDs) => {
    await deactivateListItemsInESMutation({
      variables: {
        fieldID: expenseFieldID,
        listItemIDs,
      },
    });
    if (!showDeleted) {
      setPageNumber(1);
      setSavedPageNumber(1);
      setSavedOffset(null);
    }
  };

  const reactivateListItemsInES = async (expenseFieldID, listItemIDs) => {
    await reactivateListItemsInESMutation({
      variables: {
        fieldID: expenseFieldID,
        listItemIDs,
      },
    });
  };

  const removePurposeInES = async (expenseFieldID, listItemID, userID) => {
    await removePurposeInESMutation({
      variables: {
        fieldID: expenseFieldID,
        listItemID,
        userID,
      },
    });
  };

  const search = useMemo(
    () => (searchWord) => {
      // save search word in internal state to use it while refetching
      if (searchWord === "") {
        setPageNumber(savedPageNumber.current);
        refetch({
          fieldID: field?.ID,
          limit: FIELD_LIST_VALUES_PAGE_LIMIT,
          offset: savedOffset.current,
          contains: "",
        });
      } else {
        setPageNumber(1);
        refetch({
          fieldID: field?.ID,
          limit: FIELD_LIST_VALUES_PAGE_LIMIT,
          offset: null,
          contains: searchWord,
        });
      }
      setSearchValue(searchWord);
    },
    [field, refetch],
  );

  if (!field?.ID) {
    return {
      paginationParams: null,
      data: fieldListItems,
      loading: false,
      addNewListItem,
      renameListItem,
    };
  }

  const visibilityRulesFromFieldList = get(data, "expenseFieldValues.visibilityRules", []);
  const visibilityRules = field?.rulesExceedsPayloadSize
    ? visibilityRulesFromFieldList
    : (field?.visibilityRules ?? []);
  return {
    paginationParams: {
      pagination: {
        ...get(data, "expenseFieldValues.pagination"),
        current: pageNumber,
      },
      fetchMore,
      limit: FIELD_LIST_VALUES_PAGE_LIMIT,
      onPageChanged: ({ currentPageNumber, currentOffset }) => {
        setPageNumber(currentPageNumber);
        if (searchValue === "") {
          setSavedPageNumber(currentPageNumber);
          setSavedOffset(currentOffset);
        }
      },
    },
    loading:
      loading ||
      addingListItem ||
      renamingListItems ||
      deactivatingListItems ||
      reactivatingListItems ||
      removingPurpose,
    error,
    data: get(data, "expenseFieldValues.items", fieldListItems),
    visibilityRules,
    addNewListItem: addNewListItemToES,
    renameListItem: renameListItemsInES,
    deactivateListItems: deactivateListItemsInES,
    reactivateListItems: reactivateListItemsInES,
    removePurpose: removePurposeInES,
    search,
    refetch,
    setPageNumber,
    setShowDeletedFieldValues,
    showDeleted,
  };
};

export default useFieldListValues;
