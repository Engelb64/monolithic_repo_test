import { render } from "@testing-library/react";

import ExpenseBulkUnarchiveStatusLine from "../ExpenseBulkUnarchiveStatusLine";

const allSelectedMock = {
  selectedRowKeys: [
    "470cb306-5a30-44dd-9c0a-d8644b9df6a3",
    "7f3be3e8-778f-4a32-beaa-61c020167d28",
    "958df55a-99bf-4c5c-9e14-9e3e8120c6d9",
    "d4ad034b-9245-4643-8f8f-b2e7a0b0c5f9",
    "e3a08cdf-c0e7-4cc4-9029-04cb7a037183",
  ],
  pageSize: 3,
  filter: "",
  totalItems: 5,

  selectedExpensesOnCurrentPage: [
    { ID: "470cb306-5a30-44dd-9c0a-d8644b9df6a3" },
    { ID: "7f3be3e8-778f-4a32-beaa-61c020167d28" },
    { ID: "958df55a-99bf-4c5c-9e14-9e3e8120c6d9" },
  ],
};

const allSelectedOnCurrentPageMock = {
  selectedRowKeys: [
    "470cb306-5a30-44dd-9c0a-d8644b9df6a3",
    "7f3be3e8-778f-4a32-beaa-61c020167d28",
    "958df55a-99bf-4c5c-9e14-9e3e8120c6d9",
  ],
  pageSize: 3,
  filter: "",
  totalItems: 5,

  selectedExpensesOnCurrentPage: [
    { ID: "470cb306-5a30-44dd-9c0a-d8644b9df6a3" },
    { ID: "7f3be3e8-778f-4a32-beaa-61c020167d28" },
    { ID: "958df55a-99bf-4c5c-9e14-9e3e8120c6d9" },
  ],
};

const someDeselectAfterSelectAllMock = {
  selectedRowKeys: [
    "7f3be3e8-778f-4a32-beaa-61c020167d28",
    "958df55a-99bf-4c5c-9e14-9e3e8120c6d9",
    "d4ad034b-9245-4643-8f8f-b2e7a0b0c5f9",
    "e3a08cdf-c0e7-4cc4-9029-04cb7a037183",
  ],
  pageSize: 3,
  filter: "",
  totalItems: 5,

  selectedExpensesOnCurrentPage: [
    { ID: "7f3be3e8-778f-4a32-beaa-61c020167d28" },
    { ID: "958df55a-99bf-4c5c-9e14-9e3e8120c6d9" },
  ],
};

describe("ExpenseBulkUnarchiveStatusLine component", () => {
  it("should check labels when ALL expenses are selected", async () => {
    const { getByText } = render(<ExpenseBulkUnarchiveStatusLine {...allSelectedMock} />);

    expect(getByText(/All.*5.*expenses that match this criteria are selected/)).toBeInTheDocument();
    expect(getByText("Clear selection")).toBeInTheDocument();
  });

  it("should check labels when ALL expenses ON THE PAGE are selected", async () => {
    const { getByText } = render(
      <ExpenseBulkUnarchiveStatusLine {...allSelectedOnCurrentPageMock} />,
    );
    expect(getByText(/All.*3.*expenses on this page are selected/)).toBeInTheDocument();
    expect(getByText(/Select all.*5.*expenses that match this criteria/)).toBeInTheDocument();
  });

  it("should check labels when SOME expenses are DESELECTED ON PAGE AFTER SELECT ALL", async () => {
    const { getByText } = render(
      <ExpenseBulkUnarchiveStatusLine {...someDeselectAfterSelectAllMock} />,
    );
    expect(getByText(/2.*expenses on this page are selected/)).toBeInTheDocument();
    expect(getByText(/Select all.*5.*expenses that match this criteria/)).toBeInTheDocument();
  });
});
