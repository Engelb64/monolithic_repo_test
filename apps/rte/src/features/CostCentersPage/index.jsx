import { useState } from "react";
import { get } from "lodash";
import PropTypes from "prop-types";
import { useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { Button } from "@core/ui";
import { Checkbox, Notifier } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import { useImportCSV } from "../../common/useImportCSV";
import usePersistentCache from "../../common/usePersistentCache";
import ImportCSVModal from "../../components/ImportCSV/ImportCSVDialog";
import PageTitle from "../../components/PageTitle";
import SearchBox from "../../components/SearchBox";
import Section from "../../components/Section";
import { GET_COST_CENTERS_LIST, IMPORT_COST_CENTERS } from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { IMPORT_TYPES } from "../../utils/constants";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import * as Routes from "../../utils/routes";
import CostCenterList from "./CostCenterList";

const CheckboxStyled = styled(Checkbox)`
  margin-bottom: 1.5rem !important;
`;

const CostCentersPage = ({ history }) => {
  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.costcenters.admin],
  });

  const [filterState, setDefaultFilter] = usePersistentCache("CostCenterPage", {
    searchWord: null,
    showDeactivated: false,
  });

  const { data, loading, error, refetch } = useQuery(GET_COST_CENTERS_LIST);

  const {
    setShowImportModal,
    setManualImportLoadingState,
    setImportError,
    deactivateExistingItems,
    manualImportLoadingState,
    importError,
    showImportModal,
    bucketInfo,
    setBucketInfo,
    setDeactivateItemsCheckbox,
  } = useImportCSV();

  const [validationError, setValidationError] = useState(null);

  const handleEditCostCenter = (id) => {
    const viewCostCenterRoute = Routes.constructRoute(Routes.COST_CENTERS_EDIT, {
      id,
    });
    history.push(viewCostCenterRoute);
  };

  const handleSearch = (value) => {
    setDefaultFilter({ ...filterState, searchWord: value });
  };

  const handleDeactivationToggle = (value) => {
    setDefaultFilter({ ...filterState, showDeactivated: value });
  };

  const [importCostCenters, { loading: isLoadingCostCenters }] = useMutation(IMPORT_COST_CENTERS, {
    onCompleted: async (res) => {
      setManualImportLoadingState(true);
      const jobID = get(res, "importCostCenters.ID");
      await API.checkJobStatusCostCenter({
        jobID,
        onSuccess: async (costCentersCount) => {
          setManualImportLoadingState(true);
          await refetch();
          setImportError(null);
          setManualImportLoadingState(false);
          setShowImportModal(false);
          setDeactivateItemsCheckbox(false);
          Notifier.notification({
            type: "success",
            message: `Import successful`,
            description: `${costCentersCount} cost centers have been processed.`,
          });
        },
        onError: (err) => {
          setImportError(err);
          setManualImportLoadingState(false);
          setShowImportModal(false);
        },
        setValidationError: async (err) => {
          await refetch();
          setValidationError(err);
          setManualImportLoadingState(false);
        },
      });
    },
  });

  const onImportCSV = async () => {
    try {
      await importCostCenters({
        variables: {
          fileName: bucketInfo.fileID,
          deactivateExistingItems,
        },
      });
    } catch (err) {
      API.logError(API.LogLevel.error, {
        message: "GraphQL error in importCostCenters mutation",
        details: {
          error: err,
        },
      });
    }
  };

  const costCenters = get(data, "costCenters", []);

  const handleKeyDown = (e) => {
    if (e.key === " " || e.key === "Enter") {
      handleDeactivationToggle(!filterState.showDeactivated);
    }
  };
  return (
    <>
      <div className="mb-8 flex justify-between">
        <PageTitle className="!mb-0">Cost Centers</PageTitle>
        <div className="flex gap-2">
          <ImportCSVModal
            fieldName={IMPORT_TYPES.costCenters}
            uploading={(defaultArgs) =>
              API.uploadCostCentersFile({
                ...defaultArgs,
                setValidationError,
                onError: (err) => {
                  setImportError(err);
                },
              })
            }
            importAction={onImportCSV}
            importError={importError}
            setImportError={setImportError}
            isLoading={isLoadingCostCenters || manualImportLoadingState}
            showImportModal={showImportModal}
            setShowImportModal={setShowImportModal}
            setBucketInfo={setBucketInfo}
            deactivateExistingItems={deactivateExistingItems}
            setDeactivateItemsCheckbox={setDeactivateItemsCheckbox}
            setManualImportLoadingState={setManualImportLoadingState}
            buttonSize="large"
            validationError={validationError}
            setValidationError={setValidationError}
            downloadAction={API.exportCostCenters}
            isDownloadEnabled
            disableImport={!hasAdminAccess}
          />
          <Button
            id="create-new-cost-center-btn"
            data-testid="create-new-cost-center-btn"
            text="Add cost center"
            iconName="Plus"
            iconPosition="left"
            size="large"
            disabled={!hasAdminAccess}
            onClick={() => history.push(Routes.COST_CENTERS_CREATE)}
            type="button"
          />
        </div>
      </div>
      <Section>
        <SearchBox
          value={filterState.searchWord}
          onSearch={handleSearch}
          delay={300}
          dependency={filterState.showDeactivated}
        />
      </Section>
      <span tabIndex={0} onKeyDown={handleKeyDown} role="button">
        <CheckboxStyled
          data-testid="toggle-showing-cost-centers"
          checked={filterState.showDeactivated}
          aria-label="Show deactivated cost centers"
          onChange={(e) => handleDeactivationToggle(e.target.checked)}
        >
          Show deactivated cost centers
        </CheckboxStyled>
      </span>
      <CostCenterList
        data={costCenters}
        searchWord={filterState.searchWord}
        showDeactivated={filterState.showDeactivated}
        loading={loading || !costCenters}
        error={error}
        onEdit={handleEditCostCenter}
      />
    </>
  );
};

CostCentersPage.propTypes = {
  history: PropTypes.object,
};

export default withAuthUser(CostCentersPage);
