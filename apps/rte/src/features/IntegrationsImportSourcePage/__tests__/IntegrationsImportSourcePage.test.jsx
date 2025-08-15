import { MockedProvider } from "@apollo/react-testing";
import { render, wait } from "@testing-library/react";
import { createMemoryHistory } from "history";
import { Route, Router, Switch } from "react-router-dom";

import IntegrationsImportSourcePage from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import ERPIntegrationContext from "../../../common/contexts/ERPIntegrationContext";
import { ERP_SOURCE_TYPES, ERP_TYPE_CODE, getConnector } from "../../../utils/erp";
import { INTEGRATIONS, INTEGRATIONS_SETUP } from "../../../utils/routes";

const connectorsMock = [
  {
    ID: "1",
    authorizationURL: "",
    connected: true,
    configured: true,
    name: "Quickbooks Online",
    shortName: "Quickbooks",
    type: ERP_TYPE_CODE.quickbooks,
    areCredentialsValid: true,
    __typename: "ERPConnector",
  },
  {
    ID: "2",
    authorizationURL: "",
    connected: true,
    configured: true,
    name: "Sage Intacct",
    shortName: "Intacct",
    type: ERP_TYPE_CODE.intacct,
    areCredentialsValid: true,
    __typename: "ERPConnector",
  },
  {
    ID: "3",
    authorizationURL: "",
    connected: true,
    configured: true,
    name: "Oracle NetSuite",
    shortName: "NetSuite",
    type: ERP_TYPE_CODE.netsuite,
    areCredentialsValid: true,
    __typename: "ERPConnector",
  },
];

const history = createMemoryHistory();

const TestComponent = ({ connectors = [], mocks, ...rest }) => (
  <Router history={history}>
    <MockedProvider mocks={mocks} addTypename>
      <ERPIntegrationContext.Provider
        value={{
          getConnector: (erp) => getConnector(connectors, erp),
        }}
      >
        <AuthUserContext.Provider value={{ toggles: [] }}>
          <IntegrationsImportSourcePage {...rest} />
        </AuthUserContext.Provider>
        <Switch>
          <Route exact path={INTEGRATIONS} render={() => INTEGRATIONS} />
          <Route exact path={INTEGRATIONS_SETUP} render={() => INTEGRATIONS_SETUP} />
        </Switch>
      </ERPIntegrationContext.Provider>
    </MockedProvider>
  </Router>
);

describe("IntegrationImportSourcePage component", () => {
  it("should redirect to Integrations homepage when not valid erp type is provided", async () => {
    const { getByText } = render(
      <TestComponent
        match={{
          params: {
            erpType: "foo",
            source: ERP_SOURCE_TYPES.expensetypes,
          },
        }}
        connectors={connectorsMock}
      />,
    );
    await wait();
    expect(getByText(INTEGRATIONS)).toBeInTheDocument();
  });

  it("should redirect to Integrations Setup page when not valid source type is provided", async () => {
    const { getByText } = render(
      <TestComponent
        match={{
          params: {
            erpType: ERP_TYPE_CODE.quickbooks,
            source: "foo",
          },
        }}
        connectors={connectorsMock}
      />,
    );
    await wait();
    expect(getByText(INTEGRATIONS_SETUP)).toBeInTheDocument();
  });
});

it('should describe cost center source as "classes" when importing from Quickbooks', async () => {
  const { getByText } = render(
    <TestComponent
      match={{
        params: {
          erpType: ERP_TYPE_CODE.quickbooks,
          source: ERP_SOURCE_TYPES.costcenters,
        },
      }}
      connectors={connectorsMock}
    />,
  );
  await wait();
  expect(getByText("Import classes from Quickbooks as cost centers.")).toBeInTheDocument();
});

it('should describe cost center source as "departments" when importing from Intacct', async () => {
  const { getByText } = render(
    <TestComponent
      match={{
        params: {
          erpType: ERP_TYPE_CODE.intacct,
          source: ERP_SOURCE_TYPES.costcenters,
        },
      }}
      connectors={connectorsMock}
    />,
  );
  await wait();
  expect(getByText("Import departments from Intacct as cost centers.")).toBeInTheDocument();
});

it('should describe cost center sources as "departments" when importing from NetSuite', async () => {
  const { getByText } = render(
    <TestComponent
      match={{
        params: {
          erpType: ERP_TYPE_CODE.netsuite,
          source: ERP_SOURCE_TYPES.costcenters,
        },
      }}
      connectors={connectorsMock}
    />,
  );
  await wait();
  expect(getByText("Import departments from NetSuite as cost centers.")).toBeInTheDocument();
});
