/* eslint-disable react/jsx-props-no-spreading */
import type { ComponentPropsWithoutRef } from "react";
import type { Meta, StoryObj } from "@storybook/react";

import { Button } from "../Button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./index";

export default {
  title: "Components/Tooltip",
  component: Tooltip,
  tags: ["autodocs"],
  argTypes: {
    children: { control: "text" },
    side: {
      control: { type: "select" },
      options: ["top", "right", "bottom", "left"],
    },
    align: {
      control: { type: "select" },
      options: ["start", "center", "end"],
    },
    sideOffset: { control: "number" },
    alignOffset: { control: "number" },
    avoidCollisions: { control: "boolean" },
    collisionPadding: { control: "number" },
    arrowPadding: { control: "number" },
    sticky: {
      control: { type: "select" },
      options: ["partial", "always"],
    },
    hideWhenDetached: { control: "boolean" },
    className: { control: "text" },
  },
} satisfies Meta<typeof TooltipContent>;

type TooltipProps = ComponentPropsWithoutRef<typeof TooltipContent>;

const TooltipTemplate = ({ children, ...props }: TooltipProps & { children: string }) => (
  <TooltipProvider>
    <Tooltip>
      <TooltipTrigger asChild>
        <Button text="Hover" />
      </TooltipTrigger>
      <TooltipContent {...props}>{children}</TooltipContent>
    </Tooltip>
  </TooltipProvider>
);

export const DefaultTooltip: StoryObj<typeof TooltipContent> = {
  render: (args) => <TooltipTemplate {...args}>{args.children as string}</TooltipTemplate>,
  args: {
    children: "This is a tooltip",
    side: "top",
    align: "center",
    sideOffset: 8,
    alignOffset: 0,
    avoidCollisions: true,
    collisionPadding: 8,
    arrowPadding: 5,
    sticky: "partial",
    hideWhenDetached: false,
    className: "",
  },
};
