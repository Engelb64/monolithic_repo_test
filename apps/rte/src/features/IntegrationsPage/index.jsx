import { useQuery } from "react-apollo";
import { Redirect, Route, Switch } from "react-router-dom";

import ERPIntegrationContext from "../../common/contexts/ERPIntegrationContext";
import ComponentError from "../../components/ComponentError";
import { GET_ERP_CONNECTORS } from "../../services/graphql/queries";
import { getConnector } from "../../utils/erp";
import {
  INTEGRATIONS_CONNECTORS,
  INTEGRATIONS_EXPORT_SOURCE,
  INTEGRATIONS_IMPORT_SOURCE,
  INTEGRATIONS_SETUP,
} from "../../utils/routes";
import IntegrationsConnectorsPage from "../IntegrationsConnectorsPage";
import IntegrationsExportPage from "../IntegrationsExportPage";
import IntegrationsImportSourcePage from "../IntegrationsImportSourcePage";
import IntegrationsSetupPage from "../IntegrationsSetupPage";

const IntegrationsPage = (props) => {
  const { data, error, loading, refetch } = useQuery(GET_ERP_CONNECTORS, {
    fetchPolicy: "network-only",
  });

  if (error) return <ComponentError size="large" />;

  const { erpConnectors } = data || {};
  const ctx = {
    getConnector: (erpType) => (loading ? {} : getConnector(erpConnectors, erpType)),
    refetchConnectors: refetch,
  };
  return (
    <ERPIntegrationContext.Provider value={ctx}>
      <Switch>
        <Route
          exact
          path={INTEGRATIONS_CONNECTORS}
          component={(compProps) => (
            <IntegrationsConnectorsPage
              {...props}
              {...compProps}
              loading={loading}
              erpConnectors={erpConnectors}
            />
          )}
        />
        <Route
          exact
          path={INTEGRATIONS_SETUP}
          component={(compProps) => (
            <IntegrationsSetupPage {...props} {...compProps} loading={loading} />
          )}
        />
        <Route
          exact
          path={INTEGRATIONS_IMPORT_SOURCE}
          component={(compProps) => (
            <IntegrationsImportSourcePage {...props} {...compProps} loading={loading} />
          )}
        />
        <Route
          exact
          path={INTEGRATIONS_EXPORT_SOURCE}
          component={(compProps) => (
            <IntegrationsExportPage {...props} {...compProps} loading={loading} />
          )}
        />
        <Redirect exact to={INTEGRATIONS_CONNECTORS} />
      </Switch>
    </ERPIntegrationContext.Provider>
  );
};

export default IntegrationsPage;
