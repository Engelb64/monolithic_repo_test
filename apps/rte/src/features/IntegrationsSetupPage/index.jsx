import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { useLazyQuery } from "react-apollo";
import { Redirect } from "react-router-dom";
import styled from "styled-components";

import { Button, OverlineLabel, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ERPIntegrationContext from "../../common/contexts/ERPIntegrationContext";
import PageTitle from "../../components/PageTitle";
import { ErrorIcon } from "../../components/ProgressStatusIcons";
import Section from "../../components/Section";
import { GET_ERP_ACCOUNTS, GET_ERP_COST_CENTERS } from "../../services/graphql/queries";
import { allowCustomLists, ERP_SOURCE_TYPES, ERP_TYPE_CODE, isExternalAuth } from "../../utils/erp";
import {
  constructRoute,
  INTEGRATIONS,
  INTEGRATIONS_EXPORT_SOURCE,
  INTEGRATIONS_IMPORT_SOURCE,
} from "../../utils/routes";
import ERPConnectionInvalidCredentialsFlow from "../IntegrationsConnectorsPage/ERPConnectionInvalidCredentialsFlow";
import ERPSetup from "./ERPSetup";

const RequiredIconStyled = styled(ErrorIcon)`
  margin-right: 0.5rem;
`;

const proceedWithSuccessScenario = (source, type, history, erpType) => {
  if (source) {
    const route = type === "import" ? INTEGRATIONS_IMPORT_SOURCE : INTEGRATIONS_EXPORT_SOURCE;
    history.push(
      constructRoute(route, {
        erpType,
        source: ERP_SOURCE_TYPES[source],
      }),
    );
  }
};

const getErrorCode = (e) =>
  e?.graphQLErrors?.[0]?.errorType ? Number(e.graphQLErrors[0].errorType) : null;

const isCredentialsError = (error) => [401, 403].includes(error);

const IntegrationsSetupPage = ({ match, history, loading }) => {
  const { erpType } = match.params;
  const [error, setError] = useState(null);
  const [getErpAccounts, { data: erpAccounts, loading: isErpAccountsLoading }] = useLazyQuery(
    GET_ERP_ACCOUNTS,
    {
      fetchPolicy: "no-cache",
      onError: (e) => setError(e),
    },
  );
  const [getErpCostCenters, { data: erpCostCenters, loading: isErpCostCentersLoading }] =
    useLazyQuery(GET_ERP_COST_CENTERS, {
      fetchPolicy: "no-cache",
      onError: (e) => setError(e),
    });

  const { getConnector } = useContext(ERPIntegrationContext);
  const connector = getConnector(erpType);

  const areCredentialsValid = useMemo(() => {
    // Skip check for QBO
    return isExternalAuth(connector?.type) || connector?.areCredentialsValid !== false;
  }, [connector]);

  const [isAddCustomList, setIsAddCustomList] = useState(false);

  const [showERPConnectionInvalidCredentialsFlow, setShowERPConnectionInvalidCredentialsFlow] =
    useState(false);

  const [sourceAndType, setSourceAndType] = useState({ source: "", type: "" });

  useEffect(() => {
    const areCredentialsForAccountsValid = !!(
      [ERP_SOURCE_TYPES.expensetypes, ERP_SOURCE_TYPES.settings].includes(sourceAndType.source) &&
      erpAccounts
    );
    const areCredentialsForCostCentersValid = !!(
      sourceAndType.source === ERP_SOURCE_TYPES.costcenters && erpCostCenters
    );
    switch (true) {
      case !areCredentialsValid || isCredentialsError(getErrorCode(error)): {
        setShowERPConnectionInvalidCredentialsFlow(true);
        break;
      }
      case areCredentialsForAccountsValid || areCredentialsForCostCentersValid: {
        proceedWithSuccessScenario(sourceAndType.source, sourceAndType.type, history, erpType);
        break;
      }
      case !!error: {
        proceedWithSuccessScenario(sourceAndType.source, sourceAndType.type, history, erpType);
        break;
      }
      default:
        break;
    }
  }, [
    areCredentialsValid,
    erpAccounts,
    erpCostCenters,
    erpType,
    error,
    history,
    sourceAndType.source,
    sourceAndType.type,
  ]);
  const handleOnConfigureClick = useCallback(
    (source, type) => {
      setSourceAndType({ source, type });
      if (areCredentialsValid) {
        switch (source) {
          case ERP_SOURCE_TYPES.settings:
          case ERP_SOURCE_TYPES.expensetypes: {
            getErpAccounts();
            break;
          }
          case ERP_SOURCE_TYPES.costcenters: {
            getErpCostCenters();
            break;
          }
          default:
            break;
        }
      } else {
        setShowERPConnectionInvalidCredentialsFlow(true);
      }
    },
    [areCredentialsValid, connector, erpType, getErpAccounts, getErpCostCenters, history],
  );

  if (!loading && !connector?.connected) {
    return <Redirect exact to={INTEGRATIONS} />;
  }

  const getActions = () => {
    const actions = [
      <Button
        id={`${ERP_SOURCE_TYPES.settings}-configure-btn`}
        data-testid={`${ERP_SOURCE_TYPES.settings}-configure-btn`}
        disabled={isErpAccountsLoading || isErpCostCentersLoading}
        onClick={() => {
          handleOnConfigureClick(ERP_SOURCE_TYPES.settings, "export");
        }}
        type="quaternary"
        size="large"
      >
        Configure Export
      </Button>,
    ];
    if (allowCustomLists(connector.type)) {
      actions.push(
        <Button
          id="add-custom-list-btn"
          type="primary"
          icon="plus"
          size="large"
          onClick={() => setIsAddCustomList(true)}
        >
          Add custom list
        </Button>,
      );
    }
    return actions;
  };

  return (
    <>
      <Spin spinning={loading} bordered>
        <PageTitle
          goBack={() => history.replace(INTEGRATIONS)}
          actions={getActions()}
          flag={
            (connector.type === ERP_TYPE_CODE.intacct ||
              connector.type === ERP_TYPE_CODE.netsuite) &&
            "v2.0"
          }
          goBackTitle="Integrations"
          subTitle={`Configure how you want ${connector.name} to sync with Center for both importing and exporting data.`}
        >
          {`${connector.name} Setup`}
        </PageTitle>
        {!connector.configured && (
          <Section>
            <OverlineLabel
              label={
                <>
                  <RequiredIconStyled />
                  Export settings must be configured before you can sync to {connector.shortName}.
                </>
              }
              styleLabel={{
                color: Colors.danger_red,
                fontSize: "1rem",
                fontWeight: "400",
              }}
            />
          </Section>
        )}
        <ERPSetup
          {...{
            connector,
            onConfigureClick: handleOnConfigureClick,
            isAddCustomList,
            setIsAddCustomList,
            isCheckingCredentials: isErpAccountsLoading || isErpCostCentersLoading,
          }}
        />
      </Spin>
      {showERPConnectionInvalidCredentialsFlow && (
        <ERPConnectionInvalidCredentialsFlow
          connector={connector}
          showUpdateFlow
          resetFlow={() => {
            setShowERPConnectionInvalidCredentialsFlow(false);
            setError(null);
          }}
        />
      )}
    </>
  );
};

IntegrationsSetupPage.propTypes = {
  match: PropTypes.object,
  history: PropTypes.object,
  loading: PropTypes.bool,
};

export default IntegrationsSetupPage;
