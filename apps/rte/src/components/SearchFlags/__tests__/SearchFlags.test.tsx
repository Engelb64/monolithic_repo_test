import { render, screen } from "@testing-library/react";

import SearchFlags, { nullState } from "..";

const TestComponent = ({ filters = nullState }: { filters?: Record<string, boolean | null> }) => (
  <SearchFlags
    containerID="id"
    defaultValue={filters}
    onChange={() => {}}
    showIndirectReimbursementsFilter
    showDirectReimbursementsFilter
  />
);

describe("SearchFlags component", () => {
  it("should render count of selected flags", async () => {
    const defaultFilters = {
      ...nullState,
      Reimbursable: true,
      overdue: true,
    };
    render(<TestComponent filters={defaultFilters} />);

    expect(screen.getByPlaceholderText("Flags")).toHaveValue("Flags (2)");
  });
});
