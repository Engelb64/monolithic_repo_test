import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import {
  CREATE_COST_CENTER,
  GET_DATA,
  UPDATE_ERP_SOURCE_TYPE,
} from "../../../common/useERPCostCentersImport";
import { GET_COST_CENTERS } from "../../../services/graphql/queries";
import ERPCostCentersWizard from "../ERPCostCentersImport/ERPCostCentersWizard";
import { connectorMock, costCentersMock, erpCostCentersMock } from "./mocks";

const getPageContextSuccessMock = [
  {
    request: {
      query: GET_DATA,
    },
    result: {
      data: {
        costCenters: costCentersMock,
        erpCostCenters: erpCostCentersMock,
      },
    },
  },
  {
    request: {
      query: GET_COST_CENTERS,
    },
    result: {
      data: {
        costCenters: costCentersMock.map((item) => ({
          ...item,
          archived: false,
        })),
      },
    },
  },
];

const getPageContextErrorMock = [
  {
    request: {
      query: GET_DATA,
    },
    error: new Error("aw shucks"),
  },
];

const createCostCenterInput = {
  name: erpCostCentersMock[4].name,
  externalID: erpCostCentersMock[4].ID,
  parentCostCenterID: "1",
};

const updateSyncStatusMock = {
  request: {
    query: UPDATE_ERP_SOURCE_TYPE,
    variables: { sourceType: "costcenters", input: { synced: true } },
  },
  result: {
    data: {
      updateERPSourceType: {
        dateTime: "",
        sourceType: "costcenters",
        synced: true,
        __typename: "ERPSourceType",
      },
    },
  },
};

const syncSuccessMock = [
  {
    request: {
      query: CREATE_COST_CENTER,
      variables: {
        input: createCostCenterInput,
      },
    },
    result: {
      data: {
        createCostCenter: {
          ID: "ABC123",
          name: erpCostCentersMock[4].name,
          externalID: erpCostCentersMock[4].ID,
          parentID: "1",
          __typename: "CostCenter",
        },
      },
    },
  },
  {
    request: {
      query: GET_DATA,
    },
    result: {
      data: {
        costCenters: costCentersMock,
        erpCostCenters: erpCostCentersMock,
      },
    },
  },
  { ...updateSyncStatusMock },
];

const TestComponent = ({ mocks, ...rest }) => (
  <MockedProvider mocks={mocks} addTypename>
    <ERPCostCentersWizard {...rest} />
  </MockedProvider>
);

const costCenterSource = { plural: "classes", singular: "class" };

