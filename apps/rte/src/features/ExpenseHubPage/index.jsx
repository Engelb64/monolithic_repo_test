import { useContext, useMemo, useState } from "react";
import { get, keyBy, reduce } from "lodash";
import PropTypes from "prop-types";
import { useLazyQuery, useQuery } from "react-apollo";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { Button } from "@core/ui";
import { Dropdown, Menu } from "@core/ui-legacy";

import ERPConnectorsContext from "../../common/contexts/ERPConnectorsContext";
import withAuthUser from "../../common/core-refactor/withUserAuth";
import useAsyncJobs from "../../common/useAsyncJobs";
import useConnectedERPConnector from "../../common/useConnectedERPConnector";
import { userHasFeatures } from "../../common/userHasFeatures";
import { withExpenseHubConfiguration } from "../../components/ExpenseHubConfiguration/ConfigurationContext";
import ConfigurationPanel from "../../components/ExpenseHubConfiguration/ConfigurationPanel";
import EmailReminderModal from "../../components/Expenses/EmailReminderModal";
import ExpenseTabs from "../../components/ExpenseTabs";
import InsufficientPermissionLevelTooltip from "../../components/InsufficientPermissionLevelTooltip";
import PageTitle from "../../components/PageTitle";
import {
  GET_ERP_SOURCE_TYPES,
  GET_JOBS,
  GET_ORG_DWOLLA_CUSTOMER_INFO,
} from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { browserDetection } from "../../utils";
import {
  hasBulkExpenseStatusChangeJob,
  hasErpExpenseExportJob,
  hasExpenseExportJob,
} from "../../utils/asyncJobs";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import { isExternalAuth, REQUIRED_IMPORTS } from "../../utils/erp";
import featureFlags from "../../utils/featureFlags";
import {
  constructRoute,
  EXPENSE_HUB,
  EXPENSEHUB_EXPENSE_DETAILS,
  REPORTS,
} from "../../utils/routes";
import ERPConnectionInvalidCredentialsFlow from "../IntegrationsConnectorsPage/ERPConnectionInvalidCredentialsFlow";
import ExpenseExportModal from "./ExpenseExportModal";
import IntegrationSyncModal from "./IntegrationSyncModal/index";

const Wrapper = styled.div`
  ${(props) =>
    !props.$isSafari &&
    `
    height: 100vh;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  `}
`;

const isSafari = browserDetection() === "Safari";

