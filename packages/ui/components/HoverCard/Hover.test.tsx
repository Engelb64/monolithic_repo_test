import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import userEvent, { type UserEvent } from "@testing-library/user-event";

import { HoverCard, HoverCardContent, HoverCardTrigger } from "./index";

beforeAll(() => {
  const mockMutationObserver = vi.fn(() => ({
    observe: vi.fn(),
    disconnect: vi.fn(),
    takeRecords: vi.fn(),
  }));

  vi.stubGlobal("MutationObserver", mockMutationObserver);
});

describe("HoverCard Component", () => {
  let user: UserEvent;

  beforeEach(() => {
    user = userEvent.setup();
  });

  afterEach(cleanup);

  const renderHoverCard = (
    contentProps = {},
    triggerText = "Hover me",
    contentText = "HoverCard Content",
  ) => {
    render(
      <HoverCard>
        <HoverCardTrigger>
          <button>{triggerText}</button>
        </HoverCardTrigger>
        <HoverCardContent {...contentProps}>{contentText}</HoverCardContent>
      </HoverCard>,
    );
    return { triggerText, contentText };
  };

  it("renders the trigger and content on hover", async () => {
    const { triggerText, contentText } = renderHoverCard();

    const trigger = screen.getByText(triggerText);
    expect(trigger).toBeInTheDocument();
    expect(screen.queryByText(contentText)).not.toBeInTheDocument();

    await user.hover(trigger);

    await waitFor(() => {
      expect(screen.getByText(contentText)).toBeInTheDocument();
    });

    await user.unhover(trigger);

    await waitFor(() => {
      expect(screen.queryByText(contentText)).not.toBeInTheDocument();
    });
  });

  it("renders with custom alignment and offset", async () => {
    const { triggerText, contentText } = renderHoverCard({ align: "start", sideOffset: 8 });

    const trigger = screen.getByText(triggerText);
    await user.hover(trigger);

    const content = await screen.findByText(contentText);
    expect(content).toBeInTheDocument();
    expect(content).toHaveAttribute("data-align", "start");
  });

  it("keeps content visible when hovered over", async () => {
    const { triggerText, contentText } = renderHoverCard();

    const trigger = screen.getByText(triggerText);
    await user.hover(trigger);

    const content = await screen.findByText(contentText);
    expect(content).toBeInTheDocument();

    await user.hover(content);
    expect(content).toBeInTheDocument();

    await user.unhover(content);

    await waitFor(() => {
      expect(screen.queryByText(contentText)).not.toBeInTheDocument();
    });
  });
});
