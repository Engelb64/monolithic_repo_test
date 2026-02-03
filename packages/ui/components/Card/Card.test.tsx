import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import "@testing-library/jest-dom";

import { Card } from "./index";

beforeAll(() => {
  if (!document.getSelection) {
    Object.defineProperty(document, "getSelection", {
      value: () => ({
        rangeCount: 0,
        getRangeAt: () => null,
        removeAllRanges: () => {},
        addRange: () => {},
      }),
    });
  }
  if (!document.createRange) {
    document.createRange = () => {
      const range: Partial<Range> = {
        setStart: () => {},
        setEnd: () => {},
        collapse: () => {},
        cloneRange: () => range as Range,
        commonAncestorContainer: document.body,
        getBoundingClientRect: () => ({
          x: 0,
          y: 0,
          width: 0,
          height: 0,
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          toJSON: () => {},
        }),
        getClientRects: () => ({
          length: 0,
          item: () => null,
          toJSON: () => {},
          [Symbol.iterator]: function* (): IterableIterator<DOMRect> {
            return undefined as unknown as IterableIterator<DOMRect>;
          },
        }),
      };
      return range as Range;
    };
  }
});

describe("Card Component", () => {
  afterEach(cleanup);

  it("renders with the provided title", () => {
    render(<Card title="Test Title">Content goes here</Card>);
    const title = screen.getByText("Test Title");
    expect(title).toBeInTheDocument();
  });

  it("renders children content", () => {
    render(<Card>Test Content</Card>);
    const content = screen.getByText("Test Content");
    expect(content).toBeInTheDocument();
  });

  it("applies default size styling", () => {
    render(<Card>Content</Card>);
    const cardElement = screen.getByRole("region");
    expect(cardElement).toHaveClass("col-span-3");
  });

  it("applies custom size styling when size is provided", () => {
    render(<Card size="large">Content</Card>);
    const cardElement = screen.getByRole("region");
    expect(cardElement).toHaveClass("col-span-6");
  });

  it("applies custom padding when customPadding prop is provided", () => {
    render(<Card customPadding="pt-10">Content</Card>);
    const cardContent = screen.getByTestId("card-content");
    expect(cardContent).toHaveClass("pt-10");
  });

  it("renders the separator line when title is provided", () => {
    render(<Card title="Title">Content</Card>);
    const separator = screen.getByRole("separator");
    expect(separator).toBeInTheDocument();
  });

  it("renders the CardHeader and CardTitle when the title prop is provided", () => {
    render(<Card title="Test Title">Content</Card>);
    const title = screen.getByText("Test Title");
    expect(title).toBeInTheDocument();
  });

  it("does not render CardHeader or CardTitle when the title prop is not provided", () => {
    render(<Card>Content</Card>);
    const title = screen.queryByText("Test Title");
    expect(title).not.toBeInTheDocument();
  });

  it("does not render the separator line when no title is provided", () => {
    render(<Card>Content</Card>);
    const separator = screen.queryByRole("separator");
    expect(separator).not.toBeInTheDocument();
  });

  it("renders ScrollArea around the content", () => {
    render(<Card>Scroll content</Card>);
    const scrollArea = screen.getByTestId("scroll-area");
    expect(scrollArea).toBeInTheDocument();
  });

  it("falls back aria-label to title and uses region role by default", () => {
    render(<Card title="Card Title">Body</Card>);
    const region = screen.getByRole("region");
    expect(region).toHaveAttribute("aria-label", "Card Title");
    expect(region).not.toHaveAttribute("aria-modal");
  });

  it("uses provided aria-label over title", () => {
    render(
      <Card title="Ignored" aria-label="Real label">
        Body
      </Card>,
    );
    expect(screen.getByRole("region")).toHaveAttribute("aria-label", "Real label");
  });

  it("merges className with computed classes", () => {
    render(<Card className="extra">Body</Card>);
    expect(screen.getByRole("region")).toHaveClass("extra");
  });

  it("focusTrap=true switches role to dialog and sets aria-modal", () => {
    render(
      <Card focusTrap title="Trap">
        <button>First</button>
        <button>Second</button>
      </Card>,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute("aria-modal", "true");
  });

  it("focusTrap=true focuses the first focusable by default", () => {
    render(
      <Card focusTrap>
        <button>First</button>
        <button>Second</button>
      </Card>,
    );
    expect((document.activeElement as HTMLElement | null)?.textContent ?? null).toBe("First");
  });

  it("focusTrap=true respects initialFocus selector", () => {
    render(
      <Card focusTrap initialFocus="#second">
        <button id="first">First</button>
        <button id="second">Second</button>
      </Card>,
    );
    expect((document.activeElement as HTMLElement | null)?.textContent ?? null).toBe("Second");
  });

  it("focusTrap cycles focus with Tab and Shift+Tab", async () => {
    const user = userEvent.setup();
    render(
      <Card focusTrap>
        <button>One</button>
        <button>Two</button>
        <button>Three</button>
      </Card>,
    );

    expect((document.activeElement as HTMLElement | null)?.textContent ?? null).toBe("One");

    await user.keyboard("{Tab}");
    expect((document.activeElement as HTMLElement | null)?.textContent ?? null).toBe("Two");

    await user.keyboard("{Tab}");
    expect((document.activeElement as HTMLElement | null)?.textContent ?? null).toBe("Three");

    await user.keyboard("{Tab}");
    expect((document.activeElement as HTMLElement | null)?.textContent ?? null).toBe("One");

    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect((document.activeElement as HTMLElement | null)?.textContent ?? null).toBe("Three");
  });

  it("focusTrap ignores Tab loop when there are no focusables", async () => {
    const user = userEvent.setup();
    render(
      <Card focusTrap>
        <div>Only text</div>
      </Card>,
    );

    const before = document.activeElement;
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();

    await user.keyboard("{Tab}");
    expect(document.activeElement).toBe(before);
  });
});

it("applies 'section' variant styling", () => {
  render(<Card variant="section">Content</Card>);
  const cardElement = screen.getByRole("region");
  expect(cardElement).toHaveClass("border-neutral-200 bg-neutrals-100");
});
