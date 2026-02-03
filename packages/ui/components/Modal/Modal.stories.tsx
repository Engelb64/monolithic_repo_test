import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";

import { Button } from "../Button";
import { Input } from "../Input";
import { Label } from "../Label";
import { Modal, type ModalProps } from "./index";

export default {
  title: "Components/Modal",
  component: Modal,
  tags: ["autodocs"],
  argTypes: {
    title: {
      control: {
        type: "text",
      },
    },
    subtitle: {
      control: {
        type: "text",
      },
    },
    currentStep: {
      control: {
        type: "number",
      },
    },
    steps: {
      control: {
        type: "object",
      },
    },
    children: {
      control: {
        type: "text",
      },
    },
    open: {
      control: {
        type: "boolean",
      },
    },
    closeModal: { action: "closeModal" },
    showCloseButton: {
      control: {
        type: "boolean",
      },
    },
  },
} satisfies Meta<typeof Modal>;

type Story = StoryObj<typeof Modal>;

const buttons = [
  <Button key="secondary" variant="secondary" size="large" text="Cancel" onClick={() => {}} />,
  <Button key="primary" variant="primary" size="large" text="Save" onClick={() => {}} />,
];

const ModalTemplate = (args: ModalProps) => {
  const { open } = args;
  const [isOpen, setIsOpen] = useState(Boolean(open));

  const openModal = () => setIsOpen(true);
  const closeModal = () => {
    setIsOpen(false);
  };

  return (
    <>
      <Button
        onClick={openModal}
        variant="primary"
        text="Open Modal"
        iconPosition="left"
        iconName="Plus"
      />
      <Modal {...args} open={isOpen} closeModal={closeModal} actionButtons={buttons} />
    </>
  );
};

const Template: Story = {
  render: (args) => <ModalTemplate {...args} />,
};

export const DefaultModal: Story = {
  ...Template,
  args: {
    title: "Title of the modal",
    subtitle: "Subtitle of the modal",
    showCloseButton: false,
    open: false,
  },
};

export const StepBasedModal: Story = {
  ...Template,
  args: {
    title: "Title",
    subtitle: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod.",
    showCloseButton: true,
    steps: ["Step 1", "Step 2", "Step 3"],
    currentStep: 0,
    open: false,
    children: (
      <div className="mb-[2rem] w-[95%]">
        <Label>View name</Label>
        <Input placeholder="Name the label" />
      </div>
    ),
  },
};

export const WidthModal: Story = {
  ...Template,
  args: {
    title: "Modal with custom width",
    subtitle: "This modal demonstrates different width options.",
    showCloseButton: true,
    width: "large",
    open: false,
    children: (
      <div>
        <p>Custom width modal.</p>
        <p>Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod</p>
      </div>
    ),
  },
};

export const HeightModal: Story = {
  ...Template,
  args: {
    title: "Modal with custom height",
    subtitle: "This modal demonstrates different height options.",
    showCloseButton: true,
    height: "large",
    open: false,
  },
};

export const LeadingIcon: Story = {
  ...Template,
  args: {
    title: "Modal with custom height",
    subtitle: "This modal demonstrates different height options.",
    showCloseButton: true,
    height: "large",
    open: false,
  },
};

export const FullFeatureModal: Story = {
  ...Template,
  args: {
    title: "Full Feature Modal",
    subtitle: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod.",
    showCloseButton: true,
    steps: ["Step 1", "Step 2", "Step 3"],
    currentStep: 1,
    warning: "This is a warning message!",
    children: (
      <div className="mb-[2rem] w-[95%]">
        <p>Custom content inside the modal.</p>
        <p>Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod</p>
      </div>
    ),
    actionButtons: [
      <Button key="secondary" variant="secondary" size="large" text="Cancel" onClick={() => {}} />,
      <Button key="primary" variant="primary" size="large" text="Save" onClick={() => {}} />,
    ],
    open: false,
  },
};

export const FullScreenStepBasedModal: Story = {
  ...Template,
  args: {
    title: "FullScreen Step-Based Modal",
    subtitle: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod.",
    showCloseButton: true,
    steps: ["Step 1", "Step 2", "Step 3"],
    currentStep: 1,
    children: (
      <div className="mb-[2rem] w-[95%]">
        <p>Custom content inside the modal.</p>
        <p>Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod</p>
      </div>
    ),
    actionButtons: [
      <Button key="secondary" variant="secondary" size="large" text="Cancel" onClick={() => {}} />,
      <Button key="primary" variant="primary" size="large" text="Save" onClick={() => {}} />,
    ],
    height: "full",
    width: "full",
    layout: "horizontal",
    open: false,
  },
};
