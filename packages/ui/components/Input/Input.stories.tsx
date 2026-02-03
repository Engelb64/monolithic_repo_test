import type { Meta, StoryObj } from "@storybook/react";

import { Icon } from "../Icon"; // Adjust this import based on your actual Icon component path
import { Input } from "./index";

export default {
  title: "Components/Input",
  component: Input,
  tags: ["autodocs"],
  argTypes: {
    type: {
      control: {
        type: "text",
      },
    },
    placeholder: {
      control: {
        type: "text",
      },
    },
    icon: {
      control: {
        type: "boolean",
      },
    },
    error: {
      control: {
        type: "text",
      },
    },
  },
} satisfies Meta<typeof Input>;

const Template: StoryObj<typeof Input> = {
  render: (args) => (
    <div className="w-64">
      <Input {...args} />
    </div>
  ),
};

export const DefaultInput: StoryObj<typeof Input> = {
  ...Template,
  args: {
    type: "text",
    placeholder: "Enter text...",
  },
};

export const InputWithIcon: StoryObj<typeof Input> = {
  ...Template,
  args: {
    type: "text",
    placeholder: "Search...",
    icon: <Icon name="Search" size="small" color="text-400" />,
  },
};

export const InputWithError: StoryObj<typeof Input> = {
  ...Template,
  args: {
    type: "text",
    placeholder: "Enter text...",
    error: "Oh no!",
  },
};
