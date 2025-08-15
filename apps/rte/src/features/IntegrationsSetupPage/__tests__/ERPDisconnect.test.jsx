import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render } from "@testing-library/react";
import { MemoryStorage } from "local-storage-fallback";

import { ERP_TYPE_CODE } from "../../../utils/erp";
import ERPDisconnect from "../ERPDisconnect";

const Storage = new MemoryStorage();
jest.doMock("../../../utils/storage", () => Storage);

const connectorMock = {
  ID: "1",
  authorizationURL: "",
  connected: true,
  configured: true,
  name: "Quickbooks Online",
  shortName: "Quickbooks",
  type: ERP_TYPE_CODE.quickbooks,
};

const TestComponent = ({ connector = connectorMock, ...rest }) => (
  <MockedProvider mocks={[]}>
    <ERPDisconnect connector={connector} {...rest} />
  </MockedProvider>
);

describe("IntegrationsSetupPage component", () => {
  it("should render without crashing", async () => {
    const { getAllByText } = render(<TestComponent />);

    expect(getAllByText("Disconnect")[0]).toBeInTheDocument();
  });

  it("should show disconnect modal", async () => {
    const { getByText, getByTestId } = render(<TestComponent />);
    const disconnectBtn = getByTestId("disconnect-btn");
    expect(disconnectBtn).toBeInTheDocument();
    fireEvent.click(disconnectBtn);

    expect(getByText(/Are you sure that you want to disconnect/)).toBeInTheDocument();
  });

  it("should hide disconnect modal", async () => {
    const { getByText, queryByText, getByTestId } = render(<TestComponent />);
    const disconnectBtn = getByTestId("disconnect-btn");
    expect(disconnectBtn).toBeInTheDocument();
    fireEvent.click(disconnectBtn);
    const backBtn = getByText("Back");
    expect(backBtn).toBeInTheDocument();
    fireEvent.click(backBtn);
    expect(queryByText(/Are you sure that you want to disconnect/)).not.toBeInTheDocument();
  });
});
