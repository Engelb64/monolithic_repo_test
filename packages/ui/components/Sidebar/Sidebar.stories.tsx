import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";

import { Button } from "../Button";
import Sidebar, { type SidebarProps } from "./index";

export default {
  title: "Components/Sidebar",
  component: Sidebar,
  tags: ["autodocs"],
  argTypes: {
    title: {
      control: {
        type: "text",
      },
    },
    description: {
      control: {
        type: "text",
      },
    },
    children: {
      control: {
        type: "text",
      },
    },
    steps: {
      control: {
        type: "object",
      },
    },
    currentStep: {
      control: {
        type: "number",
      },
    },
    actionButtons: {
      control: {
        type: "object",
      },
    },
    open: {
      control: {
        type: "boolean",
      },
    },
    onClose: { action: "onClose" },
  },
} satisfies Meta<typeof Sidebar>;

type Story = StoryObj<typeof Sidebar>;

const buttons = [
  <Button key="back" variant="secondary" size="large" text="Back" onClick={() => {}} />,
  <Button key="next" variant="primary" size="large" text="Next" onClick={() => {}} />,
];

const SidebarTemplate = ({
  title,
  description,
  children,
  steps,
  currentStep,
  actionButtons,
  open,
  onClose,
  hideSeparator,
}: SidebarProps) => {
  const [isOpen, setIsOpen] = useState(Boolean(open));

  const openSidebar = () => setIsOpen(true);
  const closeSidebar = () => {
    setIsOpen(false);
    onClose();
  };

  return (
    <>
      <Button onClick={openSidebar} variant="primary" text="Open Sidebar" />
      <Sidebar
        title={title}
        description={description}
        steps={steps}
        currentStep={currentStep}
        open={isOpen}
        onClose={closeSidebar}
        actionButtons={actionButtons}
        hideSeparator={hideSeparator}
      >
        {children}
      </Sidebar>
    </>
  );
};

const Template: Story = {
  render: (args) => <SidebarTemplate {...args} />,
};

export const DefaultSidebar: Story = {
  ...Template,
  args: {
    title: "Sidebar Title",
    description: "This is the sidebar description.",
    children: (
      <div>
        <p>Here is some content inside the sidebar.</p>
      </div>
    ),
    steps: [],
    currentStep: 0,
    open: false,
    actionButtons: buttons,
  },
};

export const StepBasedSidebar: Story = {
  ...Template,
  args: {
    title: "Step Based Sidebar",
    description: "This sidebar includes a step indicator.",
    children: (
      <div>
        <p>Here is some content for step-based navigation.</p>
      </div>
    ),
    steps: ["Step 1", "Step 2", "Step 3"],
    currentStep: 1,
    open: false,
    actionButtons: buttons,
  },
};
