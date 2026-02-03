import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import { Checkbox } from "./index";

beforeAll(() => {
  if (!document.getSelection) {
    Object.defineProperty(document, "getSelection", {
      value: () => ({
        removeAllRanges: vi.fn(),
        addRange: vi.fn(),
      }),
    });
  }
});

describe("Checkbox Component", () => {
  afterEach(cleanup);

  it("renders with a label", () => {
    render(<Checkbox label="Test Label" />);
    const label = screen.getByText("Test Label");
    expect(label).toBeInTheDocument();
  });

  it("renders without a label", () => {
    render(<Checkbox />);
    const label = screen.queryByText("Test Label");
    expect(label).not.toBeInTheDocument();
  });

  it("applies custom className", () => {
    render(<Checkbox className="custom-class" />);
    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).toHaveClass("custom-class");
  });

  it("renders as disabled when the disabled prop is true", () => {
    render(<Checkbox disabled label="Disabled Checkbox" />);
    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).toBeDisabled();
    const label = screen.getByText("Disabled Checkbox");
    expect(label).toHaveClass("peer-disabled:cursor-not-allowed");
  });

  it("handles the checked state", async () => {
    const user = userEvent.setup();
    render(<Checkbox label="Check me" />);
    const checkbox = screen.getByRole("checkbox");

    expect(checkbox).not.toBeChecked();
    await user.click(checkbox);
    expect(checkbox).toBeChecked();
  });

  it("handles the indeterminate state", async () => {
    render(<Checkbox label="Indeterminate Test" data-state="indeterminate" />);
    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).toHaveAttribute("data-state", "indeterminate");
  });

  it("calls onCheckedChange when clicked", async () => {
    const onCheckedChangeMock = vi.fn();
    const user = userEvent.setup();

    render(<Checkbox label="Click me" onCheckedChange={onCheckedChangeMock} />);
    const checkbox = screen.getByRole("checkbox");

    await user.click(checkbox);
    expect(onCheckedChangeMock).toHaveBeenCalledWith(true);

    await user.click(checkbox);
    expect(onCheckedChangeMock).toHaveBeenCalledWith(false);
  });

  it("renders the correct indicator for the checked state", async () => {
    const user = userEvent.setup();
    render(<Checkbox label="Indicator Test" />);
    const checkbox = screen.getByRole("checkbox");
    const checkIcon = screen.queryByTestId("check-icon");
    const minusIcon = screen.queryByTestId("minus-icon");
    expect(checkIcon).not.toBeInTheDocument();
    expect(minusIcon).not.toBeInTheDocument();
    await user.click(checkbox);
    expect(checkbox).toHaveAttribute("data-state", "checked");
  });
});
