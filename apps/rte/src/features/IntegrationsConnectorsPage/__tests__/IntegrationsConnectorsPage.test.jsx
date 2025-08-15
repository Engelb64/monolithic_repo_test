import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render } from "@testing-library/react";
import { createMemoryHistory } from "history";

import IntegrationsConnectorsPage from "..";
import ERPIntegrationContext from "../../../common/contexts/ERPIntegrationContext";
import { ERP_TYPE_CODE, getConnector } from "../../../utils/erp";
import { constructRoute, INTEGRATIONS_SETUP } from "../../../utils/routes";

const connectorsMock = [
  {
    ID: "1",
    authorizationURL: "",
    connected: false,
    configured: false,
    name: "Quickbooks Online",
    shortName: "Quickbooks",
    areCredentialsValid: true,
    type: ERP_TYPE_CODE.quickbooks,
  },
  {
    ID: "2",
    authorizationURL: "",
    connected: false,
    configured: false,
    name: "Intacct",
    shortName: "Intacct",
    areCredentialsValid: true,
    type: ERP_TYPE_CODE.intacct,
  },
];

const history = createMemoryHistory();
const TestComponent = ({ connectors = [], ...rest }) => (
  <MockedProvider mocks={[]}>
    <ERPIntegrationContext.Provider
      value={{
        getConnector: (erp) => getConnector(connectors, erp),
      }}
    >
      <IntegrationsConnectorsPage {...rest} erpConnectors={connectorsMock} history={history} />
    </ERPIntegrationContext.Provider>
  </MockedProvider>
);

describe("IntegrationsConnectorsPage component", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should render without crashing", () => {
    const { getByText } = render(<TestComponent />);
    expect(getByText("Integrations")).toBeInTheDocument();
  });

  it("should render Intacct and Quickbooks tiles", () => {
    const { getByAltText, getAllByRole } = render(<TestComponent />);
    expect(getAllByRole("img")).toHaveLength(2);
    expect(getByAltText("Quickbooks")).toBeInTheDocument();
    expect(getByAltText("Intacct")).toBeInTheDocument();
  });

  it("should show Quickbooks connector modal when not connected nor configured", () => {
    connectorsMock[0].connected = false;
    connectorsMock[0].configured = false;
    const { getByRole, getByText } = render(<TestComponent connectors={connectorsMock} />);
    const quickbooksTile = getByRole("img", { name: /quickbooks/i });
    fireEvent.click(quickbooksTile);
    expect(getByText("QuickBooks Integration")).toBeInTheDocument();
  });

  it("should show Quickbooks connector modal when configured but not connected", () => {
    connectorsMock[0].connected = false;
    connectorsMock[0].configured = true;
    const { getByRole, getByText } = render(<TestComponent connectors={connectorsMock} />);
    const quickbooksTile = getByRole("img", { name: /quickbooks/i });
    fireEvent.click(quickbooksTile);
    expect(getByText("QuickBooks Integration")).toBeInTheDocument();
  });

  it("should redirect to the setup page", () => {
    connectorsMock[0].connected = true;
    connectorsMock[0].configured = false;
    jest.spyOn(history, "push");
    const { getByRole } = render(<TestComponent connectors={connectorsMock} />);
    const quickbooksTile = getByRole("img", { name: /quickbooks/i });
    fireEvent.click(quickbooksTile);
    expect(history.push).toHaveBeenCalledWith(
      constructRoute(INTEGRATIONS_SETUP, {
        erpType: ERP_TYPE_CODE.quickbooks,
      }),
    );
  });
});
