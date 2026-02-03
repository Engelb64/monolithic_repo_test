import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "@testing-library/jest-dom";

import { Calendar } from "./index";

describe("Calendar Component", () => {
  afterEach(cleanup);

  it("renders the Calendar component without crashing", () => {
    render(<Calendar />);
    const calendar = screen.getByRole("grid");
    expect(calendar).toBeInTheDocument();
  });

  it("renders navigation buttons with the correct classes", () => {
    render(<Calendar />);
    const prevButton = screen.getByRole("button", { name: /previous month/i });
    const nextButton = screen.getByRole("button", { name: /next month/i });

    expect(prevButton).toHaveClass(
      "h-7 w-7 bg-transparent border border-solid p-0 opacity-60 hover:opacity-100 focus:opacity-100 border-neutrals-300 rounded-md",
    );
    expect(nextButton).toHaveClass(
      "h-7 w-7 bg-transparent border border-solid p-0 opacity-60 hover:opacity-100 focus:opacity-100 border-neutrals-300 rounded-md",
    );
  });

  it("renders today with the correct class", () => {
    const today = new Date();
    render(<Calendar mode="single" selected={today} />);
    const todayElements = screen.getAllByText(today.getDate().toString());
    const todayElement = todayElements.find((el) => el.getAttribute("aria-selected") === "true");
    expect(todayElement).toBeInTheDocument();
    expect(todayElement).toHaveClass(
      "text-text-50 bg-primary-500 [&:not(aria-selected)]:bg-neutrals-200",
    );
  });
});