describe("ERPCostCentersWizard component", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should render the first step (Select) of the wizard by default", async () => {
    render(
      <TestComponent
        mocks={getPageContextSuccessMock}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );

    expect(screen.getByTestId("select-step")).toHaveClass("ant-steps-item-active");
    expect(
      screen.getByText(
        /Center maps your Quickbooks classes to cost centers. Select all the classes that you wish to import to Center./i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Next")).toBeInTheDocument();
  });

  it("should render error", async () => {
    render(
      <TestComponent
        mocks={getPageContextErrorMock}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );

    expect(await screen.findByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should make Center root cost center the root tree", async () => {
    render(
      <TestComponent
        mocks={getPageContextSuccessMock}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );

    const costCenterNameCell = await screen.findAllByTestId("cost-center-name-cell");

    expect(costCenterNameCell[0]).toHaveTextContent("Root");
  });

  it("should go to the second step", async () => {
    render(
      <TestComponent
        mocks={getPageContextSuccessMock}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );

    // Wait for the component to fully render
    await screen.findAllByRole("checkbox");

    const nextBtn = screen.getByText("Next");
    fireEvent.click(nextBtn);

    await waitFor(() => {
      expect(
        screen.getByText(
          /Center will create a cost center for each of your Quickbooks classes. Review the list and start import to begin./i,
        ),
      ).toBeInTheDocument();
    });
  });

  it("should go back to previous step", async () => {
    render(
      <TestComponent
        mocks={getPageContextSuccessMock}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );

    // Wait for the component to fully render
    await screen.findAllByRole("checkbox");

    const nextBtn = screen.getByText("Next");
    fireEvent.click(nextBtn);

    const prevBtn = screen.getByText("Back");

    expect(prevBtn).toBeInTheDocument();

    fireEvent.click(prevBtn);

    expect(
      screen.getByText(
        /Center maps your Quickbooks classes to cost centers. Select all the classes that you wish to import to Center./i,
      ),
    ).toBeInTheDocument();
  });

  it("should display only selected Cost Centers in the second step (Review)", async () => {
    render(
      <TestComponent
        mocks={getPageContextSuccessMock}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );

    const checkboxes = await screen.findAllByRole("checkbox");
    fireEvent.click(checkboxes[0]); // Deselect all
    fireEvent.click(checkboxes[4]);

    const nextBtn = await screen.findByText("Next");
    fireEvent.click(nextBtn);

    await waitFor(() => {
      const costCenters = screen.getAllByTestId("cost-center-name-cell");

      expect(costCenters.length).toBe(4);
    });
  });

  it("should keep the cost centers selected when navigating back to the first step", async () => {
    render(
      <TestComponent
        mocks={getPageContextSuccessMock}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );

    let checkboxes = await screen.findAllByRole("checkbox");
    fireEvent.click(checkboxes[0]); // Deselect all
    fireEvent.click(checkboxes[2]);

    const nextBtn = await screen.findByText("Next");
    fireEvent.click(nextBtn);

    const prevBtn = await screen.findByText("Back");
    fireEvent.click(prevBtn);

    await waitFor(() => {
      checkboxes = screen.getAllByRole("checkbox");

      expect(checkboxes[2]).toBeChecked();
    });
  });

  it("should show real-time sync success status", async () => {
    render(
      <TestComponent
        mocks={[...getPageContextSuccessMock, ...syncSuccessMock]}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );
    const checkboxes = await screen.findAllByRole("checkbox");
    fireEvent.click(checkboxes[0]); // Deselect all
    fireEvent.click(checkboxes[6]); // Single CC with no parents or children

    const nextBtn = await screen.findByText("Next");
    fireEvent.click(nextBtn);

    const startImport = await screen.findByText("Start Import");
    fireEvent.click(startImport);

    expect(await screen.findByTestId("sync-success-icon")).toBeInTheDocument();
  });

  it("should show real-time sync error status", async () => {
    render(
      <TestComponent
        mocks={[...getPageContextSuccessMock]}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );

    const checkboxes = await screen.findAllByRole("checkbox");
    fireEvent.click(checkboxes[0]); // Deselect all
    fireEvent.click(checkboxes[6]); // Single CC with no parents or children

    const nextBtn = await screen.findByText("Next");
    fireEvent.click(nextBtn);

    const startImport = await screen.findByText("Start Import");
    fireEvent.click(startImport);

    expect(await screen.findByTestId("sync-error-icon")).toBeInTheDocument();
  });

  it("should go to the finish step when import is done", async () => {
    render(
      <TestComponent
        mocks={[...getPageContextSuccessMock, ...syncSuccessMock]}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );

    const checkboxes = await screen.findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);

    const nextBtn = await screen.findByText("Next");
    fireEvent.click(nextBtn);

    const startImportBtn = await screen.findByText("Start Import");
    fireEvent.click(startImportBtn);

    await waitFor(() => {
      expect(screen.getByTestId("finish-step")).toHaveClass("ant-steps-item-active");
      expect(screen.getByTestId("erp-import-cost-centers-finish-btn")).toBeInTheDocument();
      expect(screen.queryByTestId("erp-import-cost-centers-back-btn")).not.toBeInTheDocument();
      expect(screen.queryByTestId("erp-import-cost-centers-cancel-btn")).not.toBeInTheDocument();
      expect(screen.queryByTestId("erp-import-cost-centers-import-btn")).not.toBeInTheDocument();
    });
  });

  it("should display success import status report when finished", async () => {
    render(
      <TestComponent
        mocks={[...getPageContextSuccessMock, ...syncSuccessMock]}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );

    const checkboxes = await screen.findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);

    const nextBtn = await screen.findByText("Next");
    fireEvent.click(nextBtn);

    const startImportBtn = await screen.findByText("Start Import");
    fireEvent.click(startImportBtn);

    await waitFor(() => {
      expect(screen.getByText("Successfully imported 1 of 1 entries")).toBeInTheDocument();
    });
  });

  it("should display error import status report when finished", async () => {
    render(
      <TestComponent
        mocks={[...getPageContextSuccessMock]}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );

    const checkboxes = await screen.findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);
    fireEvent.click(checkboxes[3]);

    const nextBtn = await screen.findByText("Next");
    fireEvent.click(nextBtn);

    const startImportBtn = await screen.findByText("Start Import");
    fireEvent.click(startImportBtn);

    await waitFor(() => {
      expect(screen.getByText("Successfully imported 0 of 2 entries")).toBeInTheDocument();
      expect(screen.getByText("There were 2 errors")).toBeInTheDocument();
    });
  });

  it('should display a warning modal if "Finish" button was clicked with sync errors', async () => {
    render(
      <TestComponent
        mocks={[...getPageContextSuccessMock]}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );

    const checkboxes = await screen.findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);

    const nextBtn = await screen.findByText("Next");
    fireEvent.click(nextBtn);

    const startImportBtn = await screen.findByText("Start Import");
    fireEvent.click(startImportBtn);

    await waitFor(() => {
      expect(screen.getByText("There was 1 error")).toBeInTheDocument();
    });

    const finishBtn = await screen.findByTestId("erp-import-cost-centers-finish-btn");
    fireEvent.click(finishBtn);

    expect(screen.getByText("Are you sure you want to finish?")).toBeInTheDocument();
  });

  it('should go back to the previous step if "Cancel" was clicked from the modal window', async () => {
    render(
      <TestComponent
        mocks={[...getPageContextSuccessMock]}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );

    const checkboxes = await screen.findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);

    const nextBtn = await screen.findByText("Next");
    fireEvent.click(nextBtn);

    const startImportBtn = await screen.findByText("Start Import");
    fireEvent.click(startImportBtn);

    let syncErrorMsg = null;
    await waitFor(() => {
      syncErrorMsg = screen.getByText("There was 1 error");
      expect(syncErrorMsg).toBeInTheDocument();
    });

    const finishBtn = await screen.findByTestId("erp-import-cost-centers-finish-btn");
    fireEvent.click(finishBtn);

    const cancelBtn = await screen.findByText("Cancel");
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(screen.getByText("Start Import")).toBeInTheDocument();
      expect(finishBtn).not.toBeInTheDocument();
      expect(syncErrorMsg).not.toBeInTheDocument();
    });
  });

  it("should not render Next button if nothing is selected", async () => {
    render(
      <TestComponent
        mocks={getPageContextSuccessMock}
        connector={connectorMock}
        costCenterSource={costCenterSource}
      />,
    );
    // Wait for the component to fully render
    await screen.findAllByRole("checkbox");

    const nextBtnFst = await screen.findByText("Next");
    expect(nextBtnFst.closest("button")).toBeEnabled(); // By default cost centers which have not been integrated yet must have been selected

    const checkboxes = await screen.findAllByRole("checkbox");
    fireEvent.click(checkboxes[0]);

    const nextBtnSnd = await screen.findByText("Next");
    expect(nextBtnSnd.closest("button")).toBeDisabled();

    fireEvent.click(checkboxes[2]);

    const nextBtnThrd = await screen.findByText("Next");
    expect(nextBtnThrd.closest("button")).toBeEnabled();
  });
});
