/* eslint-disable class-methods-use-this */
/* eslint-disable function-name/starts-with-verb */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./index";

beforeAll(() => {
  const mockMutationObserver = vi.fn(() => ({
    observe: vi.fn(),
    disconnect: vi.fn(),
    takeRecords: vi.fn(),
  }));
  vi.stubGlobal("MutationObserver", mockMutationObserver);
});
global.ResizeObserver = class {
  observe() {}

  unobserve() {}

  disconnect() {}
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("Tooltip Component", () => {
  it("renders the TooltipTrigger and shows TooltipContent on hover", async () => {
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger data-testid="tooltip-trigger">Hover over me</TooltipTrigger>
          <TooltipContent data-testid="tooltip-content">Tooltip Content</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );

    const trigger = screen.getByTestId("tooltip-trigger");
    expect(trigger).toBeInTheDocument();
    await userEvent.hover(trigger);
    await waitFor(
      () => {
        const tooltipContent = screen.getByTestId("tooltip-content");
        expect(tooltipContent).toBeVisible();
      },
      { timeout: 10000 },
    );
  });

  it("applies custom className to TooltipContent", async () => {
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger data-testid="tooltip-trigger">Hover over me</TooltipTrigger>
          <TooltipContent className="custom-class" data-testid="tooltip-content">
            Tooltip Content
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );

    const trigger = screen.getByTestId("tooltip-trigger");
    await userEvent.hover(trigger);
    await waitFor(() => {
      const tooltipContent = screen.getByTestId("tooltip-content");
      expect(tooltipContent).toHaveClass("custom-class");
    });
  });

  it("renders TooltipContent with a custom sideOffset", async () => {
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger data-testid="tooltip-trigger">Hover over me</TooltipTrigger>
          <TooltipContent sideOffset={10} data-testid="tooltip-content">
            Tooltip Content
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );

    const trigger = screen.getByTestId("tooltip-trigger");
    await userEvent.hover(trigger);
    await waitFor(() => {
      expect(screen.getByTestId("tooltip-content")).toBeVisible();
    });
  });
});
