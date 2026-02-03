import type { Meta, StoryObj } from "@storybook/react";

import { Button } from "../Button";
import { Card } from "./index";

export default {
  title: "Components/Card",
  component: Card,
  tags: ["autodocs"],
  argTypes: {
    size: {
      options: ["small", "medium", "large"],
      control: {
        type: "select",
      },
    },
    title: {
      control: "text",
    },
    children: {
      control: "text",
    },
    variant: {
      control: "radio",
    },
    focusTrap: {
      control: "boolean",
    },
    initialFocus: {
      control: "text",
    },
  },
} satisfies Meta<typeof Card>;

type Story = StoryObj<typeof Card>;

export const Small: Story = {
  args: {
    size: "small",
    title: "Small Card",
    children: <p>This is a small card.</p>,
  },
  decorators: [
    (Story) => (
      <div className="grid grid-cols-12 gap-4">
        <Story />
      </div>
    ),
  ],
};

export const Medium: Story = {
  args: {
    size: "medium",
    title: "Medium Card",
    children: <p>This is a medium card.</p>,
  },
  decorators: [
    (Story) => (
      <div className="grid grid-cols-12 gap-4">
        <Story />
      </div>
    ),
  ],
};

export const Large: Story = {
  args: {
    size: "large",
    title: "Large Card",
    children: <p>This is a large card.</p>,
  },
  decorators: [
    (Story) => (
      <div className="grid grid-cols-12 gap-4">
        <Story />
      </div>
    ),
  ],
};

export const Section: Story = {
  args: {
    size: "large",
    title: "Section card Card",
    children: <p>This is a section card.</p>,
    variant: "section",
  },
  decorators: [
    (Story) => (
      <div className="grid grid-cols-12 gap-4">
        <Story />
      </div>
    ),
  ],
};
export const MultipleCards: Story = {
  render: () => (
    <div className="grid grid-cols-12 gap-4">
      <Card size="small" title="Small Card 1" aria-label="Small Card 1">
        <p>Content for small card</p>
      </Card>
      <Card size="small" title="Small Card 2" aria-label="Small Card 2">
        <p>Content for small card</p>
      </Card>
      <Card size="small" title="Small Card 3" aria-label="Small Card 3">
        <p>Content for small card</p>
      </Card>
      <Card size="small" title="Small Card 4" aria-label="Small Card 4">
        <p>Content for small card</p>
      </Card>
      <Card size="medium" title="Medium Card 1" aria-label="Medium Card 1">
        <p>Content for medium card</p>
      </Card>
      <Card size="medium" title="Medium Card 2" aria-label="Medium Card 2">
        <p>Content for medium card</p>
      </Card>
      <Card size="medium" title="Medium Card 3" aria-label="Medium Card 3">
        <p>Content for medium card</p>
      </Card>
      <Card size="large" title="Large Card 1" aria-label="Large Card 1">
        <p>Content for large card</p>
      </Card>
      <Card size="large" title="Large Card 2" aria-label="Large Card 2">
        <p>Content for large card</p>
      </Card>
    </div>
  ),
};

export const KeyboardNavigation: Story = {
  args: {
    size: "medium",
    title: "Keyboard Navigation",
    focusTrap: true,
    initialFocus: '[data-first="true"]',
    children: (
      <>
        <p>Press Tab to move focus between buttons:</p>
        <div className="flex gap-2">
          <Button
            data-first="true"
            text="Button 1"
            className="rounded bg-blue-600 px-3 py-1 text-white focus:outline-none focus:ring-2 focus:ring-blue-400"
          />
          <Button
            text="Button 2"
            className="rounded bg-green-600 px-3 py-1 text-white focus:outline-none focus:ring-2 focus:ring-green-400"
          />
          <Button
            text="Button 3"
            className="rounded bg-red-600 px-3 py-1 text-white focus:outline-none focus:ring-2 focus:ring-red-400"
          />
        </div>
      </>
    ),
  },
  decorators: [(Story) => <Story />],
};
