import { useCallback, useMemo, useState } from "react";
import gql from "graphql-tag";
import {
  get,
  isArray,
  isEmpty,
  isFunction,
  isNil,
  isNull,
  isObject,
  orderBy,
  pickBy,
  uniq,
} from "lodash";
import { useApolloClient, useMutation, useQuery } from "react-apollo";

import { ConditionOperator } from "@core/rule-builder";

import { PAGINATION_FRAGMENT } from "../services/graphql/fragments";
import { PAGE_SIZE_OPTIONS } from "../services/graphql/queries";
import { AMOUNT_ACTION_OPTIONS } from "../utils/constants";

export const GET_RULE_ITEMS = gql`
  query policyRuleItems($ruleID: ID!, $limit: Int, $offset: String) {
    policyRuleItems(ruleID: $ruleID, limit: $limit, offset: $offset) {
      items {
        ID
        conditions
        set
        validationErrors
      }
      pagination {
        ...PaginationFragment
      }
    }
  }
  ${PAGINATION_FRAGMENT}
`;

export const CREATE_MAPPING_RULE_ITEM = gql`
  mutation createPolicyRuleItem($ruleID: ID!, $input: PolicyRuleItemInput!) {
    createPolicyRuleItem(ruleID: $ruleID, input: $input) {
      ID
      conditions
      set
      validationErrors
    }
  }
`;

export const UPDATE_MAPPING_RULE_ITEM = gql`
  mutation updatePolicyRuleItem($ruleID: ID!, $itemID: ID!, $input: PolicyRuleItemInput!) {
    updatePolicyRuleItem(ruleID: $ruleID, itemID: $itemID, input: $input) {
      ID
    }
  }
`;

export const DELETE_MAPPING_RULE_ITEMS = gql`
  mutation deletePolicyRuleItems($ruleID: ID!, $itemIDs: [ID!]) {
    deletePolicyRuleItems(ruleID: $ruleID, itemIDs: $itemIDs)
  }
`;

export const UPDATE_SET_MAPPING_RULE_ITEMS = gql`
  mutation updateSetMappingPolicyRuleItems($ruleID: ID!, $itemIDs: [ID!], $set: AWSJSON!) {
    updateSetMappingPolicyRuleItems(ruleID: $ruleID, itemIDs: $itemIDs, set: $set)
  }
`;

