import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor, within } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import { createMemoryHistory } from "history";
import PropTypes from "prop-types";
import { BrowserRouter as Router } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import CostCentersPage from "..";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { DEACTIVATE_COST_CENTER } from "../../../services/graphql/mutations";
import { GET_COST_CENTERS_LIST } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import { constructRoute, COST_CENTERS_CREATE, COST_CENTERS_EDIT } from "../../../utils/routes";

const archivedCostCentersMock = [
  {
    ID: "5",
    name: "Accounting",
    externalID: null,
    parentID: "2",
    spenders: [],
    archived: true,
    __typename: "CostCenter",
  },
  {
    ID: "6",
    name: "Product",
    externalID: null,
    parentID: "3",
    spenders: [],
    archived: true,
    __typename: "CostCenter",
  },
];

const notArchivedCostCentersMock = [
  {
    ID: "1",
    name: "Sales",
    externalID: null,
    parentID: "2",
    spenders: [],
    archived: false,
    __typename: "CostCenter",
  },
  {
    ID: "2",
    name: "Root",
    externalID: null,
    parentID: null,
    spenders: [],
    archived: false,
    __typename: "CostCenter",
  },
  {
    ID: "3",
    name: "Engineering",
    externalID: null,
    parentID: "2",
    spenders: [],
    archived: false,
    __typename: "CostCenter",
  },
  {
    ID: "4",
    name: "Web",
    externalID: null,
    parentID: "3",
    spenders: [],
    archived: false,
    __typename: "CostCenter",
  },
  {
    ID: "7",
    name: "Zebra",
    externalID: null,
    parentID: "3",
    spenders: ["1231233"],
    archived: false,
    __typename: "CostCenter",
  },
];

const costCentersMock = [...notArchivedCostCentersMock, ...archivedCostCentersMock];

const targetCostCenterForDeactivation = notArchivedCostCentersMock[3];

const costCentersAfterDeactivationMock = costCentersMock.map((costCenter) => {
  if (costCenter.ID === targetCostCenterForDeactivation.ID) {
    return {
      ...costCenter,
      archived: true,
    };
  }

  return costCenter;
});

const getCostCentersSuccessMock = [
  {
    request: {
      query: GET_COST_CENTERS_LIST,
    },
    result: { data: { costCenters: costCentersMock } },
  },
];

const getCostCentersEmptySuccessMock = [
  {
    request: {
      query: GET_COST_CENTERS_LIST,
    },
    result: {
      data: {
        costCenters: [],
      },
    },
  },
];

const getCostCentersErrorMock = [
  {
    request: {
      query: GET_COST_CENTERS_LIST,
    },
    error: new Error("aw shucks"),
  },
];

const onDeactivateCostCenter = jest.fn(() => {
  const deletedCostCenterIndex = costCentersMock.findIndex(
    (item) => item.ID === targetCostCenterForDeactivation.ID,
  );
  const costCenters = [
    ...costCentersMock.slice(0, deletedCostCenterIndex),
    {
      ...costCentersMock[deletedCostCenterIndex],
      archived: true,
    },
    ...costCentersMock.slice(deletedCostCenterIndex + 1),
  ];
  mockCache.writeQuery({
    query: GET_COST_CENTERS_LIST,
    data: {
      costCenters,
    },
  });
  return {
    data: {
      deactivateCostCenter: {
        ID: targetCostCenterForDeactivation.ID,
        archived: true,
        __typename: "CostCenter",
      },
    },
  };
});

const getDeactivateCostCenterSuccessMock = [
  {
    request: {
      query: DEACTIVATE_COST_CENTER,
      variables: { id: targetCostCenterForDeactivation.ID },
    },
    result: onDeactivateCostCenter,
  },
];

const refetchCostCentersMock = [
  {
    request: {
      query: GET_COST_CENTERS_LIST,
    },
    result: {
      data: {
        costCenters: costCentersAfterDeactivationMock,
      },
    },
  },
];

const mockCache = new InMemoryCache();

const authUserMock = { roles: [RoleCode.FM], toggles: [] };

const TestComponent = ({ authUser = authUserMock, mocks, ...rest }) => (
  <Router>
    <MockedProvider
      mocks={mocks}
      cache={mockCache}
      resolvers={localResolvers.resolvers}
      addTypename
    >
      <AuthUserContext.Provider value={authUser}>
        <CostCentersPage {...rest} />
      </AuthUserContext.Provider>
    </MockedProvider>
    <Notifier />
  </Router>
);

