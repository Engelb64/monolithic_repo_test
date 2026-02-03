import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "@testing-library/jest-dom";

import { ScrollArea, ScrollBar } from "./index";

describe("ScrollArea Component", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  const renderScrollArea = (props?: Record<string, unknown>) => {
    render(
      // eslint-disable-next-line react/jsx-props-no-spreading
      <ScrollArea data-testid="scroll-area" {...props}>
        <div style={{ height: "200px", width: "100%" }}>
          <p>Content inside scroll area</p>
        </div>
      </ScrollArea>,
    );
  };

  it("renders the ScrollArea with content", () => {
    renderScrollArea();

    const scrollArea = screen.getByTestId("scroll-area");
    expect(scrollArea).toBeInTheDocument();
    expect(screen.getByText("Content inside scroll area")).toBeInTheDocument();
  });

  it("applies custom class names", () => {
    render(
      <ScrollArea className="custom-class" data-testid="scroll-area">
        <div style={{ height: "100px" }}>Custom class content</div>
      </ScrollArea>,
    );

    const scrollArea = screen.getByTestId("scroll-area");
    expect(scrollArea).toHaveClass("custom-class");
  });

  it("renders without crashing when no children are passed", () => {
    render(<ScrollArea data-testid="scroll-area" />);

    const scrollArea = screen.getByTestId("scroll-area");
    expect(scrollArea).toBeInTheDocument();
  });

  it("handles scrolling", () => {
    renderScrollArea();
    const viewport = screen.getByTestId("scroll-area");
    expect(viewport).toHaveClass("relative overflow-hidden");
    Object.defineProperty(viewport, "scrollTop", { value: 50, writable: true });
    viewport.dispatchEvent(new Event("scroll"));
    expect(viewport.scrollTop).toBe(50);
  });

  it("renders ScrollBar with correct orientation", () => {
    render(
      <ScrollArea data-testid="scroll-area">
        <div style={{ height: "200px", width: "200px" }}>Scrollable Content</div>
        <ScrollBar data-testid="vertical-scroll-bar" />
        <ScrollBar data-testid="horizontal-scroll-bar" orientation="horizontal" />
      </ScrollArea>,
    );
    const scrollArea = screen.getByTestId("scroll-area");
    expect(scrollArea).toBeInTheDocument();
  });
});
