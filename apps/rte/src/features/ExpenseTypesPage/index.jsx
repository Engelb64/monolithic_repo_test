import { useMemo, useState } from "react";
import { get } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { Button } from "@core/ui";
import { Checkbox, Notifier } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import useExpenseTypes from "../../common/useExpenseTypes";
import { useImportCSV } from "../../common/useImportCSV";
import usePersistentCache from "../../common/usePersistentCache";
import DeactivateExpenseTypeModal from "../../components/DeactivationExpenseTypeModal";
import ImportCSVModal from "../../components/ImportCSV/ImportCSVDialog";
import PageTitle from "../../components/PageTitle";
import SearchBox from "../../components/SearchBox";
import Section from "../../components/Section";
import {
  GET_FIELD_LIST_VALUES_COUNT,
  IMPORT_LIST_ITEMS_CSV as IMPORT_EXPENSE_TYPES_CSV,
} from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { IMPORT_TYPES } from "../../utils/constants";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import * as Routes from "../../utils/routes";
import ExpenseTypeList from "./ExpenseTypeList";

const CheckboxStyled = styled(Checkbox)`
  margin-bottom: 1.5rem !important;
`;

const ExpenseTypesPage = ({ history, authUser }) => {
  const [deactivateExpenseType, setDeactivateExpenseType] = useState(null);
  const [toggleVal, toggleExpenseTypes] = useState(false);
  const [downloadErrorData, setDownloadErrorData] = useState({ error: null });
  const [totalItems, setTotalItems] = useState(0);
  const [filterState, setDefaultFilter] = usePersistentCache("ExpenseTypePage", {
    searchWord: null,
    showDeactivated: false,
  });

  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.expensetypes.admin],
  });

  const setImportDownloadErrorData = (errorData) => {
    setDownloadErrorData({ error: errorData });
  };

  const {
    expenseTypes,
    loading,
    error,
    expenseType,
    expenseTypeFieldID,
    connectedErpConnector,
    refetch,
    pageContextLoading,
  } = useExpenseTypes(toggleVal);

  const countRequestParams = useMemo(
    () => ({
      requestName: "expenseFieldValuesCount",
      query: GET_FIELD_LIST_VALUES_COUNT,
      variables: {
        fieldID: expenseTypeFieldID,
      },
    }),
    [expenseTypeFieldID],
  );

  const onSuccess = async (totalCount) => {
    Notifier.notification({
      type: "success",
      message: "Import successful",
      description: `${totalCount} new expense types have been imported and saved.`,
    });
  };

  const {
    setImportError,
    setDeactivateItemsCheckbox,
    setBucketInfo,
    setManualImportLoadingState,
    setShowImportModal,
    manualImportLoadingState,
    getItemsCount,
    bucketInfo,
    deactivateExistingItems,
    importError,
    showImportModal,
  } = useImportCSV();

  const [importExpenseTypesCSV, { loading: isLoadingImportET }] = useMutation(
    IMPORT_EXPENSE_TYPES_CSV,
    {
      onCompleted: async (res) => {
        setManualImportLoadingState(true);
        const jobID = get(res, "importListItems.ID");
        await API.checkImportListItemsJobStatus({
          jobID,
          isExpenseTypesImport: true,
          onSuccess: async () => {
            await refetch();
            const { totalCount } = await getItemsCount(countRequestParams);
            await onSuccess(totalCount - totalItems);
            setImportError(null);
            setManualImportLoadingState(false);
            setDeactivateItemsCheckbox(false);
            setShowImportModal(false);
          },
          onError: (err) => {
            setImportError(err);
            setManualImportLoadingState(false);
            if (downloadErrorData.error?.downloadURI) {
              setShowImportModal(false);
            }
          },
          setValidationError: async (err) => {
            await refetch();
            setImportDownloadErrorData(err);
            setManualImportLoadingState(false);
          },
        });
      },
    },
  );

  const onImportCSV = async () => {
    try {
      const { totalCount } = await getItemsCount(countRequestParams);
      setTotalItems(totalCount);
      await importExpenseTypesCSV({
        variables: {
          fileName: bucketInfo.uriUpload.fileID,
          fieldID: expenseTypeFieldID,
          deactivateExistingItems,
          deactivateVisibilityRules: deactivateExistingItems,
          expenseTypesImport: true,
          importListItemsWithVisibilityRules: false,
        },
      });
    } catch (err) {
      API.logError(API.LogLevel.error, {
        message: "GraphQL error in importExpenseTypes mutation",
        details: {
          error: err,
        },
      });
    }
  };

  const handleDeactivationToggle = (value) => {
    setDefaultFilter({ ...filterState, showDeactivated: value });
  };

  const handleEditExpenseType = (id) => {
    const editExpenseTypeRoute = Routes.constructRoute(Routes.EXPENSE_TYPES_EDIT, {
      id,
    });
    history.push(editExpenseTypeRoute);
  };

  const handleSearch = (value) => {
    setDefaultFilter({ ...filterState, searchWord: value });
  };

  return (
    <>
      <div className="mb-8 flex justify-between">
        <PageTitle className="!mb-0">Expense Types</PageTitle>
        <div className="flex gap-2">
          <ImportCSVModal
            fieldName={IMPORT_TYPES.expenseTypes}
            uploading={(defaultArgs) =>
              API.uploadFieldListItemsFile({
                ...defaultArgs,
                fieldID: expenseTypeFieldID,
                expenseTypesImport: true,
                setValidationError: async (err) => {
                  setImportDownloadErrorData(err);
                  setManualImportLoadingState(false);
                },
                onError: (err) => {
                  setImportError(err);
                  setManualImportLoadingState(false);
                },
                setImportDownloadErrorData,
              })
            }
            isLoading={isLoadingImportET || manualImportLoadingState}
            importError={importError}
            setImportError={setImportError}
            importAction={onImportCSV}
            showImportModal={showImportModal}
            setShowImportModal={setShowImportModal}
            setBucketInfo={setBucketInfo}
            deactivateExistingItems={deactivateExistingItems}
            setDeactivateItemsCheckbox={setDeactivateItemsCheckbox}
            setManualImportLoadingState={setManualImportLoadingState}
            buttonSize="large"
            downloadErrorData={downloadErrorData}
            setImportDownloadErrorData={setImportDownloadErrorData}
            buttonLoading={pageContextLoading}
            downloadAction={() => API.exportListItems(expenseTypeFieldID, true)}
            isDownloadEnabled
            disableImport={!hasAdminAccess}
          />
          <Button
            id="create-new-expense-type-btn"
            data-testid="create-new-expense-type-btn"
            aria-label="Add new expense"
            text="Add"
            iconName="Plus"
            iconPosition="left"
            size="large"
            onClick={() => history.push(Routes.EXPENSE_TYPES_CREATE)}
            disabled={!hasAdminAccess}
            type="button"
          />
        </div>
      </div>
      <Section>
        <SearchBox
          value={filterState.searchWord}
          onSearch={handleSearch}
          dependency={filterState.showDeactivated}
        />
      </Section>
      <CheckboxStyled
        data-testid="toggle-showing-expense-type"
        defaultChecked={filterState.showDeactivated}
        onChange={(e) => handleDeactivationToggle(e.target.checked)}
        aria-label="Toggle showing deactivate types"
      >
        Show deactivated expense types
      </CheckboxStyled>

      <ExpenseTypeList
        authUser={authUser}
        data={expenseTypes}
        searchWord={filterState.searchWord}
        showDeactivated={filterState.showDeactivated}
        loading={loading}
        error={error}
        onEdit={handleEditExpenseType}
        onDeactivate={setDeactivateExpenseType}
        expenseType={expenseType}
        toggleExpenseTypes={() => toggleExpenseTypes(!toggleVal)}
        erpConnector={connectedErpConnector}
        disabled={!hasAdminAccess}
      />
      {deactivateExpenseType && (
        <DeactivateExpenseTypeModal
          id={deactivateExpenseType.ID}
          name={deactivateExpenseType.name}
          onClose={() => setDeactivateExpenseType(null)}
          onDeactivate={() => setDeactivateExpenseType(null)}
          expenseTypeFieldID={expenseTypeFieldID}
        />
      )}
    </>
  );
};

ExpenseTypesPage.propTypes = {
  authUser: PropTypes.object,
  history: PropTypes.object,
};

export default withAuthUser(ExpenseTypesPage);
