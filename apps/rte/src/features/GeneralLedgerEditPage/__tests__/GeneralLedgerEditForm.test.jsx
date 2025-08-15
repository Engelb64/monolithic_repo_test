import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render } from "@testing-library/react";
import { createMemoryHistory } from "history";

import { Notifier } from "@core/ui-legacy";

import GeneralLedgerEditPage, { GET_PAGE_CONTEXT } from "..";
import localResolvers from "../../../services/graphql/resolvers";
import { GENERAL_LEDGER } from "../../../utils/routes";
import { UPDATE_GENERAL_LEDGER_ACCOUNT } from "../GeneralLedgerEditForm";

const generalLedgerMock = {
  ID: "1",
  name: "Amock",
  code: "111",
  isDeleted: false,
  externalID: null,
  connectorID: null,
  connectorTypeCode: null,
  __typename: "GeneralLedgerAccount",
};

const changedGeneralLedgerMock = {
  ...generalLedgerMock,
  name: "Bmock",
  code: "222",
};

const getPageContextMock = {
  request: {
    query: GET_PAGE_CONTEXT,
    variables: { glId: generalLedgerMock.ID },
  },
  result: {
    data: {
      generalLedgerAccount: generalLedgerMock,
    },
  },
};

const gqlSuccessMock = [
  {
    ...getPageContextMock,
  },
  {
    request: {
      query: UPDATE_GENERAL_LEDGER_ACCOUNT,
      variables: {
        id: changedGeneralLedgerMock.ID,
        input: {
          name: changedGeneralLedgerMock.name,
          code: changedGeneralLedgerMock.code,
          externalID: null,
          connectorID: null,
          connectorTypeCode: null,
        },
      },
    },
    result: {
      data: {
        updateGeneralLedgerAccount: {
          ...changedGeneralLedgerMock,
          name: changedGeneralLedgerMock.name,
          code: changedGeneralLedgerMock.code,
        },
      },
    },
  },
];

const gqlErrorMock = [
  {
    ...getPageContextMock,
  },
  {
    request: {
      query: UPDATE_GENERAL_LEDGER_ACCOUNT,
      variables: {
        id: changedGeneralLedgerMock.ID,
        input: {
          name: changedGeneralLedgerMock.name,
          code: changedGeneralLedgerMock.code,
          externalID: null,
        },
      },
    },
    error: new Error("aw shucks"),
  },
];

const TestComponent = ({ mocks, ...rest }) => (
  <MockedProvider mocks={mocks} addTypename resolvers={localResolvers.resolvers}>
    <>
      <GeneralLedgerEditPage match={{ params: { id: generalLedgerMock.ID } }} {...rest} />
      <Notifier />
    </>
  </MockedProvider>
);

describe("GeneralLedgerEditPage component", () => {
  it("should render without crashing", async () => {
    const { findByText } = render(<TestComponent mocks={gqlSuccessMock} />);
    expect(await findByText("Edit GL account")).toBeInTheDocument();
  });

  it("should render error page if context is not fetched", async () => {
    const { findByAltText } = render(<TestComponent mocks={[]} />);
    expect(await findByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should pre-populate form fields", async () => {
    const { findByLabelText } = render(<TestComponent mocks={gqlSuccessMock} />);
    const code = await findByLabelText("GL code");
    expect(code.value).toBe(generalLedgerMock.code);

    const name = await findByLabelText("GL name");
    expect(name.value).toBe(generalLedgerMock.name);
  });

  it("should validate fields", async () => {
    const { findByLabelText, getByText, getByTestId } = render(
      <TestComponent mocks={gqlSuccessMock} />,
    );
    const code = await findByLabelText("GL code");
    fireEvent.change(code, { target: { value: "" } });

    const name = await findByLabelText("GL name");
    fireEvent.change(name, { target: { value: "" } });

    const saveButton = getByTestId("update-gl-account-btn");
    fireEvent.submit(saveButton);

    expect(getByText("Please enter a GL code.")).toBeInTheDocument();
    expect(getByText("Please enter a GL name.")).toBeInTheDocument();
  });

  it("should update GL account", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { findByLabelText, findByText, getByTestId } = render(
      <TestComponent mocks={gqlSuccessMock} history={history} />,
    );
    const code = await findByLabelText("GL code");
    fireEvent.change(code, {
      target: { value: changedGeneralLedgerMock.code },
    });

    const name = await findByLabelText("GL name");
    fireEvent.change(name, {
      target: { value: changedGeneralLedgerMock.name },
    });

    const saveButton = getByTestId("update-gl-account-btn");
    fireEvent.submit(saveButton);
    expect(saveButton).toHaveClass("ant-btn-loading");
    const notifier = await findByText(/successfully/i);
    expect(notifier).toBeInTheDocument();
    expect(history.replace).toHaveBeenCalledWith(GENERAL_LEDGER);
  });

  it("should render error if update fails", async () => {
    const { findByLabelText, findByText, findByTestId } = render(
      <TestComponent mocks={gqlErrorMock} />,
    );
    const code = await findByLabelText("GL code");
    fireEvent.change(code, {
      target: { value: changedGeneralLedgerMock.code },
    });

    const name = await findByLabelText("GL name");
    fireEvent.change(name, {
      target: { value: changedGeneralLedgerMock.name },
    });

    const saveButton = await findByTestId("update-gl-account-btn");
    fireEvent.submit(saveButton);
    expect(saveButton).toHaveClass("ant-btn-loading");
    expect(await findByText(/failed/i)).toBeInTheDocument();
  });

  it("should redirect to the previous page if the Cancel button is clicked", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { findByTestId } = render(<TestComponent mocks={gqlSuccessMock} history={history} />);
    const cancel = await findByTestId("cancel-btn");
    fireEvent.click(cancel);
    expect(history.replace).toHaveBeenCalledWith(GENERAL_LEDGER);
  });

  it("should redirect to the previous page if the breadcrumb link is clicked", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "replace");
    const { findByText } = render(<TestComponent mocks={gqlSuccessMock} history={history} />);
    const breadcrumb = await findByText("General Ledger Accounts");
    fireEvent.click(breadcrumb);
    expect(history.replace).toHaveBeenCalledWith(GENERAL_LEDGER);
  });
});
