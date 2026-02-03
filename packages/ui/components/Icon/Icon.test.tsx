import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import { Icon, type IconProps } from ".";

type LucideIconProps = {
  className?: string;
  size?: number;
};

vi.mock("./icons", async () => {
  const icons = await import("./icons");

  const mockIcons = Object.keys(icons).reduce(
    (acc, name) => {
      acc[name] = (props: LucideIconProps) => <div {...props} data-testid={name} />;
      return acc;
    },
    {} as Record<string, (props: LucideIconProps) => JSX.Element>,
  );

  return mockIcons;
});

const sizes: {
  expectedIconSize: number;
  size: IconProps["size"];
  expectedContainerClass?: string;
}[] = [
  { size: "xsmall", expectedIconSize: 16 },
  { size: "small", expectedIconSize: 20 },
  { size: "medium", expectedIconSize: 24 },
  { size: "large", expectedIconSize: 32 },
];

const sizesWithBackground: {
  expectedContainerClass: string;
  expectedIconSize: number;
  size: IconProps["size"];
}[] = [
  { size: "xsmall", expectedIconSize: 12, expectedContainerClass: "h-4 w-4" },
  { size: "small", expectedIconSize: 14, expectedContainerClass: "h-5 w-5" },
  { size: "medium", expectedIconSize: 16, expectedContainerClass: "h-6 w-6" },
  { size: "large", expectedIconSize: 24, expectedContainerClass: "h-8 w-8" },
];

const colors = ["success-600", "danger-500"];
const backgrounds = ["secondary-200", "primary-500"];

const renderIcon = ({ name, size, background, color }: IconProps) => {
  render(<Icon name={name} size={size} background={background} color={color} />);
};

describe("Icon Component", () => {
  afterEach(cleanup);

  describe("size prop", () => {
    sizes.forEach(({ size, expectedIconSize }) => {
      it(`applies correct icon size (${expectedIconSize}) when size="${size}"`, () => {
        renderIcon({ name: "BedDouble", size });
        const iconElement = screen.getByTestId("BedDouble");

        expect(iconElement).toHaveAttribute("size", expectedIconSize.toString());
      });
    });

    sizesWithBackground.forEach(({ size, expectedIconSize, expectedContainerClass }) => {
      it(`applies correct container class "${expectedContainerClass}" and icon size "${expectedIconSize}" when size="${size}" with background`, () => {
        renderIcon({ name: "BedDouble", size, background: "gray-200" });
        const container = screen.getByTestId("icon-container");
        const iconElement = screen.getByTestId("BedDouble");

        expect(container).toHaveClass(expectedContainerClass);
        expect(iconElement).toHaveAttribute("size", expectedIconSize.toString());
      });
    });
  });

  describe("color prop", () => {
    colors.forEach((color) => {
      it(`applies correct color class "text-${color}"`, () => {
        renderIcon({ name: "Calculator", color });
        expect(screen.getByTestId("Calculator")).toHaveClass(`text-${color}`);
      });
    });
  });

  describe("background prop", () => {
    backgrounds.forEach((background) => {
      it(`applies correct background class "bg-${background}"`, () => {
        renderIcon({ name: "CalendarDays", background });
        const container = screen.getByTestId("icon-container");

        expect(container).toHaveClass(`bg-${background}`);
      });
    });
  });

  it("renders the correct icon based on the name prop", () => {
    renderIcon({ name: "CarFront" });
    expect(screen.getByTestId("CarFront")).toBeInTheDocument();
  });

  describe("fallback to large size when size is invalid", () => {
    it("falls back to large when no size is provided", () => {
      renderIcon({ name: "BedDouble" });
      const iconElement = screen.getByTestId("BedDouble");
      expect(iconElement).toHaveAttribute("size", "32");
    });

    it("falls back to large when an invalid size is provided", () => {
      renderIcon({ name: "BedDouble", size: "unknown-size" as unknown as IconProps["size"] });
      const iconElement = screen.getByTestId("BedDouble");
      expect(iconElement).toHaveAttribute("size", "32");
    });
  });
});
