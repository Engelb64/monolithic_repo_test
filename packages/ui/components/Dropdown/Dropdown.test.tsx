/* eslint-disable no-restricted-syntax */
/* eslint-disable class-methods-use-this */
/* eslint-disable function-name/starts-with-verb */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import { Dropdown, type DropdownOption } from "./index";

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

  class MockIntersectionObserver {
    static instances: MockIntersectionObserver[] = [];

    constructor(public cb: (entries: { isIntersecting: boolean; target: Element }[]) => void) {
      MockIntersectionObserver.instances.push(this);
    }

    observe() {}

    unobserve() {}

    disconnect() {}

    static _triggerAll() {
      for (const inst of MockIntersectionObserver.instances) {
        inst.cb([{ isIntersecting: true, target: document.createElement("div") }]);
      }
    }
  }
  // @ts-expect-error
  globalThis.IntersectionObserver = MockIntersectionObserver;
});

describe("Dropdown Component", () => {
  let user: UserEvent;
  const options: DropdownOption<string>[] = [
    { value: "1", label: "Option 1" },
    { value: "2", label: "Option 2" },
  ];

  beforeEach(() => {
    user = userEvent.setup();
  });

  afterEach(cleanup);

  const openMenu = async (placeholder = "Select...") => {
    const combo = screen.getByLabelText(placeholder);
    combo.focus();
    fireEvent.keyDown(combo, { key: "ArrowDown", code: "ArrowDown" });
    await waitFor(() => {
      const all = screen.queryAllByText(/Option \d/);
      expect(all.length).toBeGreaterThan(0);
    });
    return combo;
  };

  it("render placeholder", () => {
    render(<Dropdown options={options} placeholder="Select..." />);
    expect(screen.getByText("Select...")).toBeInTheDocument();
  });

  it("show error", () => {
    render(<Dropdown options={options} error="Error test" />);
    expect(screen.getByText("Error test")).toBeInTheDocument();
  });

  it("render loader icon if it has isLoading", () => {
    render(<Dropdown options={options} isLoading />);
    const loadingByAria = screen.queryByLabelText("Loading");
    const loadingByTestId = screen.queryByTestId("loading-icon");
    expect(loadingByAria || loadingByTestId).toBeInTheDocument();
  });

  it("shows disabled icon when isDisabled", () => {
    render(<Dropdown options={options} placeholder="Select..." isDisabled />);
    expect(screen.getByTestId("disabled-icon")).toBeInTheDocument();
  });

  it("allows clearing value with isClearable", async () => {
    const handleChange = vi.fn();
    render(
      <Dropdown
        options={options}
        isClearable
        value={{ value: "1", label: "Option 1" }}
        onChange={handleChange}
      />,
    );
    const clearBtn = screen.getAllByTitle("Clear")[0];
    if (clearBtn) {
      await user.click(clearBtn);
      expect(handleChange).toHaveBeenCalledWith(null, expect.anything());
    }
  });

  it("clears with keyboard when isClearable", async () => {
    const handleChange = vi.fn();
    render(
      <Dropdown
        options={options}
        isClearable
        value={{ value: "2", label: "Option 2" }}
        onChange={handleChange}
      />,
    );
    const clearBtn = screen.getAllByTitle("Clear")[0];
    if (clearBtn) {
      clearBtn.focus();
      await user.keyboard("{Enter}");
      expect(handleChange).toHaveBeenCalledWith(null, expect.anything());
    }
  });

  it("calls onChange when selecting an option", async () => {
    const handleChange = vi.fn();
    render(<Dropdown options={options} onChange={handleChange} placeholder="Select..." />);
    await openMenu("Select...");
    const [opt] = await screen.findAllByText("Option 2");
    if (opt) {
      await user.click(opt);
      expect(handleChange).toHaveBeenCalled();
    }
  });

  it("hides dropdown indicator when hideDropdownIndicator is true", async () => {
    render(<Dropdown options={options} placeholder="Select..." hideDropdownIndicator />);
    await openMenu("Select...");
    expect(screen.queryByTestId("chevron-down")).not.toBeInTheDocument();
    expect(screen.queryByTestId("chevron-up")).not.toBeInTheDocument();
  });

  it("renders chevron down/up depending on menuIsOpen", async () => {
    render(<Dropdown options={options} placeholder="Select..." />);
    await openMenu("Select...");
    expect(await screen.findByTestId("chevron-up")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.getByTestId("chevron-down")).toBeInTheDocument();
  });

  it("isCreatable allows typing and does not crash", async () => {
    render(<Dropdown options={options} isCreatable placeholder="Select..." />);
    await openMenu("Select...");
    const combo = screen.getByLabelText("Select...");
    await user.type(combo, "My value");
    expect(combo).toBeInTheDocument();
  });

  it("inputEditable calls onInputChange with the typed value", async () => {
    const onInputChange = vi.fn();
    render(
      <Dropdown
        options={options}
        inputEditable
        onInputChange={onInputChange}
        placeholder="Editable..."
      />,
    );
    await openMenu("Editable...");
    const combo = screen.getByLabelText("Editable...");
    await user.type(combo, "Hello");
    expect(onInputChange).toHaveBeenLastCalledWith("Hello");
  });

  it("onBlur is fired", async () => {
    const onBlur = vi.fn();
    render(<Dropdown options={options} onBlur={onBlur} placeholder="Blur..." />);
    const combo = await openMenu("Blur...");
    fireEvent.blur(combo);
    await waitFor(() => expect(onBlur).toHaveBeenCalled());
  });

  it("infinite scroll triggers fetchMoreOptions when sentinel intersects", async () => {
    const fetchMore = vi.fn();
    render(
      <Dropdown
        options={options}
        enableInfiniteScroll
        hasMoreOptions
        fetchMoreOptions={fetchMore}
        placeholder="Infinite..."
      />,
    );
    await openMenu("Infinite...");
    (globalThis.IntersectionObserver as any)?._triggerAll?.();
    expect(fetchMore).toHaveBeenCalled();
  });

  it("does not call fetchMoreOptions if isLoading or !hasMoreOptions", async () => {
    const fetchMore = vi.fn();
    render(
      <Dropdown
        options={options}
        enableInfiniteScroll
        hasMoreOptions={false}
        fetchMoreOptions={fetchMore}
        isLoading
        placeholder="Infinite..."
      />,
    );
    await openMenu("Infinite...");
    (globalThis.IntersectionObserver as any)?._triggerAll?.();
    expect(fetchMore).not.toHaveBeenCalled();
  });

  it("applies maxMenuHeight to MenuList container", async () => {
    render(<Dropdown options={options} maxMenuHeight={123} placeholder="Height..." />);
    await openMenu("Height...");
    const [opt] = await screen.findAllByText("Option 1");
    const menuList = opt?.closest(".overflow-y-auto") as HTMLElement | null;
    expect(menuList).toBeTruthy();
    expect(menuList).toHaveStyle({ maxHeight: "123px" });
  });

  it("does not render the ClearIndicator or clear the value when disabled", async () => {
    const handleChange = vi.fn();

    render(
      <Dropdown
        options={options}
        isClearable
        isDisabled
        value={{ value: "1", label: "Option 1" }}
        onChange={handleChange}
        placeholder="Disabled..."
      />,
    );

    expect(screen.queryByTitle("Clear")).toBeNull();
    expect(screen.getByText("Option 1")).toBeInTheDocument();
    expect(handleChange).not.toHaveBeenCalled();
  });

  it("renders the ClearIndicator button with its X icon", () => {
    render(
      <Dropdown
        options={options}
        isClearable
        value={{ value: "1", label: "Option 1" }}
        placeholder="Icon..."
      />,
    );

    const [clearBtn] = screen.getAllByTitle("Clear");
    if (clearBtn) expect(clearBtn.querySelector("svg")).toBeInTheDocument();
  });
  it("clears the value when ClearIndicator is focused and Enter is pressed", async () => {
    const handleChange = vi.fn();

    render(
      <Dropdown
        options={options}
        isClearable
        value={{ value: "1", label: "Option 1" }}
        onChange={handleChange}
        placeholder="Enter‑to‑clear"
      />,
    );

    const [clearBtn] = screen.getAllByTitle("Clear");
    if (clearBtn) {
      clearBtn.focus();

      await user.keyboard("{Enter}");
      expect(handleChange).toHaveBeenCalledWith(null, expect.anything());
    }
  });
  it("clears the value when ClearIndicator is focused and Space is pressed", async () => {
    const handleChange = vi.fn();

    render(
      <Dropdown
        options={options}
        isClearable
        value={{ value: "1", label: "Option 1" }}
        onChange={handleChange}
        placeholder="Space‑to‑clear"
      />,
    );

    const [clearBtn] = screen.getAllByTitle("Clear");
    if (clearBtn) {
      clearBtn.focus();

      await user.keyboard(" ");
      expect(handleChange).toHaveBeenCalledWith(null, expect.anything());
    }
  });

  it("should announce the accessible name with selected value", () => {
    const testOptions: DropdownOption<string>[] = [
      { value: "AB", label: "Alberta" },
      { value: "BC", label: "British Columbia" },
    ];

    render(
      <Dropdown
        options={testOptions}
        value={{ value: "AB", label: "Alberta" }}
        placeholder="Province"
        ariaLabel="Province, Alberta"
        id="shipping-preference-state-dropdown"
      />,
    );

    const dropdown = screen.getByLabelText("Province, Alberta");
    expect(dropdown).toBeInTheDocument();
    // The aria-label should contain both the label and selected value
    expect(dropdown).toHaveAttribute("aria-label", "Province, Alberta");
  });

  it("should announce accessible name without selected value when no value is provided", () => {
    const testOptions: DropdownOption<string>[] = [
      { value: "AB", label: "Alberta" },
      { value: "BC", label: "British Columbia" },
    ];

    render(
      <Dropdown
        options={testOptions}
        placeholder="Province"
        ariaLabel="Province"
        id="shipping-preference-state-dropdown"
      />,
    );

    const dropdown = screen.getByLabelText("Province");
    expect(dropdown).toBeInTheDocument();
    // The aria-label should contain only the label when no value is selected
    expect(dropdown).toHaveAttribute("aria-label", "Province");
  });
});
