import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor } from "@testing-library/react";
import { MemoryRouter, Route } from "react-router-dom";

import ERPConnectorsContext from "../../../common/contexts/ERPConnectorsContext";
import ExpenseFieldContext from "../../../common/ExpenseFieldContext";
import localResolvers from "../../../services/graphql/resolvers";
import API from "../../../services/rest/api";
import { sleep } from "../../../utils";
import { constructRoute, EXPENSE_FIELDS_EDIT } from "../../../utils/routes";
import ExpenseFieldsListItems from "../ExpenseFieldsListItems";

jest.mock("../../../services/rest/api");

API.uploadFieldListItemsFile = async () => {
  await sleep(500);
  return {
    fileID: "mocked-file-id",
  };
};

const expenseFieldMock = {
  ID: "86275fe1-4915-488a-ac5c-2a49565fd00f",
  connectorID: null,
  connectorTypeCode: null,
  createdDateTime: "2021-06-17T12:01:57.795Z",
  defaultValue: "1",
  description: null,
  isDeleted: false,
  isUserDefined: true,
  mappingRuleID: null,
  name: "111 NDA",
  property: "customFields.111Nda_86275fe1-4915-488a-ac5c-2a49565fd00f",
  uiType: "input-dropdown-list-search",
  updatedDateTime: "2021-06-17T12:01:57.795Z",
  useMultiSetMap: false,
  visibilityRules: null,
  __typename: "ExpenseField",
};
const initialRoute = constructRoute(EXPENSE_FIELDS_EDIT, {
  id: "86275fe1-4915-488a-ac5c-2a49565fd00f",
});

const mockERPConnectors = {};
const mockExpenseField = { actionsRef: null };

const TestComponent = () => (
  <MemoryRouter initialEntries={[initialRoute]}>
    <MockedProvider resolvers={localResolvers.resolvers}>
      <ERPConnectorsContext.Provider value={mockERPConnectors}>
        <ExpenseFieldContext.Provider value={mockExpenseField}>
          <Route path={EXPENSE_FIELDS_EDIT}>
            <ExpenseFieldsListItems
              key="list-search-ui-type"
              expenseField={expenseFieldMock}
              defaultValue={expenseFieldMock.defaultValue}
              onUpdateListItems={() => null}
              onSetDefaultValue={() => null}
            />
          </Route>
        </ExpenseFieldContext.Provider>
      </ERPConnectorsContext.Provider>
    </MockedProvider>
  </MemoryRouter>
);

describe("ExpenseFieldsListItems component", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should render without crashing", () => {
    const { getByText } = render(<TestComponent />);
    expect(getByText("List Items")).toBeInTheDocument();
  });

  it("should contain Import CSV btn, which should open the import popup with uploading logic", async () => {
    const { findByRole, getByText, getByTestId, findByText, queryByText } = render(
      <TestComponent />,
    );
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
    const filename = "ping.csv";
    const file = new File([JSON.stringify("ping")], filename, {
      type: "application/json",
    });
    const dropzone = getByTestId("csv-import-dropzone");
    await waitFor(() =>
      fireEvent.drop(dropzone, {
        target: { files: [file] },
      }),
    );
    expect(dropzone.files[0].name).toBe(filename);
    expect(dropzone.files.length).toEqual(1);
    await wait();
    // the second step appears
    expect(await findByText("Uploading")).toBeInTheDocument();
    await wait();
    // the third step appears
    expect(
      await findByText(
        "No errors were found with uploaded file. Click import to finalize and create new list items.",
      ),
    ).toBeInTheDocument();
    // should return to first step on click to X-btn
    const removeBtn = getByTestId("remove-file-btn");
    fireEvent.click(removeBtn);
    const firstStepTitle1 = getByText("Drop CSV file to upload");
    expect(firstStepTitle1).toBeInTheDocument();
    // Should close the popup on Cancel btn click
    const cancelBtn = getByTestId("cancel-csv-dialog-btn");
    fireEvent.click(cancelBtn);
    const modalTitle = queryByText("Import 111 NDA list");
    expect(modalTitle).not.toBeInTheDocument();
  });

  it("should render Show deactivated list items checkbox", async () => {
    const { getByRole } = render(<TestComponent />);
    const checkbox = getByRole("checkbox", {
      name: "Show deactivated list items",
    });
    expect(checkbox).toBeInTheDocument();
    expect(checkbox).not.toBeChecked();
  });
});
