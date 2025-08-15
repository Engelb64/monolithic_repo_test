import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render } from "@testing-library/react";

import ERPConnectorsContext from "../../../common/contexts/ERPConnectorsContext";
import ExpenseSyncStatus from "../ExpenseSyncStatus";

const TestComponent = (props) => (
  <MockedProvider mocks={[]}>
    <ERPConnectorsContext.Provider value={{}}>
      <ExpenseSyncStatus {...props} />
    </ERPConnectorsContext.Provider>
  </MockedProvider>
);

describe("ExpenseSyncStatus component", () => {
  it("should display an expense sync status tag without crashing", () => {
    const { getByText } = render(
      <TestComponent
        exportStatus={{
          errors: [],
          status: "success",
        }}
        withSplits={false}
      />,
    );

    expect(getByText("Synced")).toBeInTheDocument();
  });

  it("should display an expense sync error tag if an expense did not sync", () => {
    const { getByText } = render(
      <TestComponent
        exportStatus={{
          errors: ["Error message"],
          status: "error",
        }}
        withSplits={false}
      />,
    );
    expect(getByText("Sync Error")).toBeInTheDocument();
  });

  it("should display a tooltip message when the user hovers on the tag with Sync Error", async () => {
    const errorMessage = "Error message";
    const { findByText } = render(
      <TestComponent
        exportStatus={{
          errors: [errorMessage],
          status: "error",
        }}
        withSplits={false}
      />,
    );
    const syncErrorTag = await findByText("Sync Error");
    expect(syncErrorTag).toBeInTheDocument();
    fireEvent.mouseEnter(syncErrorTag);
    const tooltipText = await findByText(errorMessage);
    expect(tooltipText).toBeInTheDocument();
  });

  it("should display a generic tooltip message when the user hovers on tag with sync error but no errors", async () => {
    const { findByText } = render(
      <TestComponent
        exportStatus={{
          errors: [],
          status: "error",
        }}
        withSplits={false}
      />,
    );
    const syncErrorTag = await findByText("Sync Error");
    expect(syncErrorTag).toBeInTheDocument();
    fireEvent.mouseEnter(syncErrorTag);
    const tooltipText = await findByText(
      /Oh no! Something went wrong and this expense has not been synced with/i,
    );
    expect(tooltipText).toBeInTheDocument();
  });

  it("should display a tooltip message when the user hovers on the tag with Sync Error on an expense with splits", async () => {
    const { findByText } = render(
      <TestComponent
        exportStatus={{
          errors: ["Error message"],
          status: "error",
        }}
        withSplits
      />,
    );
    const syncErrorTag = await findByText("Sync Error");
    expect(syncErrorTag).toBeInTheDocument();
    fireEvent.mouseEnter(syncErrorTag);
    const tooltipText = await findByText(
      /Oh no! Something went wrong and one or more of these splits were not synced with/i,
    );
    expect(tooltipText).toBeInTheDocument();
  });
});
