import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import userEvent, { type UserEvent } from "@testing-library/user-event";
import dayjs from "dayjs";

import { DatePicker } from "./index";

beforeAll(() => {
  const mockMutationObserver = vi.fn(() => ({
    observe: vi.fn(),
    disconnect: vi.fn(),
    takeRecords: vi.fn(),
  }));

  vi.stubGlobal("MutationObserver", mockMutationObserver);
  document.body.insertAdjacentElement = vi.fn();

  if (!document.getSelection) {
    Object.defineProperty(document, "getSelection", {
      value: vi.fn(() => {
        const mockSelection: Partial<Selection> = {
          rangeCount: 0,
          getRangeAt: vi.fn(),
          removeAllRanges: vi.fn(),
          addRange: vi.fn(),
        };

        return mockSelection as Selection;
      }),
      writable: true,
    });
  }

  if (!document.createRange) {
    document.createRange = vi.fn(() => {
      const range: Partial<Range> = {
        setStart: vi.fn(),
        setEnd: vi.fn(),
        collapse: vi.fn(),
        cloneRange: vi.fn(),
        commonAncestorContainer: document.body,
      };

      return range as Range;
    });
  }
});

describe("DatePicker Component", () => {
  afterEach(cleanup);

  it("renders with placeholder text", () => {
    render(<DatePicker onChange={() => {}} placeholder="Select a date" />);
    const button = screen.getByRole("button", { name: "Select a date" });
    expect(button).toBeInTheDocument();
  });

  it("renders with initialDate if provided", () => {
    const initialDate = new Date(2023, 0, 1);
    render(
      <DatePicker onChange={() => {}} placeholder="Select a date" initialDate={initialDate} />,
    );
    const button = screen.getByRole("button", { name: "01/01/2023" });
    expect(button).toBeInTheDocument();
  });

  it("renders with error styling if error is true", () => {
    render(<DatePicker onChange={() => {}} placeholder="Select a date" error />);

    const button = screen.getByTestId("date-input-button");
    expect(button).toHaveClass("border-danger-600 bg-neutrals-50");
  });

  it("renders as disabled if disabled prop is true", () => {
    render(<DatePicker onChange={() => {}} placeholder="Select a date" disabled />);

    const button = screen.getByTestId("date-input-button");
    expect(button).toBeDisabled();
  });

  it("applies custom className", () => {
    // eslint-disable-next-line tailwindcss/no-custom-classname
    render(<DatePicker onChange={() => {}} placeholder="Select a date" className="custom-class" />);

    const button = screen.getByTestId("date-input-button");
    expect(button).toHaveClass("custom-class");
  });

  it("applies correct border color based on the open state", async () => {
    const user: UserEvent = userEvent.setup();
    render(<DatePicker onChange={() => {}} placeholder="Select a date" />);

    const button = screen.getByTestId("date-input-button");
    expect(button).toHaveClass("border-neutrals-300");
    expect(button).not.toHaveClass("border-text-500");

    await user.click(button!);
    await waitFor(() => {
      expect(button).toHaveClass("border-text-500");
      expect(button).not.toHaveClass("border-neutrals-300");
    });
  });

  it("handles date selection and updates state", async () => {
    const user: UserEvent = userEvent.setup();

    const onChangeMock = vi.fn();
    render(
      <DatePicker
        onChange={onChangeMock}
        placeholder="Select a date"
        initialDate={new Date(2023, 0, 1)}
      />,
    );
    const button = screen.getByRole("button", { name: "01/01/2023" });
    await user.click(button);
    const newDateElement = screen.getByText("15");
    await user.click(newDateElement);

    const expectedDate = new Date(2023, 0, 15);
    await waitFor(() => {
      expect(button).toHaveTextContent(dayjs(expectedDate).format("MM/DD/YYYY"));
    });
  });
});