const useFieldMappingRuleItems = (field) => {
  const { mappingRuleID } = field;
  const client = useApolloClient();
  const mappingRuleItemsPagination = localStorage.getItem("mappingRuleItemsPagination");
  const [currentPageNumber, setCurrentPageNumber] = useState(1);
  const [pageSize, setPageSize] = useState(+mappingRuleItemsPagination || +PAGE_SIZE_OPTIONS[2]);
  const [currentOffset, setCurrentOffset] = useState(null);

  const {
    data: mappingData = {},
    loading,
    networkStatus,
    error,
    fetchMore: fetchMoreRuleItems,
    refetch: refetchMappingRuleItems,
  } = useQuery(GET_RULE_ITEMS, {
    skip: !mappingRuleID,
    variables: {
      ruleID: mappingRuleID,
      limit: pageSize,
      offset: currentOffset,
    },
    fetchPolicy: "cache-and-network",
    notifyOnNetworkStatusChange: true,
  });

  const [createRuleItemMutation, { loading: ruleItemCreating }] =
    useMutation(CREATE_MAPPING_RULE_ITEM);

  const [updateRuleItemMutation, { loading: ruleItemUpdating }] =
    useMutation(UPDATE_MAPPING_RULE_ITEM);

  const [deleteRuleItemsMutation, { loading: ruleItemsDeleting }] =
    useMutation(DELETE_MAPPING_RULE_ITEMS);

  const [updateSetMappingPolicyRuleItems, { loading: setMappingRuleItemsUpdating }] = useMutation(
    UPDATE_SET_MAPPING_RULE_ITEMS,
  );

  const mergeAmountConditions = (amountKeys) => {
    if (amountKeys[0] === ConditionOperator.EQ && amountKeys.length > 1) {
      return [amountKeys.slice(0, 2).join(","), ...amountKeys.slice(2)];
    }
    return amountKeys;
  };

  const prepareConditions = useCallback((conditions) => {
    const amountConditions = pickBy(conditions, (_, key) => key.startsWith("amount"));
    if (!isEmpty(amountConditions) && !isNull(conditions?.amount)) {
      const amountConditionProperties = Object.keys(amountConditions);
      let amountKeys = uniq(
        amountConditionProperties.map((property) => property.split("_")[1]),
      ).sort();
      amountKeys = mergeAmountConditions(amountKeys);
      const amounts = amountKeys.map((key) =>
        AMOUNT_ACTION_OPTIONS.find((option) => option.ID === key),
      );
      conditions.amount = amounts;
      amountConditionProperties.forEach((property) => {
        delete conditions[property];
      });
    }
  }, []);

  const ruleItems = useMemo(() => {
    const items = mappingData?.policyRuleItems?.items;
    return items?.map((item) => {
      const conditions = JSON.parse(item.conditions);
      prepareConditions(conditions);

      return {
        ID: item.ID,
        conditions,
        set: JSON.parse(item.set),
        validationErrors: item.validationErrors || [],
      };
    });
  }, [prepareConditions, mappingData]);

  const getOptimisticRuleItemResponse = (ruleItem) => ({
    ID: ruleItem.ID,
    conditions: JSON.stringify(ruleItem.conditions),
    set: JSON.stringify(ruleItem.set),
    validationErrors: ruleItem.validationErrors,
    __typename: "PolicyRuleItem",
  });

  const updateRuleContextCache = (getUpdatesFunc) => {
    if (isFunction(getUpdatesFunc)) {
      const cachedRuleContext = client.readQuery({
        query: GET_RULE_ITEMS,
        variables: {
          ruleID: mappingRuleID,
          limit: pageSize,
          offset: currentOffset,
        },
      });
      const updates = getUpdatesFunc(cachedRuleContext);
      if (isObject(updates)) {
        client.writeQuery({
          query: GET_RULE_ITEMS,
          variables: {
            ruleID: mappingRuleID,
            limit: pageSize,
            offset: currentOffset,
          },
          data: {
            policyRuleItems: {
              ...cachedRuleContext.policyRuleItems,
              ...updates.policyRuleItems,
            },
          },
        });
      }
    } else {
      throw new Error("getUpdatesFunc must be a function.");
    }
  };

  const sortRuleItemConditions = (conditions) => {
    const sortedConditions = {};
    Object.keys(conditions).forEach((key) => {
      if (key === "amount" && !isNil(conditions[key])) {
        const parts = conditions[key].flatMap((amountCondition) => amountCondition.ID.split(","));
        parts.forEach((part) => {
          sortedConditions[`${key}_${part}`] = 0;
        });
      } else {
        sortedConditions[key] = isNil(conditions[key])
          ? conditions[key]
          : orderBy(conditions[key], [(item) => item?.name.toLowerCase()], ["asc"]);
      }
    });
    return sortedConditions;
  };

  const getOriginalRuleItems = (array) => (array.length < pageSize ? array : array.slice(0, -1));

  const createRuleItem = async (ruleItem) => {
    ruleItem.conditions = sortRuleItemConditions(ruleItem.conditions);
    let originalRuleItems;
    let pagination;
    // update cache with adding optimistic response
    updateRuleContextCache((context) => {
      originalRuleItems = get(context, "policyRuleItems.items", []);
      pagination = get(context, "policyRuleItems.pagination", "");
      const newRuleItem = getOptimisticRuleItemResponse(ruleItem);
      return {
        policyRuleItems: {
          items: [newRuleItem, ...getOriginalRuleItems(originalRuleItems)],
          pagination,
        },
      };
    });

    try {
      // send request to create rule item
      const result = await createRuleItemMutation({
        variables: {
          ruleID: mappingRuleID,
          input: {
            conditions: JSON.stringify(ruleItem.conditions),
            set: JSON.stringify(ruleItem.set),
          },
        },
      });
      const createdRuleItem = get(result, ["data", "createPolicyRuleItem"]);

      // update request again with data from cloud
      updateRuleContextCache(() => ({
        policyRuleItems: {
          items: [createdRuleItem, ...getOriginalRuleItems(originalRuleItems)],
          pagination,
        },
      }));
    } catch (errorDuringCreation) {
      // revert new item adding
      updateRuleContextCache(() => ({
        policyRuleItems: {
          ...originalRuleItems,
          pagination,
        },
      }));
      throw errorDuringCreation;
    }
  };

  const updateRuleItem = async (ruleItem) => {
    ruleItem.conditions = sortRuleItemConditions(ruleItem.conditions);
    let originalRuleItems;
    let pagination;
    const optimisticUpdatedRuleItem = getOptimisticRuleItemResponse(ruleItem);
    // update cache with adding optimistic response
    updateRuleContextCache((context) => {
      originalRuleItems = get(context, "policyRuleItems.items", []);
      pagination = get(context, "policyRuleItems.pagination", "");
      const updatedRuleItems = originalRuleItems.map((existingItem) => {
        if (existingItem.ID === ruleItem.ID) {
          return optimisticUpdatedRuleItem;
        }
        return existingItem;
      });
      return {
        policyRuleItems: {
          items: updatedRuleItems,
          pagination,
        },
      };
    });

    try {
      await updateRuleItemMutation({
        variables: {
          ruleID: mappingRuleID,
          itemID: ruleItem.ID,
          input: {
            conditions: optimisticUpdatedRuleItem.conditions,
            set: optimisticUpdatedRuleItem.set,
          },
        },
      });
    } catch (errorDuringUpdating) {
      // revert new item adding
      updateRuleContextCache(() => ({
        policyRuleItems: {
          items: originalRuleItems,
          pagination,
        },
      }));
      throw errorDuringUpdating;
    }
  };

  const updateSetMappingRuleItems = async (updatedSetMapping, selectedItemKeys) => {
    let originalRuleItems;
    let pagination;
    // update cache with adding optimistic response
    updateRuleContextCache((context) => {
      originalRuleItems = get(context, "policyRuleItems.items", []);
      pagination = get(context, "policyRuleItems.pagination", "");
      const updatedRuleItems = originalRuleItems.map((existingItem) => {
        if (selectedItemKeys.includes(existingItem.ID)) {
          return {
            ...existingItem,
            set: JSON.stringify(updatedSetMapping),
          };
        }
        return existingItem;
      });
      return {
        policyRuleItems: {
          items: updatedRuleItems,
          pagination,
        },
      };
    });

    try {
      await updateSetMappingPolicyRuleItems({
        variables: {
          ruleID: mappingRuleID,
          set: JSON.stringify(updatedSetMapping),
          itemIDs: selectedItemKeys,
        },
      });
    } catch (errorDuringUpdating) {
      // revert new item adding
      updateRuleContextCache(() => ({
        policyRuleItems: {
          items: originalRuleItems,
          pagination,
        },
      }));
      throw errorDuringUpdating;
    }
  };

  const deleteRuleItems = async (ruleItemsToDelete) => {
    if (isArray(ruleItemsToDelete) && ruleItemsToDelete.length) {
      const ruleItemIDsToDelete = ruleItemsToDelete.map(({ ID }) => ID);

      await deleteRuleItemsMutation({
        variables: {
          ruleID: mappingRuleID,
          itemIDs: ruleItemIDsToDelete,
        },
      });
      if (ruleItemsToDelete.length === ruleItems.length) {
        if (currentPageNumber === 1) {
          refetchMappingRuleItems();
        } else {
          setCurrentPageNumber(1);
          setCurrentOffset(null);
        }
      }
      updateRuleContextCache((context) => {
        const policyRuleItems = get(context, "policyRuleItems.items", []);
        const pagination = get(context, "policyRuleItems.pagination", "");
        const updatedRuleItems = policyRuleItems.filter(
          ({ ID }) => !ruleItemIDsToDelete.includes(ID),
        );
        return {
          policyRuleItems: {
            items: updatedRuleItems,
            pagination,
          },
        };
      });
    }
  };

  const updating = useMemo(
    () => ruleItemCreating || ruleItemUpdating || ruleItemsDeleting || setMappingRuleItemsUpdating,
    [ruleItemCreating, ruleItemUpdating, ruleItemsDeleting, setMappingRuleItemsUpdating],
  );

  const onShowSizeChange = (current, size) => {
    localStorage.setItem("mappingRuleItemsPagination", size.toString());
    setCurrentPageNumber(1);
    setPageSize(size);
    setCurrentOffset(null);
  };

  return {
    loading,
    updating: updating || networkStatus === 3 || networkStatus === 4, // fetchMore = 3, refetch = 4,
    ruleItemCreating,
    ruleItemUpdating,
    ruleItemsDeleting,
    error,
    ruleItems,
    createRuleItem,
    updateRuleItem,
    updateSetMappingRuleItems,
    deleteRuleItems,
    currentPageNumber,
    pageSize,
    onShowSizeChange,
    paginationParams: {
      pagination: {
        current: currentPageNumber,
        ...mappingData?.policyRuleItems?.pagination,
      },
      fetchMore: fetchMoreRuleItems,
      limit: Number(pageSize),
      onPageChanged: ({ currentPageNumber: pageNumber, currentOffset: offset }) => {
        setCurrentPageNumber(pageNumber);
        setCurrentOffset(offset);
      },
    },
    refetchMappingRuleItems,
    totalMappingRuleItems: get(mappingData, "policyRuleItems.pagination.totalItems"),
  };
};

export default useFieldMappingRuleItems;
