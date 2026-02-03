import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import userEvent, { type UserEvent } from "@testing-library/user-event";

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./index";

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

describe("DropdownMenu Component", () => {
  afterEach(cleanup);

  it("renders the DropdownMenuTrigger and toggles the menu", async () => {
    const user: UserEvent = userEvent.setup();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Open Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Item 1</DropdownMenuItem>
          <DropdownMenuItem>Item 2</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    const trigger = screen.getByText("Open Menu");
    expect(trigger).toBeInTheDocument();
    expect(screen.queryByText("Item 1")).not.toBeInTheDocument();

    await user.click(trigger);
    expect(screen.getByText("Item 1")).toBeInTheDocument();
    expect(screen.getByText("Item 2")).toBeInTheDocument();
  });

  it("handles DropdownMenuItem interactions", async () => {
    const user: UserEvent = userEvent.setup();
    const onClickMock = vi.fn();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Open Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onClick={onClickMock}>Clickable Item</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    const trigger = screen.getByText("Open Menu");
    await user.click(trigger);
    const menuItem = screen.getByText("Clickable Item");
    await user.click(menuItem);
    expect(onClickMock).toHaveBeenCalled();
  });

  it("renders and toggles DropdownMenuCheckboxItem", async () => {
    const user: UserEvent = userEvent.setup();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Open Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuCheckboxItem checked={false}>Checkbox Item</DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    const trigger = screen.getByText("Open Menu");
    await user.click(trigger);
    const checkboxItem = screen.getByText("Checkbox Item");
    expect(checkboxItem).toBeInTheDocument();
    const indicator = screen.getByTestId("dropdown-checkbox-item");
    expect(indicator).not.toBeChecked();
  });

  it("handles radio group interactions", async () => {
    const user: UserEvent = userEvent.setup();
    const onChangeMock = vi.fn();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Open Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuRadioGroup onValueChange={onChangeMock}>
            <DropdownMenuRadioItem value="1">Option 1</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="2">Option 2</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    const trigger = screen.getByText("Open Menu");
    await user.click(trigger);
    const option1 = screen.getByText("Option 1");
    await user.click(option1);
    expect(onChangeMock).toHaveBeenCalledWith("1");
  });

  it("renders separators and labels", async () => {
    const user: UserEvent = userEvent.setup();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Open Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel>Label</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem>Item</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const trigger = screen.getByText("Open Menu");
    await user.click(trigger);
    const label = screen.getByText("Label");
    const separator = screen.getByRole("separator");
    expect(label).toBeInTheDocument();
    expect(separator).toBeInTheDocument();
  });

  it("renders a shortcut within an item", async () => {
    const user: UserEvent = userEvent.setup();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Open Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>
            Item
            <DropdownMenuShortcut>Ctrl+X</DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const trigger = screen.getByText("Open Menu");
    await user.click(trigger);
    const shortcut = screen.getByText("Ctrl+X");
    expect(shortcut).toBeInTheDocument();
  });

  it("renders and handles submenus correctly", async () => {
    const user = userEvent.setup();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Open Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Main Item 1</DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Open Submenu</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>Sub Item 1</DropdownMenuItem>
              <DropdownMenuItem>Sub Item 2</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuItem>Main Item 2</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const mainTrigger = screen.getByText("Open Menu");
    await user.click(mainTrigger);
    expect(screen.getByText("Main Item 1")).toBeInTheDocument();
    expect(screen.getByText("Open Submenu")).toBeInTheDocument();
    const submenuTrigger = screen.getByText("Open Submenu");
    await user.click(submenuTrigger);
    expect(screen.getByText("Sub Item 1")).toBeInTheDocument();
    expect(screen.getByText("Sub Item 2")).toBeInTheDocument();
  });

  it("applies the inset class to DropdownMenuLabel when the inset prop is true", async () => {
    const user = userEvent.setup();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Open Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel inset>Label with Inset</DropdownMenuLabel>
          <DropdownMenuItem>Item</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    const trigger = screen.getByText("Open Menu");
    await user.click(trigger);
    const label = screen.getByText("Label with Inset");
    expect(label).toHaveClass("pl-8");
  });

  it("applies the inset class when the inset prop is true", async () => {
    const user = userEvent.setup();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Open Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem inset>Main Item with Inset</DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger inset>Submenu Trigger with Inset</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>Sub Item</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const mainTrigger = screen.getByText("Open Menu");
    await user.click(mainTrigger);
    const mainItem = screen.getByText("Main Item with Inset");
    expect(mainItem).toHaveClass("pl-8");
    const submenuTrigger = screen.getByText("Submenu Trigger with Inset");
    expect(submenuTrigger).toHaveClass("pl-8");
  });
});
