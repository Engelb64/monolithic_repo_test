import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryHistory } from "history";
import PropTypes from "prop-types";

import { RoleCode } from "@core/access-checker";

import GeneralLedgerPage, { GET_GENERAL_LEDGER } from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import ERPConnectorsContext from "../../../common/contexts/ERPConnectorsContext";
import localResolvers from "../../../services/graphql/resolvers";
import { ERP_TYPE_CODE } from "../../../utils/erp";
import { constructRoute, GENERAL_LEDGER_CREATE, GENERAL_LEDGER_EDIT } from "../../../utils/routes";

const limit = -1;

const generalLedgerAccountsMock = {
  items: [
    {
      ID: "1",
      code: "111",
      name: "Cool",
      externalID: null,
      connectorID: null,
      connectorTypeCode: null,
      __typename: "GeneralLedgerAccount",
    },
    {
      ID: "2",
      code: "222",
      name: "Fool",
      externalID: null,
      connectorID: null,
      connectorTypeCode: null,
      __typename: "GeneralLedgerAccount",
    },
    {
      ID: "3",
      code: "333",
      name: "Yoda",
      externalID: "333",
      connectorID: null,
      connectorTypeCode: ERP_TYPE_CODE.quickbooks,
      __typename: "GeneralLedgerAccount",
    },
  ],
  pagination: {
    next: null,
    previousOffset: null,
    offset: null,
    pages: 1,
    totalItems: 3,
    __typename: "Pagination",
  },
  __typename: "GeneralLedgerAccounts",
};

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
];

const ERPContext = {
  erpConnectors: connectorsMock,
  refetchERPConnectors: () => connectorsMock,
};

const getGLsSuccessMock = [
  {
    request: {
      query: GET_GENERAL_LEDGER,
      variables: { limit },
    },
    result: {
      data: {
        generalLedgerAccounts: {
          ...generalLedgerAccountsMock,
          items: generalLedgerAccountsMock.items,
        },
      },
    },
  },
];

const getGLsEmptySuccessMock = [
  {
    request: {
      query: GET_GENERAL_LEDGER,
      variables: { limit },
    },
    result: {
      data: {
        generalLedgerAccounts: {
          ...generalLedgerAccountsMock,
          items: [],
        },
      },
    },
  },
];

const getGLsErrorMock = [
  {
    request: {
      query: GET_GENERAL_LEDGER,
      variables: { limit },
    },
    error: new Error("aw shucks"),
  },
];

const authUserMock = {
  roles: [RoleCode.FM],
  toggles: [],
};

const TestComponent = ({ authUser = authUserMock, mocks, ...rest }) => (
  <ERPConnectorsContext.Provider value={ERPContext}>
    <MockedProvider mocks={mocks} addTypename resolvers={localResolvers.resolvers}>
      <AuthUserContext.Provider value={authUser}>
        <GeneralLedgerPage {...rest} />
      </AuthUserContext.Provider>
    </MockedProvider>
  </ERPConnectorsContext.Provider>
);

TestComponent.propTypes = {
  mocks: PropTypes.array,
};

