import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";

import { RadioGroup, RadioGroupItem } from "./index";

export default {
  title: "Components/RadioGroup",
  component: RadioGroup,
  tags: ["autodocs"],
  argTypes: {
    disabled: {
      control: {
        type: "boolean",
      },
    },
    value: {
      control: "text",
    },
  },
} satisfies Meta<typeof RadioGroup>;

type Story = StoryObj<typeof RadioGroup>;

const RadioGroupExample = () => {
  const [value, setValue] = useState<string>("");

  return (
    <RadioGroup value={value} onValueChange={setValue}>
      <RadioGroupItem value="option1" label="Label 1" />
      <RadioGroupItem value="option2" label="Label 2" />
      <RadioGroupItem value="option3" label="Label 3" />
    </RadioGroup>
  );
};

export const Default: Story = {
  render: () => <RadioGroupExample />,
};

export const Disabled: Story = {
  render: () => (
    <RadioGroup disabled>
      <RadioGroupItem value="option1" label="Label 1" checked />
      <RadioGroupItem value="option2" label="Label 2" />
    </RadioGroup>
  ),
};
