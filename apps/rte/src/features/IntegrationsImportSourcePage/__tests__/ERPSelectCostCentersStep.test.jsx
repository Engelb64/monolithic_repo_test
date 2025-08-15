import { fireEvent, render } from "@testing-library/react";

import ERPSelectCostCentersStep from "../ERPCostCentersImport/ERPSelectCostCentersStep";
import { connectorMock } from "./mocks";

const costCentersMock = [
  {
    ID: "1",
    name: "Root",
    externalID: null,
    __typename: "CostCenter",
  },
  {
    ID: "2",
    name: "Transportation",
    parentID: 1,
    __typename: "ERPCostCenter",
  },
  {
    ID: "3",
    name: "Airfair",
    parentID: "2",
    __typename: "ERPCostCenter",
  },
  {
    ID: "4",
    name: "Meal",
    parentID: "3",
    __typename: "ERPCostCenter",
  },
  {
    ID: "5",
    name: "Bus",
    parentID: "2",
    __typename: "ERPCostCenter",
  },
];

const costCenterSource = { plural: "classes", singular: "class" };

const TestComponent = (props) => <ERPSelectCostCentersStep {...props} />;

describe("ERPSelectAccountsStep component", () => {
  it("should render list of cost centers", () => {
    const { getAllByTestId } = render(
      <TestComponent
        connector={connectorMock}
        costCenterSource={costCenterSource}
        costCenters={costCentersMock}
      />,
    );

    const ccs = getAllByTestId("cost-center-name-cell");
    expect(ccs.length).toBe(costCentersMock.length);
  });

  it("should select all parents if a child CC is selected", () => {
    const { getAllByRole } = render(
      <TestComponent
        connector={connectorMock}
        costCenters={costCentersMock}
        costCenterSource={costCenterSource}
      />,
    );
    let checkboxes = getAllByRole("checkbox");
    fireEvent.click(checkboxes[0]); // Deselect all
    fireEvent.click(checkboxes[4]);
    checkboxes = getAllByRole("checkbox");
    expect(checkboxes[1]).toBeChecked();
    expect(checkboxes[2]).toBeChecked();
    expect(checkboxes[3]).toBeChecked();
    expect(checkboxes[4]).toBeChecked();
    expect(checkboxes[5]).not.toBeChecked();
  });

  it("should select all children if a parent CC is selected", () => {
    const { getAllByRole } = render(
      <TestComponent
        connector={connectorMock}
        costCenters={costCentersMock}
        costCenterSource={costCenterSource}
      />,
    );
    let checkboxes = getAllByRole("checkbox");
    fireEvent.click(checkboxes[0]); // Deselect all
    fireEvent.click(checkboxes[2]);
    checkboxes = getAllByRole("checkbox");
    expect(checkboxes[2]).toBeChecked();
    expect(checkboxes[3]).toBeChecked();
    expect(checkboxes[4]).toBeChecked();
  });

  it("should select all cost centers by default", () => {
    const { getAllByRole } = render(
      <TestComponent
        connector={connectorMock}
        costCenters={costCentersMock}
        costCenterSource={costCenterSource}
      />,
    );
    const checkboxes = getAllByRole("checkbox");
    checkboxes.filter((cbx) => !cbx.disabled).forEach((cbx) => expect(cbx).toBeChecked());
  });

  it("should not allow selection for a synced cost center", () => {
    costCentersMock.push({
      ID: "40",
      name: "Meal",
      externalID: "4",
      isSynced: true,
      parentID: "1",
      __typename: "CostCenter",
    });
    const { getAllByRole } = render(
      <TestComponent
        connector={connectorMock}
        costCenters={costCentersMock}
        costCenterSource={costCenterSource}
      />,
    );
    const checkboxes = getAllByRole("checkbox");
    expect(checkboxes[6]).toBeDisabled();
  });
});
