import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import { Button, type ButtonProps } from "./index";

vi.mock("../Icon/icons", async () => {
  const icons = await import("../Icon/icons");

  const mockIcons = Object.keys(icons).reduce(
    (acc, name) => {
      acc[name] = (props: { className?: string; size?: number }) => (
        <div {...props} data-testid={name} />
      );
      return acc;
    },
    {} as Record<string, (props: { className?: string; size?: number }) => JSX.Element>,
  );

  return mockIcons;
});

vi.mock("@radix-ui/react-slot", () => ({
  Slot: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const renderButton = (props: ButtonProps) => {
  render(<Button {...props} />);
};

describe("Button Component", () => {
  afterEach(cleanup);

  it("renders with default props", () => {
    renderButton({ text: "Button" });
    const button = screen.getByRole("button", { name: /button/i });
    expect(button).toBeInTheDocument();
    expect(button).toHaveClass("bg-primary-500 text-text-50");
  });

  it("renders with a custom variant", () => {
    renderButton({ text: "Button", variant: "secondary" });
    const button = screen.getByRole("button", { name: /button/i });
    expect(button).toBeInTheDocument();
    expect(button).toHaveClass("bg-neutrals-200 text-primary-500");
  });

  it("renders with an icon on the left", () => {
    renderButton({ text: "Button", iconName: "BedDouble", iconPosition: "left" });
    const button = screen.getByRole("button", { name: /button/i });
    const icon = screen.getByTestId("BedDouble");
    expect(button).toContainElement(icon);
    expect(icon).toHaveClass("text-inherit");
  });

  it("renders with an icon on the right", () => {
    renderButton({ text: "Button", iconNameRight: "Calculator", iconPosition: "right" });
    const button = screen.getByRole("button", { name: /button/i });
    const icon = screen.getByTestId("Calculator");
    expect(button).toContainElement(icon);
    expect(icon).toHaveClass("text-inherit");
  });

  it("renders with an icon only", () => {
    renderButton({ iconName: "CarFront", iconPosition: "only" });
    const icon = screen.getByTestId("CarFront");
    expect(icon).toBeInTheDocument();
  });

  it("renders with icons on both sides", () => {
    renderButton({
      text: "Button",
      iconName: "CalendarDays",
      iconNameRight: "ChevronDown",
      iconPosition: "both",
    });
    const button = screen.getByRole("button", { name: /button/i });
    const leftIcon = screen.getByTestId("CalendarDays");
    const rightIcon = screen.getByTestId("ChevronDown");
    expect(button).toContainElement(leftIcon);
    expect(button).toContainElement(rightIcon);
    expect(leftIcon).toHaveClass("text-inherit");
    expect(rightIcon).toHaveClass("text-inherit");
  });

  it("renders an icon only with xsmall size", () => {
    renderButton({ iconName: "CarFront", iconPosition: "only", size: "xsmall" });
    const icon = screen.getByTestId("CarFront");
    expect(icon).toBeInTheDocument();
    expect(icon).toHaveAttribute("size", "10.67");
  });

  it("renders a small icon when size is 'small'", () => {
    renderButton({ iconName: "BedDouble", iconPosition: "only", size: "small" });
    const icon = screen.getByTestId("BedDouble");
    expect(icon).toBeInTheDocument();
    expect(icon).toHaveAttribute("size", "16");
  });

  it("renders a default icon size when size is not specified", () => {
    renderButton({ iconName: "BedDouble", iconPosition: "only" });
    const icon = screen.getByTestId("BedDouble");
    expect(icon).toBeInTheDocument();
    expect(icon).toHaveAttribute("size", "18");
  });

  it("applies the correct max width when iconName is provided", () => {
    renderButton({ text: "Button", iconName: "CalendarDays", iconPosition: "both" });
    const text = screen.getByText("Button");
    expect(text).toBeInTheDocument();
    expect(text).toHaveClass("max-w-[7rem]");
  });

  it("applies the correct max width when iconName is not provided", () => {
    renderButton({ text: "Button", iconPosition: "both" });
    const text = screen.getByText("Button");
    expect(text).toBeInTheDocument();
    expect(text).toHaveClass("max-w-[8.5rem]");
  });

  it("applies loading state", () => {
    renderButton({ text: "Button", isLoading: true });
    const loaderIcon = screen.getByTestId("LoaderCircle");
    expect(loaderIcon).toBeInTheDocument();
    expect(loaderIcon).toHaveClass("animate-spin");
  });

  it("renders with link variant and correct styles", () => {
    renderButton({ text: "Link Button", variant: "link" });
    const button = screen.getByRole("button", { name: /link button/i });
    expect(button).toBeInTheDocument();
    expect(button).toHaveClass(
      "border-0 bg-transparent text-primary-400 hover:bg-transparent hover:underline focus-visible:ring-primary-400 focus-visible:ring-offset-0",
    );
  });

  it("disables the button when disabled", () => {
    renderButton({ text: "Button", disabled: true });
    const button = screen.getByRole("button", { name: /button/i });
    expect(button).toBeDisabled();
  });

  it("calls onClick when button is clicked", () => {
    const handleClick = vi.fn();
    renderButton({ text: "Button", onClick: handleClick });
    const button = screen.getByRole("button", { name: /button/i });
    fireEvent.click(button);
    expect(handleClick).toHaveBeenCalled();
  });

  it("renders as a button when asChild is false", () => {
    renderButton({ text: "Button", asChild: false });
    const button = screen.getByRole("button", { name: /button/i });
    expect(button).toBeInTheDocument();
  });
});

it("renders as an anchor element when variant is 'link' and href is provided", () => {
  renderButton({ text: "Link Button", variant: "link", href: "https://example.com" });
  const link = screen.getByRole("link", { name: /link button/i });
  expect(link).toBeInTheDocument();
  expect(link).toHaveAttribute("href", "https://example.com");
  expect(link).toHaveClass("text-primary-400 hover:text-primary-500");
});

it("renders with target='_blank' and rel='noopener noreferrer' when specified", () => {
  renderButton({
    text: "Link Button",
    variant: "link",
    href: "https://example.com",
    target: "_blank",
    rel: "noopener noreferrer",
  });
  const link = screen.getByRole("link", { name: /link button/i });
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

it("does not call onClick for link buttons with href", () => {
  const handleClick = vi.fn();
  renderButton({
    text: "Link Button",
    variant: "link",
    href: "https://example.com",
    onClick: handleClick,
  });
  const link = screen.getByRole("link", { name: /link button/i });
  fireEvent.click(link);
  expect(handleClick).not.toHaveBeenCalled();
});

it("calls onClick for buttons without href", () => {
  const handleClick = vi.fn();
  renderButton({ text: "Button", onClick: handleClick });
  const button = screen.getByRole("button", { name: /button/i });
  fireEvent.click(button);
  expect(handleClick).toHaveBeenCalled();
});

it("renders as an anchor element with target='_blank' and href when variant is 'link'", () => {
  const href = "https://example.com";
  renderButton({
    text: "Visit",
    variant: "link",
    href,
    target: "_blank",
    rel: "noopener noreferrer",
  });

  const link = screen.getByRole("link", { name: /visit/i });
  expect(link).toBeInTheDocument();
  expect(link).toHaveAttribute("href", href);
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});
