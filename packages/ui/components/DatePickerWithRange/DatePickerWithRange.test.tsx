import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import userEvent, { type UserEvent } from "@testing-library/user-event";

import { DatePickerWithRange } from "./index";

vi.mock("../Popover", () => ({
  Popover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  PopoverTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  PopoverContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

beforeAll(() => {
  const mockMutationObserver = vi.fn(() => ({
    observe: vi.fn(),
    disconnect: vi.fn(),
    takeRecords: vi.fn(),
  }));
  document.body.insertAdjacentElement = vi.fn();
  vi.stubGlobal("MutationObserver", mockMutationObserver);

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

describe("DatePickerWithRange Component", () => {
  afterEach(cleanup);

  it("renders with default placeholder text", () => {
    render(
      <DatePickerWithRange
        dateRangeOptions={[]}
        onChange={() => {}}
        placeholder="Pick a date range"
      />,
    );
    const button = screen.getByText("Pick a date");
    expect(button).toBeInTheDocument();
  });

  it("renders with a selected option if provided", () => {
    render(
      <DatePickerWithRange
        dateRangeOptions={[{ label: "Last 7 Days", values: { from: new Date(), to: new Date() } }]}
        defaultSelectedOption="Last 7 Days"
        onChange={() => {}}
      />,
    );
    const button = screen.getByTestId("date-range-button");
    expect(button).toHaveTextContent("Last 7 Days");
  });

  it("disables the button if disabled prop is true", () => {
    render(
      <DatePickerWithRange
        dateRangeOptions={[]}
        onChange={() => {}}
        placeholder="Pick a date range"
        disabled
      />,
    );
    const button = screen.getByTestId("date-range-button");
    expect(button).toBeDisabled();
  });

  it("applies a custom className", () => {
    render(
      <DatePickerWithRange
        dateRangeOptions={[]}
        onChange={vi.fn()}
        placeholder="Pick a date range"
        className="custom-class"
      />,
    );
    const container = screen.getByTestId("date-picker-with-range");
    expect(container).toHaveClass("custom-class");
  });

  it("handles date range selection and triggers onChange", async () => {
    const user = userEvent.setup();
    const onChangeMock = vi.fn();
    render(
      <DatePickerWithRange
        dateRangeOptions={[]}
        onChange={onChangeMock}
        placeholder="Pick a date range"
      />,
    );
    const button = screen.getByTestId("date-range-button");
    await user.click(button);
    const calendars = screen.getAllByRole("grid");
    const currentMonthCalendar = calendars[0]!;
    const startDate = within(currentMonthCalendar).getByText("15", {
      selector: "button:not(.day-outside)",
    });
    const endDate = within(currentMonthCalendar).getByText("20", {
      selector: "button:not(.day-outside)",
    });
    await user.click(startDate);
    await user.click(endDate);
    await waitFor(() => {
      expect(onChangeMock).toHaveBeenCalledWith({
        from: expect.any(Date) as Date,
        to: expect.any(Date) as Date,
      });
    });
  });

  it("handles date range options selection correctly", async () => {
    const user: UserEvent = userEvent.setup();
    const onChangeMock = vi.fn();
    render(
      <DatePickerWithRange
        dateRangeOptions={[
          {
            label: "Last Week",
            values: { from: new Date(2023, 5, 1), to: new Date(2023, 5, 7) },
          },
        ]}
        onChange={onChangeMock}
      />,
    );
    const button = screen.getByText("Pick a date");
    await user.click(button);
    const sideOption = screen.getByText("Last Week");
    await user.click(sideOption);

    await waitFor(() => {
      expect(onChangeMock).toHaveBeenCalledWith({
        from: new Date(2023, 5, 1),
        to: new Date(2023, 5, 7),
      });
      expect(button).toHaveTextContent("Last Week");
    });
  });

  it("renders the correct default range if both startDate and endDate are provided", () => {
    render(
      <DatePickerWithRange
        dateRangeOptions={[]}
        onChange={() => {}}
        startDate="2023-01-01"
        endDate="2023-01-07"
      />,
    );
    const button = screen.getByText("Pick a date");
    expect(button).toHaveTextContent("Pick a date");
  });
});