TestComponent.propTypes = {
  mocks: PropTypes.array,
};

describe("CostCentersPage component", () => {
  beforeEach(async () => {
    await mockCache.reset();
    mockCache.writeData({ data: localResolvers.data });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should render without crashing", () => {
    const { getByText } = render(<TestComponent mocks={getCostCentersSuccessMock} />);
    expect(getByText("Cost Centers")).toBeInTheDocument();
  });

  it("should render list of cost centers", async () => {
    const { getAllByTestId, getByTestId } = render(
      <TestComponent mocks={getCostCentersSuccessMock} />,
    );
    await waitFor(() => {
      const toggle = getByTestId("toggle-showing-cost-centers");
      const links = getAllByTestId("cost-center-link");
      expect(toggle).not.toBeChecked();
      expect(links.length).toBe(notArchivedCostCentersMock.length);
    });
  });

  it("should render loading", async () => {
    const { getAllByTestId } = render(<TestComponent mocks={getCostCentersSuccessMock} />);
    const spin = getAllByTestId("loading-spin");
    expect(spin[0]).toHaveClass("ant-spin-nested-loading");
  });

  it("should render error", async () => {
    const { getByAltText } = render(<TestComponent mocks={getCostCentersErrorMock} />);
    await wait();
    expect(getByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should contain Import CSV btn, which should open the import popup with uploading logic", async () => {
    const { findByRole, getByText, getByTestId, queryByText } = render(<TestComponent />);
    const importBtn = await findByRole("button", {
      name: "Import CSV",
    });
    expect(importBtn).toBeInTheDocument();
    fireEvent.click(importBtn);
    // the first step appears
    const firstStepTitle = getByText("Drop CSV file to upload");
    expect(firstStepTitle).toBeInTheDocument();
    const fileBtn = getByTestId("csv-load-choose-btn");
    expect(fileBtn).toBeInTheDocument();
    // Should close the popup on Cancel btn click
    const cancelBtn = getByTestId("cancel-csv-dialog-btn");
    fireEvent.click(cancelBtn);
    const modalTitle = queryByText("Import Cost centers list");
    expect(modalTitle).not.toBeInTheDocument();
  });

  it("should display empty table", () => {
    const { getByText } = render(<TestComponent mocks={getCostCentersEmptySuccessMock} />);
    expect(getByText("No cost centers yet")).toBeInTheDocument();
  });

  it("should redirect to edit page when clicking on cost center name", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");
    const { getAllByTestId } = render(
      <TestComponent mocks={getCostCentersSuccessMock} history={history} />,
    );
    await wait();
    const links = getAllByTestId("cost-center-link");
    fireEvent.click(links[0]);
    expect(history.push).toHaveBeenCalledWith(
      constructRoute(COST_CENTERS_EDIT, {
        id: 2,
      }),
    );
  });

  it("should redirect to edit page when clicking on flyout menu", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");
    const { getAllByTestId, getByText } = render(
      <TestComponent mocks={getCostCentersSuccessMock} history={history} />,
    );
    await waitFor(() => {
      const flyouts = getAllByTestId(/invoke-actions-btn-/);
      expect(flyouts.length).toBeGreaterThan(0);
    });
    const flyouts = getAllByTestId(/invoke-actions-btn-/);
    fireEvent.click(flyouts[0]);

    fireEvent.click(getByText("Edit cost center"));
    await wait();
    expect(history.push).toHaveBeenCalledWith(
      constructRoute(COST_CENTERS_EDIT, {
        id: 2,
      }),
    );
  });

  it("should load create cost center page", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");
    const { getByTestId } = render(
      <TestComponent mocks={getCostCentersSuccessMock} history={history} />,
    );
    await wait();
    const btn = getByTestId("create-new-cost-center-btn");
    fireEvent.click(btn);
    expect(history.push).toHaveBeenCalledWith(COST_CENTERS_CREATE);
  });

  it("should search by `string contains` criteria", async () => {
    const { getAllByTestId, getByPlaceholderText } = render(
      <TestComponent mocks={getCostCentersSuccessMock} />,
    );
    await wait();
    const search = getByPlaceholderText("Search");
    fireEvent.change(search, { target: { value: "ing" } });
    await waitFor(() => {
      const links = getAllByTestId("cost-center-link");
      expect(links.length).toBe(4);
    });
  });

  it("should highlight search word in the cost center name", async () => {
    const { getAllByText, getByPlaceholderText } = render(
      <TestComponent mocks={getCostCentersSuccessMock} />,
    );

    const search = getByPlaceholderText("Search");
    fireEvent.change(search, { target: { value: "ing" } });
    await waitFor(() => {
      expect(getAllByText("ing").length).toBe(1);
    });
  });

  it("should display all children of the searched cost center", async () => {
    const { getByText, getAllByTestId, getByPlaceholderText } = render(
      <TestComponent mocks={getCostCentersSuccessMock} />,
    );

    const search = getByPlaceholderText("Search");
    fireEvent.change(search, { target: { value: "Engineering" } });
    await waitFor(() => {
      const links = getAllByTestId("cost-center-link");
      expect(links.length).toBe(4);
    });

    expect(getByText("Web")).toBeInTheDocument();
  });

  it("should display all parents of the searched cost center", async () => {
    const { getByText, getAllByTestId, getByPlaceholderText } = render(
      <TestComponent mocks={getCostCentersSuccessMock} />,
    );

    const search = getByPlaceholderText("Search");
    fireEvent.change(search, { target: { value: "Web" } });
    await waitFor(() => {
      const links = getAllByTestId("cost-center-link");
      expect(links.length).toBe(3);
    });

    expect(getByText("Engineering")).toBeInTheDocument();
    expect(getByText("Root")).toBeInTheDocument();
  });

  it("should not display siblings of the searched cost center", async () => {
    const { queryByText, getAllByTestId, getByPlaceholderText } = render(
      <TestComponent mocks={getCostCentersSuccessMock} />,
    );

    const search = getByPlaceholderText("Search");
    fireEvent.change(search, { target: { value: "Engineering" } });
    await waitFor(() => {
      const links = getAllByTestId("cost-center-link");
      expect(links.length).toBe(4);
    });

    expect(queryByText("Sales")).not.toBeInTheDocument();
  });

  it("should display cost centers sorted ascending by default", async () => {
    const { getAllByTestId } = render(<TestComponent mocks={getCostCentersSuccessMock} />);
    await wait();

    const links = getAllByTestId("cost-center-link");
    expect(links.length).toBe(notArchivedCostCentersMock.length);

    expect(links[0]).toHaveTextContent("Root");
    expect(links[1]).toHaveTextContent("Engineering");
    expect(links[2]).toHaveTextContent("Web");
    expect(links[3]).toHaveTextContent("Zebra");
    expect(links[4]).toHaveTextContent("Sales");
  });

  it("should display cost centers sorted descending", async () => {
    const { getAllByTestId, getByTestId } = render(
      <TestComponent mocks={getCostCentersSuccessMock} />,
    );

    await waitFor(() => {
      const { getByText } = within(getByTestId("costcenter-table"));
      const col = getByText("Name");
      fireEvent.click(col);
      const links = getAllByTestId("cost-center-link");
      expect(links.length).toBe(notArchivedCostCentersMock.length);
      expect(links[0]).toHaveTextContent("Root");
      expect(links[1]).toHaveTextContent("Sales");
      expect(links[2]).toHaveTextContent("Engineering");
      expect(links[3]).toHaveTextContent("Zebra");
      expect(links[4]).toHaveTextContent("Web");
    });
  });

  it("should show deactivated cost centers", async () => {
    const { getAllByRole, getAllByTestId, getByTestId } = render(
      <TestComponent mocks={getCostCentersSuccessMock} />,
    );
    await wait();

    const toggle = getByTestId("toggle-showing-cost-centers");
    let flyouts = getAllByTestId(/invoke-actions-btn-/);
    let links = getAllByTestId("cost-center-link");
    expect(flyouts.length).toEqual(notArchivedCostCentersMock.length);
    expect(links.length).toEqual(notArchivedCostCentersMock.length);
    expect(toggle).not.toBeChecked();

    // Show deactivated expense type
    fireEvent.click(toggle);

    await wait();

    flyouts = getAllByTestId(/invoke-actions-btn-/);
    links = getAllByTestId("cost-center-link");
    expect(toggle).toBeChecked();
    expect(flyouts.length).toEqual(notArchivedCostCentersMock.length);
    expect(links.length).toEqual(costCentersMock.length);
  });

  it("should deactivate cost center successfully", async () => {
    const { findByText, getAllByTestId, getByText, queryByText, getByTestId } = render(
      <TestComponent
        mocks={[
          ...getCostCentersSuccessMock,
          ...getDeactivateCostCenterSuccessMock,
          ...refetchCostCentersMock,
        ]}
      />,
    );
    const targetCostCenterName = targetCostCenterForDeactivation.name;
    const deactivateMenuItem = "Deactivate";
    const modalHeading = "Deactivate cost center?";
    const modalBody =
      "The cost center will no longer be available on expenses. Cost center data will still be attached to expenses in the past.";

    expect(await findByText(targetCostCenterName)).toBeInTheDocument();

    // Check closed modal
    expect(queryByText(modalHeading)).not.toBeInTheDocument();
    expect(queryByText(modalBody)).not.toBeInTheDocument();

    // Open Modal
    const flyouts = getAllByTestId(/invoke-actions-btn-/);
    fireEvent.click(flyouts[2]);
    expect(getByText(deactivateMenuItem)).toBeInTheDocument();

    fireEvent.click(getByText(deactivateMenuItem));

    expect(getByText(modalHeading)).toBeInTheDocument();

    // Deactivate button
    const deactivateBtn = getByTestId("deactivate-btn");

    fireEvent.click(deactivateBtn);

    expect(await findByText("Cost center deactivated")).toBeInTheDocument();
    expect(
      getByText(`The cost center "${targetCostCenterName}" has been deactivated.`),
    ).toBeInTheDocument();
    expect(queryByText(targetCostCenterName)).not.toBeInTheDocument();
  });

  it("should not deactivate cost center with spenders", async () => {
    const { getAllByTestId, getByText, queryByText } = render(
      <TestComponent
        mocks={[...getCostCentersSuccessMock, ...getDeactivateCostCenterSuccessMock]}
      />,
    );
    await wait();
    const targetCostCenterName = notArchivedCostCentersMock[4].name;
    const deactivateMenuItem = "Deactivate";
    const modalHeading = "This cost center can not be deactivated";

    expect(getByText(targetCostCenterName)).toBeInTheDocument();

    // Check closed modal
    expect(queryByText(modalHeading)).not.toBeInTheDocument();

    // Open Modal
    const flyouts = getAllByTestId(/invoke-actions-btn-/);
    fireEvent.click(flyouts[3]);
    expect(getByText(deactivateMenuItem)).toBeInTheDocument();

    fireEvent.click(getByText(deactivateMenuItem));

    expect(getByText(modalHeading)).toBeInTheDocument();
  });

  it("should notify the user on cost center deactivate failure", async () => {
    const deactivateCostCenterFailureMock = {
      request: {
        query: DEACTIVATE_COST_CENTER,
        variables: { id: targetCostCenterForDeactivation.ID },
      },
      error: {
        message: "GraphQL Error.",
      },
    };

    const { getByText, getAllByTestId, getByTestId } = render(
      <TestComponent mocks={[...getCostCentersSuccessMock, deactivateCostCenterFailureMock]} />,
    );

    await wait();

    const targetCostCenterName = targetCostCenterForDeactivation.name;
    const deactivateMenuItem = "Deactivate";
    const modalHeading = "Deactivate cost center?";

    expect(getByText(targetCostCenterName)).toBeInTheDocument();

    const flyouts = getAllByTestId(/invoke-actions-btn-/);
    fireEvent.click(flyouts[2]);

    expect(getByText(deactivateMenuItem)).toBeInTheDocument();

    fireEvent.click(getByText(deactivateMenuItem));

    expect(getByText(modalHeading)).toBeInTheDocument();

    // Deactivate button
    const deactivateBtn = getByTestId("deactivate-btn");

    fireEvent.click(deactivateBtn);

    await wait();

    expect(getByText(targetCostCenterName)).toBeInTheDocument();
    expect(getByText("Error")).toBeInTheDocument();
    expect(
      getByText(
        "We have encountered an issue deactivating this Cost Center, please contact Center Support at support@getcenter.com",
      ),
    ).toBeInTheDocument();
  });
});
