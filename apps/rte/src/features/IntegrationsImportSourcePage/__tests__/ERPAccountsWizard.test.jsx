import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor } from "@testing-library/react";

import ERPConnectorsContext from "../../../common/contexts/ERPConnectorsContext";
import {
  CREATE_EXPENSE_TYPE,
  CREATE_GENERAL_LEDGER_ACCOUNT,
  GET_DATA,
  GET_EXPENSE_TYPES,
  GET_GENERAL_LEDGER,
  UPDATE_ERP_SOURCE_TYPE,
} from "../../../common/useERPAccountsImport";
import { ERP_TYPE_CODE } from "../../../utils/erp";
import ERPAccountsWizard from "../ERPAccountsImport/ERPAccountsWizard";
import {
  connectorMock,
  erpAccountsMock,
  expenseTypesMock,
  generalLedgerAccountsMock,
} from "./mocks";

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

const getPageContextSuccessMock = [
  {
    request: {
      query: GET_DATA,
    },
    result: {
      data: {
        expenseTypes: expenseTypesMock,
        generalLedgerAccounts: generalLedgerAccountsMock,
        erpAccounts: erpAccountsMock,
      },
    },
  },
  {
    request: {
      query: GET_GENERAL_LEDGER,
      variables: {
        limit: -1,
      },
    },
    result: {
      data: {
        generalLedgerAccounts: generalLedgerAccountsMock,
      },
    },
  },
  {
    request: {
      query: GET_EXPENSE_TYPES,
      variables: {
        showDeleted: false,
      },
    },
    result: {
      data: {
        expenseTypes: expenseTypesMock,
      },
    },
  },
  {
    request: {
      query: GET_EXPENSE_TYPES,
      variables: {
        showDeleted: true,
      },
    },
    result: {
      data: {
        expenseTypes: expenseTypesMock,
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

const createETInput = {
  name: erpAccountsMock[0].name,
  glCodeID: "100",
  isDeleted: false,
};

const createGLInput = {
  externalID: erpAccountsMock[0].ID,
  name: erpAccountsMock[0].name,
  code: erpAccountsMock[0].code,
  connectorID: "1",
  connectorTypeCode: "quickbooks",
};

const updateSyncStatusMock = {
  request: {
    query: UPDATE_ERP_SOURCE_TYPE,
    variables: { sourceType: "expensetypes", input: { synced: true } },
  },
  result: {
    data: {
      updateERPSourceType: {
        dateTime: "",
        sourceType: "expensetypes",
        synced: true,
        __typename: "ERPSourceType",
      },
    },
  },
};

const syncSuccessMock = [
  {
    request: {
      query: CREATE_EXPENSE_TYPE,
      variables: {
        input: createETInput,
      },
    },
    result: {
      data: {
        createExpenseType: {
          ID: "10",
          ...createETInput,
          glCode: {
            ID: "100",
            __typename: "GeneralLedgerAccount",
          },
          __typename: "ExpenseType",
        },
      },
    },
  },
  {
    request: {
      query: CREATE_GENERAL_LEDGER_ACCOUNT,
      variables: {
        input: createGLInput,
      },
    },
    result: {
      data: {
        createGeneralLedgerAccount: {
          ID: "100",
          ...createGLInput,
          __typename: "GeneralLedgerAccount",
        },
      },
    },
  },
  { ...updateSyncStatusMock },
];

const syncNoCodeSuccessMock = [
  {
    request: {
      query: CREATE_EXPENSE_TYPE,
      variables: {
        input: {
          name: erpAccountsMock[2].name,
          glCodeID: "400",
          isDeleted: false,
        },
      },
    },
    result: {
      data: {
        createExpenseType: {
          ID: "40",
          name: erpAccountsMock[2].name,
          glCodeID: "400",
          glCode: {
            ID: "400",
            __typename: "GeneralLedgerAccount",
          },
          __typename: "ExpenseType",
        },
      },
    },
  },
  {
    request: {
      query: CREATE_GENERAL_LEDGER_ACCOUNT,
      variables: {
        input: {
          externalID: erpAccountsMock[2].ID,
          name: erpAccountsMock[2].name,
          code: "0",
          connectorID: "1",
          connectorTypeCode: "quickbooks",
        },
      },
    },
    result: {
      data: {
        createGeneralLedgerAccount: {
          ID: "400",
          externalID: erpAccountsMock[2].ID,
          name: erpAccountsMock[2].name,
          code: "0",
          connectorID: "1",
          connectorTypeCode: "quickbooks",
          __typename: "GeneralLedgerAccount",
        },
      },
    },
  },
  { ...updateSyncStatusMock },
];

const TestComponent = ({ mocks, ...rest }) => (
  <ERPConnectorsContext.Provider value={ERPContext}>
    <MockedProvider mocks={mocks} addTypename>
      <ERPAccountsWizard {...rest} />
    </MockedProvider>
  </ERPConnectorsContext.Provider>
);

describe("ERPAccountsWizard component", () => {
  it("should render the first step (Select) of the wizard by default", async () => {
    const { findByText, findByTestId } = render(
      <TestComponent mocks={getPageContextSuccessMock} connector={connectorMock} />,
    );
    expect(await findByTestId("select-step")).toHaveClass("ant-steps-item-active");
    expect(
      await findByText(
        /Center creates an expense type for each of your Quickbooks accounts. All accounts are selected for import by default. Review the list and deselect any account you do not want to import./i,
      ),
    ).toBeInTheDocument();
    expect((await findByText("Next")).closest("button")).toBeDisabled();
  });

  it("should render Next button when an expense type is selected", async () => {
    const { findAllByRole, findByText } = render(
      <TestComponent mocks={getPageContextSuccessMock} connector={connectorMock} />,
    );
    expect((await findByText("Next")).closest("button")).toBeDisabled();

    const checkboxes = await findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);
    expect((await findByText("Next")).closest("button")).toBeEnabled();
    fireEvent.click(checkboxes[2]);
    expect((await findByText("Next")).closest("button")).toBeDisabled();
  });

  it("should render error", async () => {
    const { findByAltText } = render(
      <TestComponent mocks={getPageContextErrorMock} connector={connectorMock} />,
    );
    expect(await findByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should go to the second step", async () => {
    const { findByText, findAllByRole } = render(
      <TestComponent mocks={getPageContextSuccessMock} connector={connectorMock} />,
    );
    await wait();

    const checkboxes = await findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);

    const nextBtn = await findByText("Next");
    fireEvent.click(nextBtn);
    expect(
      await findByText(
        /Center creates an expense type for each of your Quickbooks account. Review the list and start import to begin./i,
      ),
    ).toBeInTheDocument();
  });

  it("should go back to previous step", async () => {
    const { findByText, findAllByRole } = render(
      <TestComponent mocks={getPageContextSuccessMock} connector={connectorMock} />,
    );
    await wait();

    const checkboxes = await findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);

    const nextBtn = await findByText("Next");
    fireEvent.click(nextBtn);

    const prevBtn = await findByText("Back");
    expect(prevBtn).toBeInTheDocument();
    fireEvent.click(prevBtn);
    expect(
      await findByText(
        /Center creates an expense type for each of your Quickbooks accounts. All accounts are selected for import by default. Review the list and deselect any account you do not want to import./i,
      ),
    ).toBeInTheDocument();
  });

  it("should keep the accounts selected when navigating back to the first step", async () => {
    const { findByText, findAllByRole } = render(
      <TestComponent mocks={getPageContextSuccessMock} connector={connectorMock} />,
    );
    await wait();

    let checkboxes = await findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);

    const nextBtn = await findByText("Next");
    fireEvent.click(nextBtn);

    const prevBtn = await findByText("Back");

    fireEvent.click(prevBtn);
    checkboxes = await findAllByRole("checkbox");
    expect(checkboxes[2]).toBeChecked();
  });

  it("should disable Cancel, Back and Import buttons while importing", async () => {
    const { findByText, findAllByRole, getByTestId, findByTestId } = render(
      <TestComponent
        mocks={[...getPageContextSuccessMock, ...syncSuccessMock]}
        connector={connectorMock}
      />,
    );
    await wait();

    const checkboxes = await findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);

    const nextBtn = await findByText("Next");
    fireEvent.click(nextBtn);

    const startImportBtn = await findByText("Start Import");
    fireEvent.click(startImportBtn);
    const backBtn = getByTestId("erp-import-accounts-back-btn");
    expect(backBtn).toBeDisabled();
    const cancelBtn = getByTestId("erp-import-accounts-cancel-btn");
    expect(cancelBtn).toBeDisabled();
    const importBtn = getByTestId("erp-import-accounts-import-btn");
    expect(importBtn).toBeDisabled();

    expect(await findByTestId("sync-success-icon")).toBeInTheDocument();
  });

  it("should show real-time sync success status", async () => {
    const { findByText, findAllByRole, getByTestId, findByTestId } = render(
      <TestComponent
        mocks={[...getPageContextSuccessMock, ...syncSuccessMock]}
        connector={connectorMock}
      />,
    );
    await wait();

    const checkboxes = await findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);

    const nextBtn = await findByText("Next");
    fireEvent.click(nextBtn);

    const startImportBtn = await findByText("Start Import");
    fireEvent.click(startImportBtn);

    expect(getByTestId("sync-inprogress-icon")).toBeInTheDocument();

    expect(await findByTestId("sync-success-icon")).toBeInTheDocument();
  });

  it("should show real-time sync error status", async () => {
    const { findByText, findAllByRole, findByTestId, getByTestId } = render(
      <TestComponent mocks={[...getPageContextSuccessMock]} connector={connectorMock} />,
    );
    await wait();

    const checkboxes = await findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);

    const nextBtn = await findByText("Next");
    fireEvent.click(nextBtn);

    const startImportBtn = await findByText("Start Import");
    fireEvent.click(startImportBtn);

    expect(getByTestId("sync-inprogress-icon")).toBeInTheDocument();
    expect(await findByTestId("sync-error-icon")).toBeInTheDocument();
  });

  it("should go to the finish step when import is done", async () => {
    const { findByText, findAllByRole, queryByTestId } = render(
      <TestComponent
        mocks={[...getPageContextSuccessMock, ...syncSuccessMock]}
        connector={connectorMock}
      />,
    );
    await wait();

    const checkboxes = await findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);

    const nextBtn = await findByText("Next");
    fireEvent.click(nextBtn);

    const startImportBtn = await findByText("Start Import");
    fireEvent.click(startImportBtn);
    await waitFor(() => {
      expect(queryByTestId("finish-step")).toHaveClass("ant-steps-item-active");
      expect(queryByTestId("erp-import-accounts-finish-btn")).toBeInTheDocument();
      expect(queryByTestId("erp-import-accounts-back-btn")).not.toBeInTheDocument();
      expect(queryByTestId("erp-import-accounts-cancel-btn")).not.toBeInTheDocument();
      expect(queryByTestId("erp-import-accounts-import-btn")).not.toBeInTheDocument();
    });
  });

  it("should display success import status report when finished", async () => {
    const { findByText, findAllByRole } = render(
      <TestComponent
        mocks={[...getPageContextSuccessMock, ...syncSuccessMock]}
        connector={connectorMock}
      />,
    );
    await wait();

    const checkboxes = await findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);

    const nextBtn = await findByText("Next");
    fireEvent.click(nextBtn);

    const startImportBtn = await findByText("Start Import");
    fireEvent.click(startImportBtn);
    expect(await findByText("Successfully imported 1 of 1 entries")).toBeInTheDocument();
  });

  it("should display error import status report when finished", async () => {
    const { findByText, findAllByRole } = render(
      <TestComponent mocks={[...getPageContextSuccessMock]} connector={connectorMock} />,
    );
    await wait();

    const checkboxes = await findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);
    fireEvent.click(checkboxes[3]);

    const nextBtn = await findByText("Next");
    fireEvent.click(nextBtn);

    const startImportBtn = await findByText("Start Import");
    fireEvent.click(startImportBtn);
    expect(await findByText("Successfully imported 0 of 2 entries")).toBeInTheDocument();
    expect(await findByText("There were 2 errors")).toBeInTheDocument();
  });

  it("should succesfully import account without code", async () => {
    const { findByText, findAllByRole } = render(
      <TestComponent
        mocks={[...getPageContextSuccessMock, ...syncNoCodeSuccessMock]}
        connector={connectorMock}
      />,
    );
    await wait();

    const checkboxes = await findAllByRole("checkbox");
    fireEvent.click(checkboxes[4]);

    const nextBtn = await findByText("Next");
    fireEvent.click(nextBtn);

    const startImportBtn = await findByText("Start Import");
    fireEvent.click(startImportBtn);

    expect(await findByText("Successfully imported 1 of 1 entries")).toBeInTheDocument();
  });

  it('should display a warning modal if "Finish" button was clicked with sync errors', async () => {
    const { findByText, findAllByRole, findByTestId } = render(
      <TestComponent mocks={[...getPageContextSuccessMock]} connector={connectorMock} />,
    );
    await wait();

    const checkboxes = await findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);

    const nextBtn = await findByText("Next");
    fireEvent.click(nextBtn);

    const startImportBtn = await findByText("Start Import");
    fireEvent.click(startImportBtn);
    expect(await findByText("There was 1 error")).toBeInTheDocument();

    const finishBtn = await findByTestId("erp-import-accounts-finish-btn");
    fireEvent.click(finishBtn);
    expect(await findByText("Are you sure you want to finish?")).toBeInTheDocument();
  });

  it('should go back to the previous step if "Cancel" was clicked from the modal window', async () => {
    const { findByText, findAllByRole, findByTestId } = render(
      <TestComponent mocks={[...getPageContextSuccessMock]} connector={connectorMock} />,
    );
    await wait();

    const checkboxes = await findAllByRole("checkbox");
    fireEvent.click(checkboxes[2]);

    const nextBtn = await findByText("Next");
    fireEvent.click(nextBtn);

    const startImportBtn = await findByText("Start Import");
    fireEvent.click(startImportBtn);
    const syncErrorMsg = await findByText("There was 1 error");
    expect(syncErrorMsg).toBeInTheDocument();

    const finishBtn = await findByTestId("erp-import-accounts-finish-btn");
    fireEvent.click(finishBtn);

    const cancelBtn = await findByText("Cancel");
    expect(cancelBtn).toBeInTheDocument();
    fireEvent.click(cancelBtn);

    expect(await findByText("Start Import")).toBeInTheDocument();
    expect(finishBtn).not.toBeInTheDocument();
    expect(syncErrorMsg).not.toBeInTheDocument();
  });
});
