import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import "@testing-library/jest-dom";

import { Skeleton } from "./index";

describe("Skeleton Component", () => {
  it("renders without crashing", () => {
    render(<Skeleton />);
    const skeleton = screen.getByTestId("skeleton");
    expect(skeleton).toBeInTheDocument();
  });

  it("applies default classes", () => {
    render(<Skeleton />);
    const skeleton = screen.getByTestId("skeleton");
    expect(skeleton).toHaveClass("animate-pulse rounded-md bg-neutrals-300");
  });

  it("applies custom classes when provided", () => {
    render(<Skeleton className="custom-class" />);
    const skeleton = screen.getByTestId("skeleton");
    expect(skeleton).toHaveClass("custom-class");
  });

  it("allows additional HTML attributes", () => {
    render(<Skeleton id="test-id" data-testid="skeleton" />);
    const skeleton = screen.getByTestId("skeleton");
    expect(skeleton).toHaveAttribute("id", "test-id");
  });

  it("merges default and custom classes correctly", () => {
    render(<Skeleton className="custom-class" />);
    const skeleton = screen.getByTestId("skeleton");
    expect(skeleton).toHaveClass("animate-pulse", "rounded-md", "bg-neutrals-300", "custom-class");
  });
});
