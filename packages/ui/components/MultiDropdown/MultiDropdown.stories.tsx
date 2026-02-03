import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import type { MultiValue } from "react-select";

import type { DropdownOption } from "../Dropdown";
import { MultiDropdown, type MultiDropdownProps } from "./index";

export default {
  title: "Components/MultiDropdown",
  component: MultiDropdown,
  tags: ["autodocs"],
  argTypes: {
    options: {
      control: {
        type: "object",
      },
    },
    value: {
      control: {
        type: "object",
      },
    },
    placeholder: {
      control: {
        type: "text",
      },
    },
    isRequired: {
      control: {
        type: "boolean",
      },
    },
    id: {
      control: {
        type: "text",
      },
    },
    label: {
      control: {
        type: "text",
      },
    },
    error: {
      control: {
        type: "text",
      },
    },
    onChange: { action: "onChange" },
  },
} satisfies Meta<typeof MultiDropdown>;

type Story = StoryObj<typeof MultiDropdown>;

const dropdownOptions: DropdownOption[] = [
  { label: "Austin", value: "austin" },
  { label: "Boston", value: "boston" },
  { label: "Los Angeles", value: "los_angeles" },
  { label: "Miami", value: "miami" },
  { label: "New York", value: "new_york" },
  { label: "San Francisco", value: "san_francisco" },
  { label: "Seattle", value: "seattle" },
];

const MultiDropdownTemplate = (args: MultiDropdownProps) => {
  const { id, label, isRequired, error, options, placeholder, value, onChange } = args;
  const [selectedOptions, setSelectedOptions] = useState<MultiValue<DropdownOption>>(value);

  const handleChange = (newValue: MultiValue<DropdownOption>) => {
    setSelectedOptions(newValue);
    onChange(newValue);
  };

  return (
    <div className="p-4">
      <MultiDropdown
        id={id}
        isRequired={isRequired}
        label={label}
        error={error}
        options={options}
        value={selectedOptions}
        onChange={handleChange}
        placeholder={placeholder}
      />
    </div>
  );
};

const Template: Story = {
  render: (args) => <MultiDropdownTemplate {...args} />,
};

export const DefaultMultiDropdown: Story = {
  ...Template,
  args: {
    options: dropdownOptions,
    value: [],
    placeholder: "Select a city",
  },
};

export const WithLabelAndError: Story = {
  ...Template,
  args: {
    id: "cityReference",
    label: "City of reference",
    isRequired: true,
    placeholder: "Select a city",
    error: "this is not a correct city",
    options: dropdownOptions,
    value: [],
  },
};
