import type { Meta } from "@storybook/react";

import * as Icons from "../Icon/icons";
import { Button, type ButtonProps } from "./index";

export default {
  title: "Components/Button",
  component: Button,
  tags: ["autodocs"],
  argTypes: {
    variant: {
      options: ["primary", "secondary", "ghost", "link", "destructive", "subtle"],
      control: {
        type: "select",
      },
    },
    size: {
      options: ["large", "medium", "small", "xsmall"],
      control: {
        type: "select",
      },
    },
    shape: {
      options: ["rectangular", "pill"],
      control: {
        type: "select",
      },
    },
    iconName: {
      options: Object.keys(Icons),
      control: {
        type: "select",
      },
    },
    iconNameRight: {
      options: Object.keys(Icons),
      control: {
        type: "select",
      },
    },
    iconPosition: {
      options: ["left", "right", "only", "both"],
      control: {
        type: "select",
      },
    },
    isLoading: {
      control: {
        type: "boolean",
      },
    },
    disabled: {
      control: {
        type: "boolean",
      },
    },
    text: {
      control: "text",
    },
  },
} satisfies Meta<typeof Button>;

export const Default = (args: ButtonProps) => <Button {...args} />;
Default.args = {
  variant: "primary",
  size: "large",
  shape: "rectangular",
  text: "Button",
  isLoading: false,
  disabled: false,
};

export const WithIconLeft = (args: ButtonProps) => <Button {...args} />;
WithIconLeft.args = {
  variant: "secondary",
  size: "medium",
  shape: "rectangular",
  iconName: "Check",
  iconPosition: "left",
  text: "Button",
};

export const WithIconRight = (args: ButtonProps) => <Button {...args} />;
WithIconRight.args = {
  variant: "destructive",
  size: "medium",
  shape: "rectangular",
  iconNameRight: "ChevronUp",
  iconPosition: "right",
  text: "Button",
};

export const IconOnlySquare = (args: ButtonProps) => <Button {...args} />;
IconOnlySquare.args = {
  variant: "primary",
  size: "medium",
  shape: "rectangular",
  iconName: "Check",
  iconPosition: "only",
};

export const IconOnlyCircle = (args: ButtonProps) => <Button {...args} />;
IconOnlyCircle.args = {
  variant: "primary",
  size: "medium",
  shape: "pill",
  iconName: "Plus",
  iconPosition: "only",
};

export const Link = (args: ButtonProps) => <Button {...args} />;
Link.args = {
  variant: "link",
  size: "large",
  shape: "rectangular",
  text: "Link",
  href: "http://getcenter.com",
  target: "_blank",
  rel: "noopener noreferrer",
};

export const Loading = (args: ButtonProps) => <Button {...args} />;
Loading.args = {
  variant: "primary",
  size: "medium",
  shape: "rectangular",
  isLoading: true,
  text: "Button",
};

export const Disabled = (args: ButtonProps) => <Button {...args} />;
Disabled.args = {
  variant: "primary",
  size: "medium",
  shape: "rectangular",
  disabled: true,
  text: "Disabled Button",
};

export const WithIconLeftAndRight = (args: ButtonProps) => <Button {...args} />;
WithIconLeftAndRight.args = {
  variant: "secondary",
  size: "medium",
  shape: "pill",
  iconName: "CalendarDays",
  iconNameRight: "ChevronUp",
  iconPosition: "both",
  text: "Last 12 Months",
};
