import { cleanup, render, screen, type RenderResult } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "@testing-library/jest-dom";

import { Text, type TextProps, type Variant, type Weight } from ".";
import { themeColorOptions } from "../../lib/themeColorsOptions";

const variants: { expectedTag: string; variant: Variant }[] = [
  { expectedTag: "H1", variant: "h1" },
  { expectedTag: "H2", variant: "h2" },
  { expectedTag: "P", variant: "body" },
  { expectedTag: "P", variant: "large" },
  { expectedTag: "P", variant: "medium" },
  { expectedTag: "P", variant: "subtext" },
  { expectedTag: "P", variant: "small" },
];

const weights: { expectedClass: string; weight: Weight }[] = [
  { expectedClass: "font-normal", weight: "normal" },
  { expectedClass: "font-semibold", weight: "bold" },
  { expectedClass: "font-bold", weight: "extra-bold" },
];

const colors = themeColorOptions.map((colorOption) => ({
  color: colorOption,
  expectedClass: `text-${colorOption}`,
}));

const renderText = ({ variant, weight, color, ellipsis, children }: TextProps): RenderResult => {
  return render(
    <Text variant={variant} weight={weight} color={color} ellipsis={ellipsis}>
      {children}
    </Text>,
  );
};

describe("Text Component", () => {
  afterEach(cleanup);

  describe("variant prop", () => {
    variants.forEach(({ variant, expectedTag }) => {
      it(`renders as ${expectedTag} when variant="${variant}"`, () => {
        renderText({ variant, children: "Test Variant" });
        const element = screen.getByText("Test Variant") as HTMLElement;
        expect(element.tagName).toBe(expectedTag);
      });
    });
  });

  describe("color prop", () => {
    colors.forEach(({ color, expectedClass }) => {
      it(`applies class "${expectedClass}" when color="${color}"`, () => {
        renderText({ color, children: "Test Color" });
        expect(screen.getByText("Test Color")).toHaveClass(expectedClass);
      });
    });
  });

  describe("weight prop", () => {
    weights.forEach(({ weight, expectedClass }) => {
      it(`applies class "${expectedClass}" when weight="${weight}"`, () => {
        renderText({ weight, children: "Test Weight" });
        expect(screen.getByText("Test Weight")).toHaveClass(expectedClass);
      });
    });
  });

  it("applies ellipsis styles when ellipsis is true", () => {
    renderText({ ellipsis: true, children: "Test Ellipsis" });
    const element = screen.getByText("Test Ellipsis") as HTMLParagraphElement;
    expect(element).toHaveClass("overflow-hidden");
    expect(element).toHaveClass("overflow-ellipsis");
    expect(element).toHaveClass("whitespace-nowrap");
  });
});
