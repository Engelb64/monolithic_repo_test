import type { Meta } from "@storybook/react";

import { Switch, type SwitchProps } from "./index";

export default {
  title: "Components/Switch",
  component: Switch,
  tags: ["autodocs"],
  argTypes: {
    size: {
      options: ["large", "small"],
      control: {
        type: "select",
      },
    },
    label: {
      control: "text",
    },
    labelPosition: {
      options: ["left", "right"],
      control: {
        type: "select",
      },
    },
    disabled: {
      control: {
        type: "boolean",
      },
    },
  },
} satisfies Meta<typeof Switch>;

export const Default = (args: SwitchProps) => <Switch {...args} />;
Default.args = {
  size: "small",
  label: "Label",
  labelPosition: "right",
  disabled: false,
};

export const LargeWithLeftLabel = (args: SwitchProps) => <Switch {...args} />;
LargeWithLeftLabel.args = {
  size: "large",
  label: "Label Left",
  labelPosition: "left",
};

export const LargeWithNoLabel = (args: SwitchProps) => <Switch {...args} />;
LargeWithNoLabel.args = {
  size: "large",
};

export const SmallWithNoLabel = (args: SwitchProps) => <Switch {...args} />;
SmallWithNoLabel.args = {
  size: "small",
};

export const Disabled = (args: SwitchProps) => <Switch {...args} />;
Disabled.args = {
  size: "large",
  label: "Disabled",
  labelPosition: "right",
  disabled: true,
};
