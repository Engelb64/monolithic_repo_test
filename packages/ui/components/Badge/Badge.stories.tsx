import type { Meta, StoryObj } from "@storybook/react";

import { Badge } from "./index";

export default {
  title: "Components/Badge",
  component: Badge,
  tags: ["autodocs"],
  argTypes: {
    text: {
      control: "text",
      description: "Text displayed inside the badge",
    },
    variant: {
      options: ["success", "error", "neutral", "primary", "accent"],
      control: { type: "select" },
      description: "Color variant of the badge",
    },
    type: {
      options: ["default", "secondary"],
      control: { type: "select" },
      description: "Style type of the badge",
    },
  },
} satisfies Meta<typeof Badge>;

type Story = StoryObj<typeof Badge>;

export const Default: Story = {
  args: {
    text: "Label",
    variant: "neutral",
    type: "default",
  },
};

export const Success: Story = {
  args: {
    text: "Success",
    variant: "success",
    type: "default",
  },
};

export const Error: Story = {
  args: {
    text: "Error",
    variant: "error",
    type: "default",
  },
};

export const Primary: Story = {
  args: {
    text: "Primary ",
    variant: "primary",
    type: "default",
  },
};

export const Accent: Story = {
  args: {
    text: "Accent",
    variant: "accent",
    type: "default",
  },
};

export const SecondarySuccess: Story = {
  args: {
    text: "Secondary Success",
    variant: "success",
    type: "secondary",
  },
};

export const SecondaryError: Story = {
  args: {
    text: "Secondary Error",
    variant: "error",
    type: "secondary",
  },
};

export const SecondaryNeutral: Story = {
  args: {
    text: "Secondary Neutral",
    variant: "neutral",
    type: "secondary",
  },
};

export const SecondaryPrimary: Story = {
  args: {
    text: "Secondary Primary ",
    variant: "primary",
    type: "secondary",
  },
};

export const SecondaryAccent: Story = {
  args: {
    text: "Secondary Accent",
    variant: "accent",
    type: "secondary",
  },
};
