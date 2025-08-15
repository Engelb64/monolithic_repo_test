import { fireEvent, render, wait, waitFor, within } from "@testing-library/react";

import ERPSelectAccountsStep from "../ERPAccountsImport/ERPSelectAccountsStep";
import { connectorMock, erpAccountsMock } from "./mocks";

const TestComponent = (props) => <ERPSelectAccountsStep {...props} />;

describe("ERPSelectAccountsStep component", () => {
  it("should render list of accounts", () => {
    const { getAllByTestId } = render(
      <TestComponent connector={connectorMock} accounts={erpAccountsMock} />,
    );

    const ccs = getAllByTestId("account-name-cell");
    expect(ccs.length).toBe(erpAccountsMock.length);
  });

  it("should show all accounts when show all checkbox is clicked", async () => {
    const { getAllByRole, getAllByTestId } = render(
      <TestComponent connector={connectorMock} accounts={erpAccountsMock} />,
    );
    await wait();
    const checkboxes = getAllByRole("checkbox");
    fireEvent.click(checkboxes[0]);

    const categories = getAllByTestId("account-name-cell");
    expect(categories.length).toBe(erpAccountsMock.length);
  });

  it("should display account sorted ascending by default", async () => {
    const { getAllByTestId } = render(
      <TestComponent connector={connectorMock} accounts={erpAccountsMock} />,
    );
    await wait();
    const accounts = getAllByTestId("account-name-cell");
    accounts.forEach((nameNode, index) => {
      expect(nameNode).toHaveTextContent(erpAccountsMock[index].name);
    });
  });

  it("should display categories sorted descending", async () => {
    const { getAllByTestId, getByTestId } = render(
      <TestComponent connector={connectorMock} accounts={erpAccountsMock} />,
    );
    await wait();
    const { getByText } = within(getByTestId("erp-import-accounts-table"));
    const col = getByText("Account name (ERP)");
    fireEvent.click(col);
    await waitFor(() => {
      const accounts = getAllByTestId("account-name-cell");
      accounts.forEach((nameNode, index) => {
        expect(nameNode).toHaveTextContent(
          erpAccountsMock[erpAccountsMock.length - index - 1].name,
        );
      });
    });
  });
});
