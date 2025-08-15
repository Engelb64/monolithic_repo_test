import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import gql from "graphql-tag";
import { isEqual, isNil } from "lodash";
import PropTypes from "prop-types";
import { useMutation, useQuery } from "react-apollo";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import useDraggableList from "../../../common/useDraggableList";
import { GET_EXPENSE_FIELDS } from "../../../services/graphql/queries";

const ConfigurationContext = createContext();

const MAX_SELECTED_FIELDS = 4;

const ignoredFields = new Set([
  "costCenterName",
  "costCenterID",
  "expenseTypeName",
  "expenseTypeID",
  "amount",
  "fields.mileage.distance",
  "fields.mileage.distanceUnits",
  "merchant.name",
  "receipt",
  "dateTime",
  "trip",
]);

export const GET_EXPENSEHUB_CONFIGURED_FIELDS = gql`
  {
    me {
      ID
      expenseHubConfiguredFields
    }
  }
`;

export const UPDATE_EXPENSEHUB_CONFIGURED_FIELDS = gql`
  mutation updateExpenseHubConfiguredFields($userID: ID!, $expenseHubConfiguredFields: [String!]!) {
    updateUser(id: $userID, input: { expenseHubConfiguredFields: $expenseHubConfiguredFields }) {
      ID
      expenseHubConfiguredFields
    }
  }
`;

const ExpenseHubConfigurationProvider = ({ children }) => {
  const [isPanelVisible, setIsPanelVisible] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const { ID: userID } = useContext(AuthUserContext);

  const {
    list: localSelectedFields,
    setList: setLocalSelectedFields,
    handleReorder,
  } = useDraggableList([]);

  const {
    loading: configuredFieldsLoading,
    data: configuredFieldsData,
    refetch: refetchConfiguredFields,
  } = useQuery(GET_EXPENSEHUB_CONFIGURED_FIELDS);

  const { loading: fieldsLoading, data: expenseFieldsData } = useQuery(GET_EXPENSE_FIELDS);

  useEffect(() => {
    if (isPanelVisible) {
      refetchConfiguredFields();
    }
  }, [isPanelVisible, refetchConfiguredFields]);

  const maxSelectedFieldsReached = localSelectedFields.length >= MAX_SELECTED_FIELDS;

  const workableFields = useMemo(
    () =>
      expenseFieldsData?.expenseFields.filter(
        (field) =>
          !field.isDeleted &&
          !ignoredFields.has(field.property) &&
          field.canBeUsedOn.includes("expenseDetails"),
      ) ?? [],
    [expenseFieldsData],
  );

  const selectedFields = useMemo(() => {
    if (fieldsLoading) {
      return [];
    }

    const workableFieldsMap = new Map(workableFields.map((field) => [field.ID, field]));

    return (configuredFieldsData?.me?.expenseHubConfiguredFields ?? [])
      .map((ID) => workableFieldsMap.get(ID))
      .filter((field) => !isNil(field));
  }, [configuredFieldsData, fieldsLoading, workableFields]);

  useEffect(() => {
    setLocalSelectedFields(selectedFields);
  }, [selectedFields, setLocalSelectedFields, isPanelVisible]);

  const localSelectedFieldIDs = useMemo(
    () => localSelectedFields.map((field) => field.ID),
    [localSelectedFields],
  );

  const unsavedChangesExist = useMemo(
    () => !isEqual(localSelectedFieldIDs, configuredFieldsData?.me?.expenseHubConfiguredFields),
    [configuredFieldsData, localSelectedFieldIDs],
  );

  const unselectedFields = useMemo(() => {
    const selectedFieldIDs = new Set(localSelectedFieldIDs);

    return workableFields
      .filter((field) => !selectedFieldIDs.has(field.ID))
      .filter(
        (field) => !searchValue || field.name.toLowerCase().includes(searchValue.toLowerCase()),
      );
  }, [localSelectedFieldIDs, workableFields, searchValue]);

  const showPanel = useCallback(() => {
    setSearchValue("");
    setIsPanelVisible(true);
  }, []);

  const hidePanel = useCallback(() => {
    setSearchValue("");
    setIsPanelVisible(false);
  }, []);

  const selectField = useCallback(
    (field) => {
      if (maxSelectedFieldsReached) {
        return;
      }

      setLocalSelectedFields((fields) => [...fields, field]);
    },
    [maxSelectedFieldsReached, setLocalSelectedFields],
  );

  const deselectField = useCallback(
    (field) => setLocalSelectedFields((fields) => fields.filter((f) => f.ID !== field.ID)),
    [setLocalSelectedFields],
  );

  const handleSelectedFieldReorder = useCallback(
    ({ source, destination }) => handleReorder(source, destination),
    [handleReorder],
  );

  const [updateConfiguredFields, { loading: updatingConfiguredFields }] = useMutation(
    UPDATE_EXPENSEHUB_CONFIGURED_FIELDS,
  );

  const saveSelectedFields = useCallback(async () => {
    if (!unsavedChangesExist) {
      return;
    }

    await updateConfiguredFields({
      variables: {
        userID,
        expenseHubConfiguredFields: localSelectedFieldIDs,
      },
    });
  }, [unsavedChangesExist, localSelectedFieldIDs, updateConfiguredFields, userID]);

  const value = useMemo(
    () => ({
      isPanelVisible,
      showPanel,
      hidePanel,
      loading: configuredFieldsLoading || fieldsLoading || updatingConfiguredFields,
      localSelectedFields,
      selectedFields,
      unselectedFields,
      selectField,
      deselectField,
      maxSelectedFieldsReached,
      handleSelectedFieldReorder,
      searchValue,
      setSearchValue,
      saveSelectedFields,
      unsavedChangesExist,
    }),
    [
      isPanelVisible,
      showPanel,
      hidePanel,
      configuredFieldsLoading,
      fieldsLoading,
      updatingConfiguredFields,
      localSelectedFields,
      selectedFields,
      unselectedFields,
      selectField,
      deselectField,
      maxSelectedFieldsReached,
      handleSelectedFieldReorder,
      searchValue,
      saveSelectedFields,
      unsavedChangesExist,
    ],
  );

  return (
    <ConfigurationContext.Provider
      {...{
        value,
      }}
    >
      {children}
    </ConfigurationContext.Provider>
  );
};

ExpenseHubConfigurationProvider.propTypes = {
  children: PropTypes.oneOfType([PropTypes.arrayOf(PropTypes.node), PropTypes.node]).isRequired,
};

const withExpenseHubConfiguration = (Component) => (props) => (
  <ExpenseHubConfigurationProvider>
    <Component {...props} />
  </ExpenseHubConfigurationProvider>
);

const useExpenseHubConfiguration = () => useContext(ConfigurationContext);

export {
  ExpenseHubConfigurationProvider,
  withExpenseHubConfiguration,
  useExpenseHubConfiguration,
  MAX_SELECTED_FIELDS,
};
