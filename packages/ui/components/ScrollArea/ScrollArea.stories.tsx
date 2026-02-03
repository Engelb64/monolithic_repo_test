import type { Meta, StoryObj } from "@storybook/react";

import { Card } from "../Card";
import { ScrollArea } from "./index";

export default {
  title: "Components/ScrollArea",
  component: ScrollArea,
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
} satisfies Meta<typeof ScrollArea>;

type ContentExampleProps = {
  noWrap: boolean;
};

const ContentExample = ({ noWrap }: ContentExampleProps) => (
  <Card size="large">
    <ScrollArea className="h-64 w-[50rem]">
      <div className={`p-4 ${noWrap ? "whitespace-nowrap" : ""}`}>
        {Array.from({ length: 20 }, (_, i) => (
          <p key={i}>
            Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor
            incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud
            exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure
            dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.
            Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt
            mollit anim id est laborum.
          </p>
        ))}
      </div>
    </ScrollArea>
  </Card>
);

const Template: StoryObj<typeof ScrollArea> = {
  render: (args) => <ScrollArea {...args}>{args.children}</ScrollArea>,
};

export const DefaultScroll: StoryObj<typeof ScrollArea> = {
  ...Template,
  args: {
    children: <ContentExample noWrap={false} />,
  },
};

export const WithHorizontalScroll: StoryObj<typeof ScrollArea> = {
  ...Template,
  args: {
    children: <ContentExample noWrap />,
  },
};
