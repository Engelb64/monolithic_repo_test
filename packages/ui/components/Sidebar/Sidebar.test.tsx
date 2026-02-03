/* eslint-disable class-methods-use-this */
/* eslint-disable react/jsx-props-no-spreading */
/* eslint-disable @typescript-eslint/no-explicit-any */

/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import React, { createRef } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";

import "@testing-library/jest-dom";

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerOverlay,
  DrawerPortal,
  DrawerTitle,
  DrawerTrigger,
} from "./drawer";
import { Sidebar } from "./index";
import { StepIndicator } from "./SeptIndicator";
import { useFocusOutHandler } from "./useFocusOutHandler";

vi.mock("vaul", () => {
  const Root = React.forwardRef(
    ({ children, dismissible, shouldScaleBackground, ...rest }: any, ref: any) => (
      <div
        ref={ref}
        data-testid="vaul-root"
        data-dismissible={String(!!dismissible)}
        data-ssb={String(shouldScaleBackground)}
        role="dialog"
        {...rest}
      >
        {children}
      </div>
    ),
  );

  const Overlay = React.forwardRef(({ children, className, ...rest }: any, ref: any) => (
    <div ref={ref} data-testid="vaul-overlay" className={className} {...rest}>
      {children}
    </div>
  ));
  const Content = React.forwardRef(({ children, className, ...rest }: any, ref: any) => (
    <div ref={ref} data-testid="vaul-content" className={className} role="dialog" {...rest}>
      {children}
    </div>
  ));
  const Title = React.forwardRef(({ children, className, ...rest }: any, ref: any) => (
    <h2 ref={ref} data-testid="vaul-title" className={className} {...rest}>
      {children}
    </h2>
  ));
  const Description = React.forwardRef(({ children, className, ...rest }: any, ref: any) => (
    <p ref={ref} data-testid="vaul-description" className={className} {...rest}>
      {children}
    </p>
  ));

  const Trigger = ({ children, ...rest }: any) => (
    <button data-testid="vaul-trigger" {...rest}>
      {children}
    </button>
  );

  const Close = ({ children, ...rest }: any) => (
    <button data-testid="vaul-close" {...rest}>
      {children}
    </button>
  );

  const Portal = ({ children }: any) => <>{children}</>;

  return {
    Drawer: {
      Root,
      Trigger,
      Portal,
      Close,
      Overlay,
      Content,
      Title,
      Description,
    },
  };
});

let realConsoleError: typeof console.error;
beforeAll(() => {
  Object.defineProperty(window, "scrollTo", {
    value: vi.fn(),
    writable: true,
  });

  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  global.MutationObserver = class {
    // eslint-disable-next-line @typescript-eslint/no-useless-constructor
    constructor() {}

    disconnect() {}

    observe() {}

    takeRecords() {
      return [];
    }
  };
  realConsoleError = console.error;

  vi.spyOn(console, "error").mockImplementation((...args) => {
    if (typeof args[0] === "string" && args[0].includes("Not implemented: window.scrollTo")) return;
    realConsoleError(...args);
  });

  document.body.insertAdjacentElement = vi.fn();
});

afterEach(cleanup);

