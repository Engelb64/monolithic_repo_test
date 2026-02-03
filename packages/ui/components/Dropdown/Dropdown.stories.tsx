/* eslint-disable react/jsx-props-no-spreading */
import { useCallback, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";

import { Dropdown, type DropdownOption, type DropdownProps } from "./index";

const INITIAL_SLICE_OFFSET = 6;

const meta: Meta<DropdownProps<string>> = {
  title: "Components/Dropdown",
  component: Dropdown,
  tags: ["autodocs"],
  argTypes: {
    onChange: { action: "onChange" },
    onBlur: { action: "onBlur" },
    onInputChange: { action: "onInputChange" },
    enableInfiniteScroll: { control: "boolean" },
    isCreatable: { control: "boolean" },
    isClearable: { control: "boolean" },
    isLoading: { control: "boolean" },
    isSearchable: { control: "boolean" },
    hideDropdownIndicator: { control: "boolean" },
    hideSelectedOptions: { control: "boolean" },
    hasMoreOptions: { control: "boolean" },
    maxMenuHeight: { control: { type: "number" } },
    placeholder: { control: "text" },
    error: { control: "text" },
  },
};
export default meta;

type Story = StoryObj<DropdownProps<string>>;

const allOptions: DropdownOption<string>[] = Array.from({ length: 50 }, (_, i) => ({
  value: `value-${i + 1}`,
  label: `Option ${i + 1}`,
}));
const DropdownStory = (args: DropdownProps<string>) => {
  const [value, setValue] = useState<DropdownOption<string> | null>(null);
  return (
    <Dropdown
      {...args}
      value={value}
      onChange={(opt: DropdownOption<string>) => {
        setValue(opt);
      }}
    />
  );
};

export const Default: Story = {
  args: {
    options: allOptions.slice(0, INITIAL_SLICE_OFFSET),
    value: allOptions[0],
    placeholder: "Select...",
    error: "",
    enableInfiniteScroll: false,
    isCreatable: false,
    isClearable: true,
    isLoading: false,
    isSearchable: true,
    hideDropdownIndicator: false,
    hideSelectedOptions: false,
    maxMenuHeight: 200,
  },
  render: (args) => DropdownStory(args),
};

const InfiniteScrollDropdown: React.FC<DropdownProps<string>> = (args) => {
  const [sliceEnd, setSliceEnd] = useState(INITIAL_SLICE_OFFSET);
  const [options, setOptions] = useState(allOptions.slice(0, sliceEnd));
  const [value, setValue] = useState<DropdownOption<string> | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const fetchMoreOptions = useCallback(() => {
    setIsLoading(true);
    setTimeout(() => {
      const newEnd = sliceEnd + 6;
      setOptions(allOptions.slice(0, newEnd));
      setSliceEnd(newEnd);
      setIsLoading(false);
    }, 1000);
  }, [sliceEnd]);

  return (
    <Dropdown
      {...args}
      options={options}
      value={value}
      isLoading={isLoading}
      onChange={(opt: DropdownOption<string>) => {
        setValue(opt);
      }}
      fetchMoreOptions={fetchMoreOptions}
      hasMoreOptions={sliceEnd < allOptions.length}
    />
  );
};

export const InfiniteScroll: Story = {
  args: {
    placeholder: "Infinite Scroll...",
    error: "",
    enableInfiniteScroll: true,
    isCreatable: false,
    isClearable: true,
    isLoading: false,
    isSearchable: true,
    hideDropdownIndicator: false,
    hideSelectedOptions: false,
    maxMenuHeight: 200,
  },
  render: (args) => <InfiniteScrollDropdown {...args} />,
};
