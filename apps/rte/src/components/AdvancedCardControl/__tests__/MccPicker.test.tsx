import { fireEvent, render, waitFor } from "@testing-library/react";

import { getMCCGroups } from "@core/card-templates-sdk";
import { CardBehavior } from "@core/cards-sdk";
import type { MCCGroup } from "@core/merchants-sdk";

import { MccPicker } from "../MccPicker/index";

jest.mock("../../Toast", () => ({
  showSuccessToast: jest.fn(),
}));

describe("MccPicker", () => {
  const closeModalMock = jest.fn();
  const createRuleMock = jest.fn();

  const mccGroupsMock: MCCGroup[] = getMCCGroups();

  const renderComponent = (props?: Partial<React.ComponentProps<typeof MccPicker>>) =>
    render(
      <MccPicker
        open
        closeModal={closeModalMock}
        cardBehavior={CardBehavior.customCycle}
        frequency="monthly"
        mccGroups={mccGroupsMock}
        merchantRules={{ enabled: true, limit: [] }}
        {...props}
      />,
    );

  it("should not render when open=false", () => {
    const { queryByText } = renderComponent({ open: false });
    expect(queryByText("Add Merchant Rule")).not.toBeInTheDocument();
  });

  it("should render when open=true", () => {
    const { getByText } = renderComponent({ open: true });
    expect(getByText("Add Merchant Rule")).toBeInTheDocument();
  });

  it("should select an MCC group and move it to the right column", () => {
    const { getAllByTestId } = renderComponent({
      mccGroups: mccGroupsMock,
    });
    fireEvent.click(getAllByTestId("select-group")[0]!);
    const rightColumn = document.querySelector("[data-testid='right-column']");
    expect(rightColumn?.textContent).toContain("Fuel and Service Stations");
  });

  it("should select a single MCC and move it to the right column", () => {
    const { getAllByTestId } = renderComponent({
      mccGroups: mccGroupsMock,
    });
    fireEvent.click(getAllByTestId("expand-group")[0]!);
    fireEvent.click(getAllByTestId("select-mcc")[0]!);
    const rightColumn = document.querySelector("[data-testid='right-column']");
    expect(rightColumn?.textContent).toContain("sMarinas, Marine Service/Supplies");
  });

  it("should create a new rule when 'Create rule' is clicked and no rule prop is passed", async () => {
    const { getByText, getByRole } = renderComponent({
      mccGroups: mccGroupsMock,
      createRule: createRuleMock,
    });
    fireEvent.change(getByRole("combobox"), { target: { value: "spendingLimit" } });
    fireEvent.click(getByText("Create rule"));
    await waitFor(() => expect(createRuleMock).toHaveBeenCalled());
    expect(closeModalMock).toHaveBeenCalled();
  });

  it("should filter MCCs based on search", () => {
    const { getByPlaceholderText, queryByText, getAllByTestId } = renderComponent({
      mccGroups: mccGroupsMock,
    });
    fireEvent.click(getAllByTestId("expand-group")[0]!);
    fireEvent.change(getByPlaceholderText("Search merchant categories"), {
      target: { value: "Agricultural Cooperatives" },
    });
    expect(queryByText("Agricultural Cooperatives")).toBeInTheDocument();
    expect(queryByText("Marinas, Marine Service/Supplies")).not.toBeInTheDocument();
  });
});
