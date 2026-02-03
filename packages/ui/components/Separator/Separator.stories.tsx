import type { Meta, StoryObj } from "@storybook/react";

import { themeColorOptions } from "../../lib/themeColorsOptions";
import { Separator } from "./index";

export default {
  title: "Components/Separator",
  component: Separator,
  tags: ["autodocs"],
  argTypes: {
    orientation: {
      options: ["horizontal", "vertical"],
      control: {
        type: "select",
      },
    },
    decorative: {
      control: {
        type: "boolean",
      },
    },
    color: {
      options: themeColorOptions,
      control: {
        type: "select",
      },
    },
  },
} satisfies Meta<typeof Separator>;

type Story = StoryObj<typeof Separator>;

export const Default: Story = {
  render: (args) => {
    const { orientation = "horizontal", color = "primary-600", ...rest } = args;
    const isHorizontal = orientation === "horizontal";
    return (
      <div
        className={`flex h-4 w-36 items-center justify-center ${
          isHorizontal ? "flex-col" : "flex-row"
        }`}
      >
        <div>Text 1</div>
        <Separator
          className={`${isHorizontal ? "my-1" : "mx-1"}`}
          orientation={orientation}
          color={color}
          // eslint-disable-next-line react/jsx-props-no-spreading
          {...rest}
        />
        <div>Text 2</div>
      </div>
    );
  },
};

export const Vertical: Story = {
  render: () => (
    <div className="flex h-4 items-center justify-center">
      <div>Text 1</div>
      <Separator className="mx-1" color="primary-600" orientation="vertical" />
      <div>Text 2</div>
    </div>
  ),
};
