import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import userEvent, { type UserEvent } from "@testing-library/user-event";

import { Input } from "./index";

beforeAll(() => {
  if (!document.getSelection) {
    Object.defineProperty(document, "getSelection", {
      value: vi.fn(() => ({
        removeAllRanges: vi.fn(),
        addRange: vi.fn(),
      })),
      writable: true,
    });
  }
});

describe("Input Component", () => {
  let user: UserEvent;

  beforeEach(() => {
    user = userEvent.setup();
  });

  afterEach(cleanup);

  it("renders correctly with default props", () => {
    render(<Input placeholder="Enter text" />);
    const input = screen.getByPlaceholderText("Enter text");

    expect(input).toBeInTheDocument();
    expect(input).toHaveClass("h-[2.25rem]");
    expect(input).not.toHaveClass("pl-10");
    expect(input).not.toHaveClass("pr-10");
  });

  it("renders with an icon", () => {
    render(<Input placeholder="Enter text" icon={<span>Icon</span>} />);
    const input = screen.getByPlaceholderText("Enter text");
    const icon = screen.getByText("Icon");

    expect(icon).toBeInTheDocument();
    expect(input).toHaveClass("pl-10");
  });

  it("renders with an iconAfter", () => {
    render(<Input placeholder="Enter text" iconAfter={<span>Icon After</span>} />);
    const input = screen.getByPlaceholderText("Enter text");
    const iconAfter = screen.getByText("Icon After");

    expect(iconAfter).toBeInTheDocument();
    expect(input).toHaveClass("pr-10");
  });

  it("renders with an error message", () => {
    render(<Input placeholder="Enter text" error="This field is required" />);
    const input = screen.getByPlaceholderText("Enter text");
    const errorMessage = screen.getByText("This field is required");

    expect(errorMessage).toBeInTheDocument();
    expect(input).toHaveClass("border-[#AF2712]");
  });

  it("renders as disabled", () => {
    render(<Input placeholder="Enter text" disabled />);
    const input = screen.getByPlaceholderText("Enter text");
    expect(input).toBeDisabled();
    expect(input).toHaveClass("disabled:cursor-not-allowed disabled:opacity-50");
  });

  it("handles user input", async () => {
    render(<Input placeholder="Enter text" />);
    const input = screen.getByPlaceholderText("Enter text");
    await user.type(input, "User input");
    expect(input).toHaveValue("User input");
  });

  it("applies custom className", () => {
    render(<Input placeholder="Enter text" className="custom-class" />);
    const input = screen.getByPlaceholderText("Enter text");
    expect(input).toHaveClass("custom-class");
  });
});
