import type { Meta, StoryObj } from "@storybook/react";

import { Card } from "../Card";
import { Skeleton } from "./index";

export default {
  title: "Components/SkeletonCard",
  component: Skeleton,
  tags: ["autodocs"],
  argTypes: {
    children: {
      control: {
        type: "text",
      },
    },
    className: {
      control: {
        type: "text",
      },
    },
  },
} satisfies Meta<typeof Skeleton>;

const GraphExample = () => (
  <Card size="large">
    <div className="flex flex-col items-center p-4">
      <div className="flex h-[21.5rem] w-full items-end justify-around">
        <Skeleton className="h-2/5 w-1/6 bg-gray-300" />
        <Skeleton className="h-3/5 w-1/6 bg-gray-300" />
        <Skeleton className="h-4/5 w-1/6 bg-gray-300" />
        <Skeleton className="h-3/5 w-1/6 bg-gray-300" />
        <Skeleton className="h-2/5 w-1/6 bg-gray-300" />
      </div>
    </div>
  </Card>
);

const MockupExample = () => (
  <Card size="large">
    <div className="flex h-[8.25rem] items-start gap-4 p-4">
      <Skeleton className="size-12 rounded-full" />
      <div className="flex w-2/3 flex-col items-start">
        <Skeleton className="mb-2 h-6 w-1/3" />
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="mt-2 h-4 w-1/4" />
      </div>
    </div>
  </Card>
);

const Template: StoryObj<typeof Skeleton> = {
  render: (args) => <div>{args.children}</div>,
};

export const SkeletonGraph: StoryObj<typeof Skeleton> = {
  ...Template,
  args: {
    children: <GraphExample />,
  },
};

export const SkeletonMockup: StoryObj<typeof Skeleton> = {
  ...Template,
  args: {
    children: <MockupExample />,
  },
};