const ExpenseHubPage = ({ authUser, history }) => {
  const { toggles, organization } = authUser;
  const [getJobs, serverJobsQuery] = useLazyQuery(GET_JOBS, {
    fetchPolicy: "cache-and-network",
  });
  const serverJobs = get(serverJobsQuery, "data.jobs.items", []);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showSyncModalFor, setShowSyncModalFor] = useState(null);
  const [emailReminder, setEmailReminder] = useState(null);
  const [searchBarFilter, setSearchBarFilter] = useState(null);
  const [{ jobs }, upsertAsyncJob] = useAsyncJobs();
  const { connectedErpConnector = {} } = useConnectedERPConnector();
  const { refetchERPConnectors } = useContext(ERPConnectorsContext);
  const [showERPConnectionInvalidCredentialsFlow, setShowERPConnectionInvalidCredentialsFlow] =
    useState(false);
  const { data: erpSourceTypesData, loading: erpSourceTypesLoading } = useQuery(
    GET_ERP_SOURCE_TYPES,
    {
      skip: !connectedErpConnector?.connected,
    },
  );
  const orgID = organization?.ID;
  const isReimbursementsEnabled = userHasFeatures(toggles, [featureFlags.REIMBURSEMENTS]);

  const canSyncWithErp = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.expensehubreports.action.erpsync],
  });

  const canExportReports = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.expensehubreports.action.export],
  });

  // TODO - consider placing orgDwollaCustomerData into something like authUser
  const { data: orgDwollaCustomerData } = useQuery(GET_ORG_DWOLLA_CUSTOMER_INFO, {
    skip: !orgID || !isReimbursementsEnabled,
    variables: {
      orgID,
    },
    onError: (err) => {
      API.logError(API.LogLevel.error, {
        message: "orgDwollaCustomerInfo GraphQL error",
        details: {
          error: err,
        },
      });
    },
    fetchPolicy: "no-cache",
  });

  const isFM = useIsUserEntitledTo({
    roles: [RoleCode.FM],
  });

  const shouldDisableBulkStatusActions = hasBulkExpenseStatusChangeJob(jobs);
  const shouldDisableExpenseExport = !canExportReports || hasExpenseExportJob(jobs);
  const shouldDisableErpExpenseExport =
    !canSyncWithErp ||
    hasErpExpenseExportJob(jobs) ||
    serverJobsQuery.loading ||
    serverJobs.length > 0 ||
    erpSourceTypesLoading;

  const areCredentialsValid = useMemo(() => {
    // Skip check for QBO
    return (
      isExternalAuth(connectedErpConnector?.type) ||
      connectedErpConnector?.areCredentialsValid !== false
    );
  }, [connectedErpConnector]);

  const isErpConfigured = () => {
    if (!connectedErpConnector?.configured) return false;

    const erpSourceTypes = get(erpSourceTypesData, "erpSourceTypes");

    if (!erpSourceTypes) return false;

    return reduce(
      REQUIRED_IMPORTS,
      (result, value, key) => {
        if (!result) return false;
        if (!value) return result;

        const erpSourceTypesMap = keyBy(erpSourceTypes, "sourceType");
        const sourceType = erpSourceTypesMap[key];

        return sourceType ? !!sourceType.synced : false;
      },
      true,
    );
  };

  const hasConnectedErp = connectedErpConnector?.connected;
  const hasConfiguredErp = isErpConfigured();

  const toggleExportModal = () => setShowExportModal(!showExportModal);

  const handleSubmitBulkAction = (jobType) => {
    upsertAsyncJob({ jobType });
  };

  const handleExpenseClick = (id) => {
    const expenseDetailsRoute = constructRoute(EXPENSEHUB_EXPENSE_DETAILS, {
      id,
    });
    history.push(expenseDetailsRoute, {
      route: EXPENSE_HUB,
      text: "Expense Hub",
    });
  };

  const handleSendEmailReminderModal = (reminderType, searchBarValue) => {
    if (!reminderType) {
      console.error("Missing reminderType on handleSendEmailReminderModal()");
      return;
    }
    setEmailReminder(reminderType);
    setSearchBarFilter(searchBarValue);
  };

  const handleCloseSendEmailReminder = () => {
    setEmailReminder(null);
    setSearchBarFilter(null);
  };

  const renderModals = () => (
    <>
      {showExportModal && (
        <ExpenseExportModal
          onClose={toggleExportModal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-modal-title"
          aria-label="Export expense report options"
        />
      )}
      {!!emailReminder && (
        <EmailReminderModal
          onClose={handleCloseSendEmailReminder}
          reminderType={emailReminder}
          searchBarFilter={searchBarFilter}
          role="dialog"
          aria-modal="true"
          aria-labelledby="email-reminder-title"
          aria-label="Send email reminder options"
        />
      )}
      {showSyncModalFor && (
        <IntegrationSyncModal
          onClose={() => setShowSyncModalFor(null)}
          erpConnector={connectedErpConnector}
          erpType={connectedErpConnector.type}
          isConfigured={hasConfiguredErp}
          role="dialog"
          aria-modal="true"
          aria-labelledby="integration-sync-title"
          aria-label={`Sync with ${connectedErpConnector.shortName}`}
        />
      )}
    </>
  );

  const renderActions = () => {
    const actions = [];
    actions.push(
      <InsufficientPermissionLevelTooltip omit={canExportReports}>
        <Button
          id="expense-reports-btn"
          key="expense-reports-btn"
          data-testid="expense-reports-btn"
          size="large"
          disabled={!canExportReports}
          onClick={() => history.push(REPORTS)}
          type="button"
          variant="secondary"
          text="Reports"
          role="button"
          aria-label="View expense reports"
        />
      </InsufficientPermissionLevelTooltip>,
    );

    if (hasConnectedErp) {
      actions.push(
        <Dropdown
          trigger={["click"]}
          getPopupContainer={() => document.querySelector("#page-wrapper")} // fix floating dropdown
          disabled={!canSyncWithErp && !canExportReports}
          overlay={
            <Menu>
              <Menu.Item
                disabled={shouldDisableExpenseExport}
                onClick={toggleExportModal}
                role="menuitem"
                aria-label="Export expense report"
              >
                Export report
              </Menu.Item>
              {hasConnectedErp && (
                <Menu.Item
                  id={`sync-${connectedErpConnector.shortName}`}
                  disabled={shouldDisableErpExpenseExport}
                  onClick={() => {
                    if (areCredentialsValid) {
                      setShowSyncModalFor(connectedErpConnector.shortName);
                    } else {
                      setShowERPConnectionInvalidCredentialsFlow(true);
                    }
                  }}
                  role="menuitem"
                  aria-label={`Sync with ${connectedErpConnector.shortName}`}
                >
                  Sync with {connectedErpConnector.shortName}
                </Menu.Item>
              )}
            </Menu>
          }
        >
          <Button
            id="export-expenses-btn"
            key="export-expenses-btn"
            size="large"
            onClick={() => {
              refetchERPConnectors();
              getJobs({
                variables: {
                  status: "active,pending,pendingChanges",
                  jobType: "genericbulkoperation",
                  operationType: "erpExpenseExport",
                },
              });
            }}
            text="Export"
            variant="secondary"
            type="button"
            iconNameRight="ChevronDown"
            iconPosition="right"
            aria-haspopup="true"
            aria-expanded="false"
          />
        </Dropdown>,
      );
    } else {
      actions.push(
        <Button
          id="export-expenses-btn"
          key="export-expenses-btn"
          variant="secondary"
          size="large"
          onClick={toggleExportModal}
          disabled={shouldDisableExpenseExport}
          text="Export"
          type="button"
          iconName="Download"
          iconPosition="left"
        />,
      );
    }

    return actions;
  };

  return (
    <Wrapper id="page-wrapper" $isSafari={isSafari} role="main" aria-label="Expense Hub page">
      <PageTitle
        className="[&_ul]:items-center"
        actions={renderActions()}
        role="banner"
        aria-label="Expense Hub page title"
        tabIndex={0}
      >
        Expense Hub
      </PageTitle>
      <ExpenseTabs
        tabIndex={0}
        showKpiTile
        onExpenseClick={handleExpenseClick}
        onSendEmailReminder={isFM ? handleSendEmailReminderModal : null}
        onSubmitBulkAction={isFM ? handleSubmitBulkAction : null}
        isBulkActionsDisabled={shouldDisableBulkStatusActions}
        cachingKey="ExpenseHubPage"
        renderView="hub"
        hideSyncCol={!isFM}
        orgDwollaCustomerData={orgDwollaCustomerData}
      />
      {renderModals()}
      <ConfigurationPanel />
      {!areCredentialsValid && (
        <ERPConnectionInvalidCredentialsFlow
          connector={connectedErpConnector}
          showUpdateFlow={showERPConnectionInvalidCredentialsFlow}
          resetFlow={() => setShowERPConnectionInvalidCredentialsFlow(false)}
        />
      )}
    </Wrapper>
  );
};

ExpenseHubPage.propTypes = {
  authUser: PropTypes.object,
  history: PropTypes.object,
};

export default withExpenseHubConfiguration(withAuthUser(ExpenseHubPage));