describe("drawer primitives", () => {
  it("passes dismissible & shouldScaleBackground to Root (and renders children)", () => {
    render(
      <Drawer dismissible shouldScaleBackground={false}>
        <span>Inside</span>
      </Drawer>,
    );

    const root = screen.getByTestId("vaul-root");
    expect(root).toBeInTheDocument();
    expect(root).toHaveAttribute("data-dismissible", "true");
    expect(root).toHaveAttribute("data-ssb", "false");
    expect(root).toHaveTextContent("Inside");
  });

  it("defaults dismissible to false and shouldScaleBackground to true", () => {
    render(
      <Drawer>
        <span>No props</span>
      </Drawer>,
    );

    const root = screen.getByTestId("vaul-root");
    expect(root).toHaveAttribute("data-dismissible", "false");
    expect(root).toHaveAttribute("data-ssb", "true");
  });

  it("DrawerOverlay merges className & forwards ref", () => {
    const ref = createRef<HTMLDivElement>();
    render(<DrawerOverlay ref={ref} className="extra-class" />);
    const overlay = screen.getByTestId("vaul-overlay");
    expect(overlay).toBeInTheDocument();
    expect(overlay).toHaveClass("fixed", "inset-0", "z-50", "bg-primary-500/10", "extra-class");
    expect(ref.current).toBe(overlay);
  });

  it("DrawerContent renders overlay, decorative div, children, merges classes & forwards ref", () => {
    const ref = createRef<HTMLDivElement>();

    render(
      <DrawerContent ref={ref} className="my-content-class">
        <div
          data-testid="drawer-decorative"
          aria-hidden="true"
          className="bg-muted mx-auto w-[100px] rounded-full"
        />
        <div>Inner Content</div>
      </DrawerContent>,
    );

    const overlay = screen.getByTestId("vaul-overlay");
    expect(overlay).toBeInTheDocument();

    const content = screen.getByTestId("vaul-content");
    expect(content).toBeInTheDocument();

    expect(content).toHaveClass(
      "fixed",
      "inset-y-0",
      "right-0",
      "z-50",
      "flex",
      "w-[38.7%]",
      "flex-col",
      "bg-neutrals-50",
      "my-content-class",
    );

    expect(within(content).getByText("Inner Content")).toBeInTheDocument();
    expect(within(content).getAllByTestId("drawer-decorative").length).toBeGreaterThanOrEqual(1);
    expect(ref.current).toBe(content);
  });

  it("DrawerHeader / DrawerFooter merge className correctamente", () => {
    render(
      <>
        <DrawerHeader data-testid="header" className="header-x">
          Header text
        </DrawerHeader>
        <DrawerFooter data-testid="footer" className="footer-x">
          Footer text
        </DrawerFooter>
      </>,
    );

    const header = screen.getByTestId("header");
    const footer = screen.getByTestId("footer");

    expect(header).toHaveClass("grid", "gap-1.5", "text-center", "sm:text-left", "header-x");
    expect(header).toHaveTextContent("Header text");

    expect(footer).toHaveClass("mt-auto", "flex", "justify-between", "footer-x");
    expect(footer).toHaveTextContent("Footer text");
  });

  it("DrawerTitle / DrawerDescription forward refs & merge className", () => {
    const tRef = createRef<HTMLHeadingElement>();
    const dRef = createRef<HTMLParagraphElement>();

    render(
      <>
        <DrawerTitle ref={tRef} className="title-x">
          The title
        </DrawerTitle>
        <DrawerDescription ref={dRef} className="desc-x">
          The description
        </DrawerDescription>
      </>,
    );

    const title = screen.getByTestId("vaul-title");
    const desc = screen.getByTestId("vaul-description");

    expect(title).toBeInTheDocument();
    expect(desc).toBeInTheDocument();

    expect(title).toHaveTextContent("The title");
    expect(desc).toHaveTextContent("The description");

    expect(title).toHaveClass(
      "text-lg",
      "font-semibold",
      "leading-none",
      "tracking-tight",
      "title-x",
    );
    expect(desc).toHaveClass("text-sm", "text-muted-foreground", "desc-x");

    expect(tRef.current).toBe(title);
    expect(dRef.current).toBe(desc);
  });

  it("DrawerTrigger / DrawerClose render their children (re-exported)", () => {
    render(
      <>
        <DrawerTrigger>Open</DrawerTrigger>
        <DrawerClose>Close</DrawerClose>
      </>,
    );

    expect(screen.getByTestId("vaul-trigger")).toHaveTextContent("Open");
    expect(screen.getByTestId("vaul-close")).toHaveTextContent("Close");
  });

  it("DrawerPortal re-renderiza los hijos (mock como fragment)", () => {
    const { rerender } = render(
      <DrawerPortal>
        <span data-testid="portal-child">A</span>
      </DrawerPortal>,
    );
    expect(screen.getByTestId("portal-child")).toHaveTextContent("A");

    rerender(
      <DrawerPortal>
        <span data-testid="portal-child">B</span>
      </DrawerPortal>,
    );
    expect(screen.getByTestId("portal-child")).toHaveTextContent("B");
  });
});

