import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "@testing-library/jest-dom";

import { Badge, type BadgeProps } from "./index";

describe("Badge Component", () => {
  afterEach(cleanup);

  const variants: {
    defaultClass: string;
    secondaryClass: string;
    variant: BadgeProps["variant"];
  }[] = [
    {
      variant: "success",
      defaultClass: "bg-success-300 text-success-600",
      secondaryClass: "bg-success-500",
    },
    {
      variant: "error",
      defaultClass: "bg-danger-300 text-danger-700",
      secondaryClass: "bg-danger-600",
    },
    {
      variant: "neutral",
      defaultClass: "bg-neutrals-200 text-text-400",
      secondaryClass: "bg-neutrals-500",
    },
    {
      variant: "primary",
      defaultClass: "bg-primary-300 text-primary-550",
      secondaryClass: "bg-primary-500",
    },
    {
      variant: "accent",
      defaultClass: "bg-warning-400 text-text-500",
      secondaryClass: "bg-accent-500 text-primary-600",
    },
  ];

  const types: { additionalClass: string; type: BadgeProps["type"] }[] = [
    { type: "default", additionalClass: "" },
    { type: "secondary", additionalClass: "text-text-50" },
  ];

  variants.forEach(({ variant, defaultClass, secondaryClass }) => {
    types.forEach(({ type, additionalClass }) => {
      it(`renders with variant="${variant}" and type="${type}"`, () => {
        render(<Badge variant={variant} type={type} text="Badge Text" />);
        const badge = screen.getByText("Badge Text").parentElement;

        if (type === "secondary") {
          expect(badge).toHaveClass(secondaryClass);
          if (variant === "accent") {
            expect(badge).toHaveClass("text-primary-600");
          } else {
            expect(badge).toHaveClass(additionalClass);
          }
        } else {
          expect(badge).toHaveClass(defaultClass);
        }
      });
    });
  });

  it("renders with default variant and type", () => {
    render(<Badge text="Default Badge" />);
    const badge = screen.getByText("Default Badge").parentElement;
    expect(badge).toHaveClass("bg-neutrals-200 text-text-400");
  });

  it("applies custom className", () => {
    render(<Badge text="Custom Class" className="custom-class" />);
    const badge = screen.getByText("Custom Class").parentElement;
    expect(badge).toHaveClass("custom-class");
  });

  it("renders the text content correctly", () => {
    const { getByText } = render(<Badge text="Test Badge" />);
    expect(getByText("Test Badge")).toBeInTheDocument();
  });
});