describe("GeneralLedgerPage component", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should render without crashing", () => {
    const { getByText } = render(<TestComponent mocks={getGLsSuccessMock} />);

    expect(getByText("General Ledger Accounts")).toBeInTheDocument();
  });

  it("should render list of GL codes", async () => {
    render(<TestComponent mocks={getGLsSuccessMock} />);

    const links = await screen.findAllByTestId("gl-code-link");

    expect(links.length).toBe(3);
  });

  it("should render connected erp", async () => {
    render(<TestComponent mocks={getGLsSuccessMock} />);

    const glConnectedErp = await screen.findAllByTestId("gl-connected-erp");

    expect(glConnectedErp.length).not.toBe(0);
  });

  it("should sort GL codes by code", async () => {
    render(<TestComponent mocks={getGLsSuccessMock} />);

    // Test links are in alphabetical order by code
    let links = await screen.findAllByTestId("gl-code-link");
    expect(links[0]).toHaveTextContent("111");

    // Click code column to sort descending
    const codeColumn = screen.getByText("GL code");
    fireEvent.click(codeColumn);
    links = screen.getAllByTestId("gl-code-link");

    expect(links[0]).toHaveTextContent("333");

    // Click code column again to sort ascending
    fireEvent.click(codeColumn);
    links = screen.getAllByTestId("gl-code-link");

    expect(links[0]).toHaveTextContent("111");
  });

  it("should sort GL codes by name", async () => {
    render(<TestComponent mocks={getGLsSuccessMock} />);

    // Test links are in alphabetical order by code
    let names = await screen.findAllByTestId("gl-name");
    expect(names[0]).toHaveTextContent("Cool");

    // Click name column to sort ascending
    const nameColumn = screen.getByText("GL name");
    fireEvent.click(nameColumn);
    names = await screen.findAllByTestId("gl-name");

    expect(names[0]).toHaveTextContent("Cool");

    // Click name column to sort descending
    fireEvent.click(nameColumn);
    names = await screen.findAllByTestId("gl-name");

    expect(names[0]).toHaveTextContent("Yoda");

    // Click name column to sort ascending again
    fireEvent.click(nameColumn);
    names = await screen.findAllByTestId("gl-name");

    expect(names[0]).toHaveTextContent("Cool");
  });

  it("should sort GL codes by ERP connector lexigraphically", async () => {
    render(<TestComponent mocks={getGLsSuccessMock} />);

    // Click name column to sort ascending
    const nameColumn = screen.getByText("Connected ERP");
    fireEvent.click(nameColumn);

    let connectedErp = await screen.findAllByTestId("gl-connected-erp");
    expect(connectedErp[0]).toHaveTextContent("Not linked");

    // Click name column to sort descending
    fireEvent.click(nameColumn);
    connectedErp = await screen.findAllByTestId("gl-connected-erp");
    expect(connectedErp[0]).toHaveTextContent(connectorsMock[0].name);

    // Click name column to sort ascending again
    fireEvent.click(nameColumn);
    connectedErp = await screen.findAllByTestId("gl-connected-erp");

    expect(connectedErp[0]).toHaveTextContent("Not linked");
  });

  it("should render loading", async () => {
    render(<TestComponent mocks={getGLsSuccessMock} />);

    const spin = await screen.findAllByTestId("loading-spin");

    expect(spin[0]).toHaveClass("ant-spin-nested-loading");
  });

  it("should render error", async () => {
    render(<TestComponent mocks={getGLsErrorMock} />);

    expect(await screen.findByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should display empty table", async () => {
    render(<TestComponent mocks={getGLsEmptySuccessMock} />);

    expect(await screen.findByText("No GL codes yet")).toBeInTheDocument();
  });

  it("should load create GL page", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");
    render(<TestComponent mocks={getGLsSuccessMock} history={history} />);

    const link = await screen.findByTestId("create-new-gl-code-btn");
    fireEvent.click(link);

    expect(history.push).toHaveBeenCalledWith(GENERAL_LEDGER_CREATE);
  });

  it("should redirect to edit page when clicking on GL code", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");
    render(<TestComponent mocks={getGLsSuccessMock} history={history} />);

    const links = await screen.findAllByTestId("gl-code-link");
    fireEvent.click(links[0]);

    expect(history.push).toHaveBeenCalledWith(
      constructRoute(GENERAL_LEDGER_EDIT, {
        id: 1,
      }),
    );
  });

  it("should redirect to edit page when clicking on flyout menu", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    render(<TestComponent mocks={getGLsSuccessMock} history={history} />);

    await waitFor(() => {
      const flyouts = screen.getAllByTestId(/invoke-actions-btn-/);
      expect(flyouts.length).toBeGreaterThan(0);
    });

    const flyouts = screen.getAllByTestId(/invoke-actions-btn-/);

    fireEvent.click(flyouts[0]);
    fireEvent.click(screen.getByText("Edit GL account"));

    expect(history.push).toHaveBeenCalledWith(
      constructRoute(GENERAL_LEDGER_EDIT, {
        id: 1,
      }),
    );
  });

  it("should search by `string contains` criteria", async () => {
    render(<TestComponent mocks={getGLsSuccessMock} />);

    const search = await screen.findByPlaceholderText("Search");

    fireEvent.change(search, { target: { value: "ool" } });

    await waitFor(() => {
      const links = screen.getAllByTestId("gl-code-link");

      expect(links.length).toBe(2);
    });
  });

  it("should highlight search word in connected erp", async () => {
    render(<TestComponent mocks={getGLsSuccessMock} />);

    const search = await screen.findByPlaceholderText("Search");

    fireEvent.change(search, { target: { value: "quick" } });

    await waitFor(async () => {
      const constCenterQuick = screen.getAllByText("Quick");

      expect(constCenterQuick.length).toBe(1);
    });
  });

  it("should not break search if erp connector column not present", async () => {
    render(<TestComponent mocks={getGLsSuccessMock} />);

    const search = await screen.findByPlaceholderText("Search");

    fireEvent.change(search, { target: { value: "ool" } });

    await waitFor(async () => {
      const costCenterOol = screen.getAllByText("ool");

      expect(costCenterOol.length).toBe(2);
    });
  });
});
