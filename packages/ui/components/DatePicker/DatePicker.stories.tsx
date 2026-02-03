import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "@storybook/test";
import dayjs from "dayjs";

import { DatePicker } from ".";

export default {
  title: "Components/DatePicker",
  component: DatePicker,
  tags: ["autodocs"],
  argTypes: {
    initialDate: {
      control: {
        type: "date",
      },
    },
    placeholder: {
      control: {
        type: "text",
      },
    },
    error: {
      control: {
        type: "boolean",
      },
    },
    onChange: {
      control: {
        type: "object",
      },
    },
    disableSelection: {
      control: {
        type: "object",
      },
    },
  },
} satisfies Meta<typeof DatePicker>;

type Story = StoryObj<typeof DatePicker>;

const now = dayjs().toDate();

export const Default: Story = {
  args: {
    onChange: fn(),
  },
};

export const WithDefaultDate: Story = {
  args: {
    initialDate: now,
    onChange: fn(),
    placeholder: "Add date",
  },
};

export const WithDisabledDateRange: Story = {
  args: {
    onChange: fn(),
    disableSelection: {
      before: dayjs().add(1, "day").toDate(),
    },
    placeholder: "Add date",
  },
};
