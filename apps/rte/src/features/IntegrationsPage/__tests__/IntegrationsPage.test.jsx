import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor } from "@testing-library/react";
import { createMemoryHistory } from "history";
import { Router } from "react-router-dom";

import IntegrationsPage from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { GET_ERP_CONNECTORS } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { ERP_TYPE_CODE } from "../../../utils/erp";
import { constructRoute, INTEGRATIONS_CONNECTORS, INTEGRATIONS_SETUP } from "../../../utils/routes";
import { DISCONNECT_ERP } from "../../IntegrationsSetupPage/ERPDisconnect";

const connectorsMock = [
  {
    ID: "1",
    authorizationURL: "",
    connected: true,
    configured: true,
    name: "Quickbooks Online",
    shortName: "Quickbooks",
    type: ERP_TYPE_CODE.quickbooks,
    imageURL: "blah.jpg",
    __typename: "ERPConnector",
    areCredentialsValid: true,
  },
];

const getERPContextSuccessMock = [
  {
    request: {
      query: GET_ERP_CONNECTORS,
    },
    result: {
      data: { erpConnectors: connectorsMock },
    },
    newData: () => ({ data: { erpConnectors: connectorsMock } }),
  },
  {
    request: {
      query: DISCONNECT_ERP,
      variables: {
        id: connectorsMock[0].ID,
      },
    },
    result: {
      data: {
        disconnectErp: {
          ID: connectorsMock[0].ID,
          connected: false,
          __typename: "ERPConnector",
        },
      },
    },
  },
];

const getERPConnectorsErrorMock = [
  {
    request: {
      query: GET_ERP_CONNECTORS,
    },
    error: new Error("aw shucks"),
  },
];

const TestComponent = ({ mocks, history, ...rest }) => (
  <Router history={history}>
    <MockedProvider
      cache={mockCache}
      mocks={mocks}
      resolvers={localResolvers.resolvers}
      addTypename
    >
      <AuthUserContext.Provider value={{ toggles: [] }}>
        <IntegrationsPage {...rest} />
      </AuthUserContext.Provider>
    </MockedProvider>
  </Router>
);

describe("IntegrationsPage component", () => {
  beforeEach(async () => {
    await mockCache.reset();
  });

  it("should redirect to the homepage", async () => {
    const history = createMemoryHistory();
    const spy = jest.spyOn(history, "replace");
    const { getByText } = render(
      <TestComponent history={history} mocks={getERPContextSuccessMock} />,
    );
    await waitFor(() => {
      expect(spy).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(getByText("Integrations")).toBeInTheDocument();
    });
  });

  it("should render loading", () => {
    const history = createMemoryHistory();
    const { getAllByTestId } = render(
      <TestComponent history={history} mocks={getERPContextSuccessMock} />,
    );
    const [spin] = getAllByTestId("loading-spin");
    expect(spin).toHaveClass("ant-spin-nested-loading");
  });

  it("should render error", async () => {
    const history = createMemoryHistory();
    const { findByAltText } = render(
      <TestComponent history={history} mocks={getERPConnectorsErrorMock} />,
    );
    expect(await findByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should route to homepage", async () => {
    const history = createMemoryHistory({
      initialEntries: [INTEGRATIONS_CONNECTORS],
    });
    const { findByText } = render(
      <TestComponent history={history} mocks={getERPContextSuccessMock} />,
    );
    await wait();
    expect(await findByText("Integrations")).toBeInTheDocument();
  });

  it("should route to setup page", async () => {
    connectorsMock[0].configured = false;
    const history = createMemoryHistory({
      initialEntries: [
        constructRoute(INTEGRATIONS_SETUP, {
          erpType: ERP_TYPE_CODE.quickbooks,
        }),
      ],
    });
    const { findByText } = render(
      <TestComponent history={history} mocks={getERPContextSuccessMock} />,
    );
    expect(await findByText("Quickbooks Online Setup")).toBeInTheDocument();
  });

  it("should redirect to Integrations homepage when ERP is disconnected", async () => {
    connectorsMock[0].configured = true;
    const history = createMemoryHistory({
      initialEntries: [
        constructRoute(INTEGRATIONS_SETUP, {
          erpType: ERP_TYPE_CODE.quickbooks,
        }),
      ],
    });
    const { getByText, getByTestId } = render(
      <TestComponent history={history} mocks={getERPContextSuccessMock} />,
    );
    await wait();

    const disconnectBtn = getByTestId("disconnect-btn");
    fireEvent.click(disconnectBtn);

    const disconnectModalBtn = getByTestId("disconnect-modal-btn");
    fireEvent.click(disconnectModalBtn);
    expect(getByText("Integrations")).toBeInTheDocument();
  });
});