describe("Sidebar Component", () => {
  afterEach(cleanup);

  it("renders with title and description", () => {
    render(<Sidebar open onClose={vi.fn()} title="My Sidebar" description="Sidebar description" />);

    expect(screen.getByText("My Sidebar")).toBeInTheDocument();
    expect(screen.getByText("Sidebar description")).toBeInTheDocument();
  });

  it("renders with steps indicator", () => {
    const steps = ["Step 1", "Step 2", "Step 3"];
    render(<Sidebar open onClose={vi.fn()} steps={steps} currentStep={1} title="Step title" />);

    steps.forEach((step) => expect(screen.getByText(step)).toBeInTheDocument());
    expect(screen.getByText("Step title")).toBeInTheDocument();
  });

  it("renders action buttons", () => {
    render(
      <Sidebar
        open
        onClose={vi.fn()}
        actionButtons={[<button key="save">Save</button>, <button key="cancel">Cancel</button>]}
      />,
    );

    expect(screen.getByText("Save")).toBeInTheDocument();
    expect(screen.getByText("Cancel")).toBeInTheDocument();
  });

  it("calls onClose when close button clicked", async () => {
    const onCloseMock = vi.fn();
    render(<Sidebar open onClose={onCloseMock} />);

    const closeButton = screen.getByRole("button", { name: /close/i });
    expect(closeButton).toBeInTheDocument();

    closeButton.click();

    expect(onCloseMock).toHaveBeenCalled();
  });

  it("applies custom className", () => {
    render(<Sidebar open onClose={vi.fn()} className="custom-class" />);
    const contents = screen.getAllByTestId("vaul-content");
    expect(contents.some((el) => el.classList.contains("custom-class"))).toBe(true);
  });
});

describe("StepIndicator", () => {
  afterEach(cleanup);

  it("renders all steps", () => {
    const steps = ["Step 1", "Step 2", "Step 3"];
    render(<StepIndicator steps={steps} currentStep={0} />);

    steps.forEach((s) => expect(screen.getByText(s)).toBeInTheDocument());
    expect(screen.getAllByTestId("step-dot")).toHaveLength(3);
  });

  it("marks as completed every step < currentStep and current for currentStep", () => {
    const steps = ["Step 1", "Step 2", "Step 3"];
    render(<StepIndicator steps={steps} currentStep={1} />);

    const dots = screen.getAllByTestId("step-dot");
    expect(dots).toHaveLength(3);

    dots.forEach((dot, idx) => {
      let expected = "pending";
      if (idx < 1) {
        expected = "completed";
      } else if (idx === 1) {
        expected = "current";
      }
      expect(dot).toHaveAttribute("data-state", expected);
    });
  });
});

const TestFocusTrapComp = () => {
  const getRef = useFocusOutHandler();
  return (
    <div>
      <div data-testid="container" ref={getRef as any} tabIndex={-1}>
        <button data-testid="inside">Inside</button>
      </div>
      <button data-testid="outside">Outside</button>
    </div>
  );
};

describe("useFocusOutHandler", () => {
  it("when focusout has relatedTarget, moves focus to it", () => {
    const { getByTestId } = render(<TestFocusTrapComp />);
    const container = getByTestId("container");
    const outside = getByTestId("outside") as HTMLButtonElement;

    container.focus();
    expect(container).toHaveFocus();

    const ev = new FocusEvent("focusout", { bubbles: true, relatedTarget: outside });
    container.dispatchEvent(ev);

    expect(outside).toHaveFocus();
  });
});
