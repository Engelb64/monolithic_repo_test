import type { Meta, StoryObj } from "@storybook/react";

import { Icon } from ".";
import { themeColorOptions } from "../../lib/themeColorsOptions";
import * as Icons from "./icons";

export default {
  title: "Components/Icon",
  component: Icon,
  tags: ["autodocs"],
  argTypes: {
    name: {
      options: Object.keys(Icons),
      control: {
        type: "select",
        labels: { undefined: "None", ...themeColorOptions },
      },
    },
    background: {
      options: [undefined, ...themeColorOptions],
      control: {
        type: "select",
      },
    },
    color: {
      options: ["default", ...themeColorOptions],
      control: {
        type: "select",
      },
    },
    size: {
      options: ["xsmall", "small", "medium", "large"],
      control: {
        type: "select",
      },
    },
  },
} satisfies Meta<typeof Icon>;

type Story = StoryObj<typeof Icon>;

export const Default: Story = {
  args: {
    name: "DollarSign",
    color: "success-600",
    size: "large",
  },
};

export const NoBackground: Story = {
  args: {
    name: "DollarSign",
    color: "primary-500",
    size: "medium",
  },
};

export const MediumWithBackground: Story = {
  args: {
    name: "CarFront",
    background: "secondary-200",
    color: "success-600",
    size: "medium",
  },
};
