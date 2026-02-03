import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import { Switch, type SwitchProps } from "./index";

const renderSwitch = (props: SwitchProps) => {
  render(<Switch {...props} />);
};

describe("Switch Component", () => {
  afterEach(cleanup);

  it("renders with default props", () => {
    renderSwitch({});
    const switchElement = screen.getByRole("switch");
    expect(switchElement).toBeInTheDocument();
    expect(switchElement).toHaveClass("h-5 w-9");
  });

  it("renders with a custom size", () => {
    renderSwitch({ size: "large" });
    const switchElement = screen.getByRole("switch");
    expect(switchElement).toBeInTheDocument();
    expect(switchElement).toHaveClass("h-6 w-11");
  });

  it("renders with a label on the left", () => {
    renderSwitch({ label: "Label", labelPosition: "left" });
    const switchElement = screen.getByRole("switch");
    const labelElement = screen.getByText("Label");
    expect(labelElement).toBeInTheDocument();
    expect(labelElement).toHaveClass("mr-2");
    expect(labelElement.nextSibling).toEqual(switchElement);
  });

  it("renders with a label on the right", () => {
    renderSwitch({ label: "Label", labelPosition: "right" });
    const switchElement = screen.getByRole("switch");
    const labelElement = screen.getByText("Label");
    expect(labelElement).toBeInTheDocument();
    expect(labelElement).toHaveClass("ml-2");
    expect(labelElement.previousSibling).toEqual(switchElement);
  });

  it("renders without a label", () => {
    renderSwitch({});
    const switchElement = screen.getByRole("switch");
    expect(switchElement).toBeInTheDocument();
    expect(switchElement.parentElement).not.toContainHTML("mr-2");
    expect(switchElement.parentElement).not.toContainHTML("ml-2");
  });

  it("toggles state on click", () => {
    renderSwitch({});
    const switchElement = screen.getByRole("switch");
    expect(switchElement).toHaveAttribute("aria-checked", "false");
    fireEvent.click(switchElement);
    expect(switchElement).toHaveAttribute("aria-checked", "true");
  });

  it("renders in disabled state", () => {
    renderSwitch({ disabled: true });
    const switchElement = screen.getByRole("switch");
    expect(switchElement).toBeDisabled();
  });

  it("calls onCheckedChange when toggled", () => {
    const handleCheckedChange = vi.fn();
    renderSwitch({ onCheckedChange: handleCheckedChange });
    const switchElement = screen.getByRole("switch");
    fireEvent.click(switchElement);
    expect(handleCheckedChange).toHaveBeenCalledWith(true);
    fireEvent.click(switchElement);
    expect(handleCheckedChange).toHaveBeenCalledWith(false);
  });
});
