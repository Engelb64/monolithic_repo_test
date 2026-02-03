import "../../test/polyfills/dom";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import { useState } from "react";

import type { DropdownOption } from "../Dropdown";
import { MultiDropdown } from "./index";

const OPTIONS: DropdownOption[] = [
  { value: "us", label: "United States" },
  { value: "ca", label: "Canada" },
  { value: "mx", label: "Mexico" },
];

const Wrapper = ({
  value: initial = [],
  onChange,
  placeholder,
}: {
  onChange?: (v: DropdownOption[]) => void;
  placeholder?: string;
  value?: DropdownOption[];
}) => {
  const [value, setValue] = useState<DropdownOption[]>(initial);
  return (
    <MultiDropdown
      options={OPTIONS}
      value={value}
      placeholder={placeholder}
      onChange={(data) => {
        setValue(data as DropdownOption[]);
        onChange?.(data as DropdownOption[]);
      }}
    />
  );
};

describe("MultiDropdown", () => {
  let user: UserEvent;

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

  beforeEach(() => {
    user = userEvent.setup();
  });

  afterEach(cleanup);

  const openMenuByTyping = async (typed: string) => {
    const combo = screen.getByRole("combobox");
    await user.click(combo);
    await user.type(combo, typed);
    return await screen.findByRole("listbox");
  };

  const selectByLabel = async (label: string) => {
    const listbox = await openMenuByTyping(label.slice(0, 2));
    const opt = within(listbox).getByRole("option", { name: label });
    await user.click(opt);
  };

  it("renders with placeholder", () => {
    render(<Wrapper placeholder="Countries" />);
    expect(screen.getByText("Countries")).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toBeInTheDocument();
  });

  it("renders selected values (controlled)", () => {
    render(<MultiDropdown options={OPTIONS} value={[OPTIONS[0]!]} onChange={vi.fn()} />);
    expect(screen.getByText("United States")).toBeInTheDocument();
  });

  it("selects an option and calls onChange", async () => {
    const handleChange = vi.fn();
    render(<Wrapper onChange={handleChange} placeholder="Countries" />);
    await selectByLabel("Canada");
    expect(handleChange).toHaveBeenCalled();
    expect(screen.getByLabelText("Remove Canada")).toBeInTheDocument();
  });

  it("selects multiple options keeping the menu open", async () => {
    const handleChange = vi.fn();
    render(<Wrapper onChange={handleChange} placeholder="Countries" />);
    await selectByLabel("United States");
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await selectByLabel("Mexico");
    expect(handleChange).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText("Remove United States")).toBeInTheDocument();
    expect(screen.getByLabelText("Remove Mexico")).toBeInTheDocument();
  });

  it("does not hide already selected options", async () => {
    render(<Wrapper placeholder="Countries" />);
    await selectByLabel("United States");
    const listbox = await openMenuByTyping("Un");
    expect(within(listbox).getByRole("option", { name: "United States" })).toBeInTheDocument();
  });

  it("removes a tag with its remove button", async () => {
    const handleChange = vi.fn();
    render(<Wrapper value={[OPTIONS[0]!, OPTIONS[1]!]} onChange={handleChange} />);
    const removeBtn = screen.getByLabelText("Remove Canada");
    await user.click(removeBtn);
    expect(handleChange).toHaveBeenCalled();
    expect(screen.queryByText("Canada")).not.toBeInTheDocument();
    expect(screen.getByText("United States")).toBeInTheDocument();
  });

  it("Backspace from the input removes the last tag", async () => {
    const handleChange = vi.fn();
    render(<Wrapper value={[OPTIONS[0]!, OPTIONS[1]!]} onChange={handleChange} />);
    const combo = screen.getByRole("combobox");
    await user.click(combo);
    await user.keyboard("{Backspace}");
    expect(handleChange).toHaveBeenCalled();
    const chips = screen.queryAllByLabelText(/Remove (United States|Canada|Mexico)/);
    expect(chips.length).toBe(1);
  });

  it("closes the menu with Escape", async () => {
    render(<Wrapper placeholder="Countries" />);
    await openMenuByTyping("Un");
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("clear indicator clears all values", async () => {
    const handleChange = vi.fn();
    render(<Wrapper value={[OPTIONS[0]!, OPTIONS[1]!]} onChange={handleChange} />);

    const clear = screen
      .getAllByTestId("icon-container")
      .find((el) => el.classList.contains("bg-neutrals-300"));

    expect(clear).toBeInTheDocument();

    const clearButton = clear?.closest("button");
    expect(clearButton).toBeInTheDocument();

    await user.click(clearButton!);
    expect(handleChange).toHaveBeenCalled();
    expect(screen.queryAllByLabelText(/Remove /)).toHaveLength(0);
  });

  it("aria-expanded toggles true/false when opening/closing", async () => {
    render(<Wrapper placeholder="Countries" />);
    const combo = screen.getByRole("combobox");
    expect(combo).toHaveAttribute("aria-expanded", "false");
    await openMenuByTyping("Un");
    expect(combo).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    expect(combo).toHaveAttribute("aria-expanded", "false");
  });

  it("does not render a dropdown indicator trigger", () => {
    render(<Wrapper placeholder="Countries" />);
    const buttons = screen.queryAllByRole("button");
    expect(buttons.filter((button) => button.dataset.testid !== "icon-container").length).toBe(0);
  });

  it("does not crash when value changes (autoscroll effect)", () => {
    const { rerender } = render(
      <MultiDropdown options={OPTIONS} value={[OPTIONS[0]!]} onChange={vi.fn()} />,
    );
    expect(screen.getByText("United States")).toBeInTheDocument();
    rerender(
      <MultiDropdown options={OPTIONS} value={[OPTIONS[0]!, OPTIONS[2]!]} onChange={vi.fn()} />,
    );
    expect(screen.getByText("Mexico")).toBeInTheDocument();
  });

  it("combobox has minimum ARIA attrs", () => {
    render(<Wrapper placeholder="Countries" />);
    const combo = screen.getByRole("combobox");
    expect(combo).toHaveAttribute("aria-autocomplete", "list");
    expect(combo).toHaveAttribute("aria-haspopup", "true");
  });
});
