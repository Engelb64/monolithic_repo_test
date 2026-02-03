import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import "@testing-library/jest-dom";

import { Separator } from "./index";

describe("Separator Component", () => {
  it("renders the Separator component with default props", () => {
    render(<Separator data-testid="separator" />);
    const separator = screen.getByTestId("separator");
    expect(separator).toBeInTheDocument();
  });

  it("renders the Separator with vertical orientation", () => {
    render(<Separator orientation="vertical" data-testid="separator" />);
    const separator = screen.getByTestId("separator");
    expect(separator).toHaveClass("h-full w-[1px]");
    expect(separator).toHaveAttribute("aria-orientation", "vertical");
  });

  it("applies a custom color class", () => {
    render(<Separator color="red-500" data-testid="separator" />);
    const separator = screen.getByTestId("separator");
    expect(separator).toHaveClass("bg-red-500");
  });

  it("applies custom className", () => {
    render(<Separator className="custom-class" data-testid="separator" />);
    const separator = screen.getByTestId("separator");
    expect(separator).toHaveClass("custom-class");
  });

  it("does not render as decorative by default", () => {
    render(<Separator data-testid="separator" />);
    const separator = screen.getByTestId("separator");
    expect(separator).not.toHaveAttribute("aria-hidden");
  });
});
