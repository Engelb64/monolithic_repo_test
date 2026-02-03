import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "@testing-library/jest-dom";

import { Label } from "./index";

describe("Label Component", () => {
  afterEach(cleanup);

  it("renders correctly with default props", () => {
    render(<Label>Label Text</Label>);
    const label = screen.getByText("Label Text");

    expect(label).toBeInTheDocument();
    expect(label).toHaveClass("text-sm font-bold text-primary-600");
  });

  it("applies custom className", () => {
    render(<Label className="custom-class">Label Text</Label>);
    const label = screen.getByText("Label Text");

    expect(label).toBeInTheDocument();
    expect(label).toHaveClass("custom-class");
  });

  it("is accessible with correct label for input", () => {
    render(
      <>
        <Label htmlFor="input-id">Label Text</Label>
        <input id="input-id" />
      </>,
    );

    const label = screen.getByText("Label Text");
    const input = screen.getByRole("textbox");

    expect(label).toHaveAttribute("for", "input-id");
    expect(input).toHaveAttribute("id", "input-id");
  });

  it("renders with the correct default styles", () => {
    render(<Label>Label Text</Label>);
    const label = screen.getByText("Label Text");
    expect(label).toHaveClass("mb-2 inline-block text-sm font-bold text-primary-600");
  });
});
