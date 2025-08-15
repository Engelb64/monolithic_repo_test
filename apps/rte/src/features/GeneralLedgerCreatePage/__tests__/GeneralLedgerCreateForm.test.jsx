import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import { createMemoryHistory } from "history";

import { Notifier } from "@core/ui-legacy";

import GeneralLedgerCreatePage from "..";
import localResolvers from "../../../services/graphql/resolvers";
import * as Routes from "../../../utils/routes";
import { CREATE_GENERAL_LEDGER_ACCOUNT } from "../GeneralLedgerCreateForm";

const mockCache = new InMemoryCache();

const createGeneralLedgerAccount = {
  ID: "1",
  code: "111",
  name: "GL test",
  isDeleted: false,
  __typename: "GeneralLedgerAccount",
};

const gqlSuccessMock = [
  {
    request: {
      query: CREATE_GENERAL_LEDGER_ACCOUNT,
      variables: {
        input: {
          name: createGeneralLedgerAccount.name,
          code: createGeneralLedgerAccount.code,
        },
      },
    },
    result: { data: { createGeneralLedgerAccount } },
  },
];

const gqlErrorMock = [
  {
    request: {
      query: CREATE_GENERAL_LEDGER_ACCOUNT,
      variables: {
        input: {
          name: createGeneralLedgerAccount.name,
          code: createGeneralLedgerAccount.code,
        },
      },
    },
    error: new Error("Error creating GL"),
  },
];

const gqlErrorMsgGMock = [
  {
    request: {
      query: CREATE_GENERAL_LEDGER_ACCOUNT,
      variables: {
        input: {
          name: createGeneralLedgerAccount.name,
          code: createGeneralLedgerAccount.code,
        },
      },
    },
    error: {
      message:
        "GraphQL error: Invalid request. The specified General Ledger account already exists",
    },
  },
];

const TestComponent = ({ mocks, ...rest }) => (
  <MockedProvider cache={mockCache} mocks={mocks} resolvers={localResolvers.resolvers}>
    <>
      <GeneralLedgerCreatePage {...rest} />
      <Notifier />
    </>
  </MockedProvider>
);

describe("GeneralLedgerCreatePage component", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should display the page without crashing", async () => {
    const { findByText } = render(<TestComponent mocks={gqlSuccessMock} />);
    expect(await findByText("Add new GL account")).toBeInTheDocument();
  });

  it("should display a form", async () => {
    const { getByLabelText, getByTestId } = render(<TestComponent mocks={gqlSuccessMock} />);
    await wait();
    const code = getByLabelText("GL code");
    const name = getByLabelText("GL name");
    const submit = getByTestId("create-new-gl-account-btn");
    const cancel = getByTestId("cancel-btn");

    expect(code).toBeInTheDocument();
    expect(name).toBeInTheDocument();
    expect(submit).toBeInTheDocument();
    expect(cancel).toBeInTheDocument();
  });

  it("should validate required form fields with missing input", async () => {
    const { getByLabelText, getByTestId, getByText } = render(
      <TestComponent mocks={gqlSuccessMock} />,
    );
    await wait();
    const code = getByLabelText("GL code");
    expect(code.value).toBe("");

    const name = getByLabelText("GL name");
    expect(name.value).toBe("");

    await wait();
    const saveBtn = getByTestId("create-new-gl-account-btn");
    fireEvent.submit(saveBtn);
    expect(getByText("Please enter a GL code.")).toBeInTheDocument();
    expect(getByText("Please enter a GL name.")).toBeInTheDocument();
  });

  it("should display an error message when failing to create an expense type", async () => {
    const { getByLabelText, getByTestId, getByText } = render(
      <TestComponent mocks={gqlErrorMock} />,
    );
    await wait();

    const code = getByLabelText("GL code");
    fireEvent.change(code, {
      target: { value: createGeneralLedgerAccount.code },
    });
    expect(code.value).toBe(createGeneralLedgerAccount.code);

    const name = getByLabelText("GL name");
    fireEvent.change(name, {
      target: { value: createGeneralLedgerAccount.name },
    });
    expect(name.value).toBe(createGeneralLedgerAccount.name);

    const saveBtn = getByTestId("create-new-gl-account-btn");
    fireEvent.submit(saveBtn);

    expect(saveBtn).toHaveClass("ant-btn-loading");

    await wait();
    const notifier = getByText(/failed/i);
    expect(notifier).toBeInTheDocument();
  });

  it("should create GL successfully", async () => {
    mockCache.readQuery = jest.fn();
    mockCache.writeQuery = jest.fn();
    mockCache.readQuery.mockReturnValueOnce({ generalLedgerAccounts: [] });

    const history = createMemoryHistory();
    jest.spyOn(history, "replace");

    const { getByLabelText, getByTestId, getByText } = render(
      <TestComponent mocks={gqlSuccessMock} history={history} />,
    );

    await wait();
    const code = getByLabelText("GL code");
    fireEvent.change(code, {
      target: { value: createGeneralLedgerAccount.code },
    });
    expect(code.value).toBe(createGeneralLedgerAccount.code);

    const name = getByLabelText("GL name");
    fireEvent.change(name, {
      target: { value: createGeneralLedgerAccount.name },
    });
    expect(name.value).toBe(createGeneralLedgerAccount.name);

    const saveButton = getByTestId("create-new-gl-account-btn");
    fireEvent.submit(saveButton);
    expect(saveButton).toHaveClass("ant-btn-loading");

    await wait();
    expect(history.replace).toHaveBeenCalledWith(Routes.GENERAL_LEDGER);
    expect(getByText(/successfully/i)).toBeInTheDocument();
  });

  it("should redirect to previous page if the breadcrumb link is clicked", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { getByText } = render(<TestComponent mocks={gqlSuccessMock} history={history} />);

    await wait();
    const breadcrumb = getByText("General Ledger Accounts");
    fireEvent.click(breadcrumb);
    expect(history.replace).toHaveBeenCalledWith(Routes.GENERAL_LEDGER);
  });

  it("should redirect to previous page if the Cancel button is clicked", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { getByTestId } = render(<TestComponent mocks={gqlSuccessMock} history={history} />);

    await wait();
    const cancel = getByTestId("cancel-btn");
    fireEvent.click(cancel);
    expect(history.replace).toHaveBeenCalledWith(Routes.GENERAL_LEDGER);
  });

  it('should render error "GL account already exists" if update fails', async () => {
    const { getByLabelText, getByTestId, getByText } = render(
      <TestComponent mocks={gqlErrorMsgGMock} validationError="GL account already exists" />,
    );
    await wait();

    const code = getByLabelText("GL code");
    fireEvent.change(code, {
      target: { value: createGeneralLedgerAccount.code },
    });
    expect(code.value).toBe(createGeneralLedgerAccount.code);

    const name = getByLabelText("GL name");
    fireEvent.change(name, {
      target: { value: createGeneralLedgerAccount.name },
    });
    expect(name.value).toBe(createGeneralLedgerAccount.name);

    const saveBtn = getByTestId("create-new-gl-account-btn");
    fireEvent.submit(saveBtn);

    expect(saveBtn).toHaveClass("ant-btn-loading");

    await wait();
    expect(getByText(/already exists/i)).toBeInTheDocument();
  });
});
