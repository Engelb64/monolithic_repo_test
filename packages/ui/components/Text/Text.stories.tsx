import type { Meta } from "@storybook/react";

import { Text, type TextProps } from ".";
import { themeColorOptions } from "../../lib/themeColorsOptions";

export default {
  title: "Components/Text",
  component: Text,
  tags: ["autodocs"],
  argTypes: {
    variant: {
      options: ["h1", "h2", "body", "large", "medium", "subtext", "small"],
      control: {
        type: "select",
      },
    },
    weight: {
      options: ["extra-bold", "bold", "normal"],
      control: {
        type: "select",
      },
    },
    color: {
      options: themeColorOptions,
      control: {
        type: "select",
      },
    },
    ellipsis: {
      control: "boolean",
    },
  },
} satisfies Meta<typeof Text>;

export const Default = (args: TextProps) => <Text {...args} />;
Default.args = {
  children: "Text",
  variant: "body",
  weight: "normal",
  color: "primary-500",
  ellipsis: false,
};

export const Heading = (args: TextProps) => <Text {...args} />;
Heading.args = {
  children: "Heading",
  variant: "h1",
  weight: "bold",
  color: "secondary-400",
};

export const SubText = (args: TextProps) => <Text {...args} />;
SubText.args = {
  children: "SubText",
  variant: "subtext",
  color: "accent-500",
};

export const Small = (args: TextProps) => <Text {...args} />;
Small.args = {
  children: "Small",
  variant: "small",
  color: "danger-500",
};
