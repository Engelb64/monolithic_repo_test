import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import { Toaster } from "./index";

let captured: Record<string, unknown> | null = null;
let currentTheme: "light" | "dark" | "system" | undefined = "dark";

vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: currentTheme }),
}));

vi.mock("sonner", () => {
  const MockToaster = (props: Record<string, unknown>) => {
    captured = props;
    return <div data-testid="sonner" />;
  };
  return { Toaster: MockToaster };
});

const getCaptured = () => {
  if (!captured) throw new Error("No props captured");
  return captured as {
    className?: string;
    duration?: number;
    position?:
      | "top-left"
      | "top-center"
      | "top-right"
      | "bottom-left"
      | "bottom-center"
      | "bottom-right";
    theme?: "light" | "dark" | "system";
    toastOptions?: {
      classNames?: {
        actionButton?: string;
        cancelButton?: string;
        description?: string;
        toast?: string;
      };
    };
  };
};

describe("Toaster", () => {
  beforeEach(() => {
    captured = null;
    currentTheme = "dark";
  });

  it("passes theme from next-themes", () => {
    render(<Toaster />);
    expect(screen.getByTestId("sonner")).toBeInTheDocument();
    expect(getCaptured().theme).toBe("dark");
  });

  it("falls back to system theme when undefined", () => {
    currentTheme = undefined;
    render(<Toaster />);
    expect(getCaptured().theme).toBe("system");
  });

  it("forwards arbitrary props (duration, position)", () => {
    render(<Toaster duration={4000} position="bottom-right" />);
    const props = getCaptured();
    expect(props.duration).toBe(4000);
    expect(props.position).toBe("bottom-right");
  });

  it("lets consumer override className", () => {
    render(<Toaster className="bg-red-500" />);
    expect(getCaptured().className).toBe("bg-red-500");
  });

  it("provides default classNames for toastOptions", () => {
    render(<Toaster />);
    const { toastOptions } = getCaptured();
    expect(toastOptions).toBeDefined();
    expect(toastOptions?.classNames?.toast).toBe(
      "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
    );
    expect(toastOptions?.classNames?.description).toBe("group-[.toast]:text-muted-foreground");
    expect(toastOptions?.classNames?.actionButton).toBe(
      "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
    );
    expect(toastOptions?.classNames?.cancelButton).toBe(
      "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
    );
  });

  it("allows overriding toastOptions", () => {
    render(
      <Toaster
        toastOptions={{
          classNames: {
            toast: "text-blue-500",
            description: "text-green-500",
            actionButton: "text-yellow-500",
            cancelButton: "text-purple-500",
          },
        }}
      />,
    );
    const { toastOptions } = getCaptured();
    expect(toastOptions?.classNames?.toast).toBe("text-blue-500");
    expect(toastOptions?.classNames?.description).toBe("text-green-500");
    expect(toastOptions?.classNames?.actionButton).toBe("text-yellow-500");
    expect(toastOptions?.classNames?.cancelButton).toBe("text-purple-500");
  });
});
