import type { ComponentPropsWithoutRef } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "@testing-library/jest-dom";

import { RadioGroup, RadioGroupItem } from "./index";

const renderRadioGroup = (props: ComponentPropsWithoutRef<typeof RadioGroup>) => {
  render(
    <RadioGroup {...props}>
      <RadioGroupItem value="option1" label="Option 1" />
      <RadioGroupItem value="option2" label="Option 2" />
    </RadioGroup>,
  );
};

describe("RadioGroup Component", () => {
  afterEach(cleanup);

  it("renders radio group items", () => {
    renderRadioGroup({});

    expect(screen.getByLabelText("Option 1")).toBeInTheDocument();
    expect(screen.getByLabelText("Option 2")).toBeInTheDocument();
  });

  it("selects a radio group item", () => {
    renderRadioGroup({ defaultValue: "option2" });

    const radioOption2 = screen.getByLabelText("Option 2");
    expect(radioOption2).toBeChecked();
  });

  it("calls onValueChange when selection changes", () => {
    const handleValueChange = vi.fn();
    renderRadioGroup({ onValueChange: handleValueChange });

    const radioOption1 = screen.getByLabelText("Option 1");
    radioOption1.click();

    expect(handleValueChange).toHaveBeenCalledWith("option1");
  });

  it("renders with disabled state", () => {
    render(
      <RadioGroup>
        <RadioGroupItem value="option1" label="Option 1" disabled />
      </RadioGroup>,
    );

    const radioOption1 = screen.getByLabelText("Option 1");
    expect(radioOption1).toBeDisabled();
  });

  it("applies custom className", () => {
    renderRadioGroup({ className: "custom-class" });

    const groupElement = screen.getByRole("radiogroup");
    expect(groupElement).toHaveClass("custom-class");
  });
});
