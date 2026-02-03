"use client";

import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "@storybook/test";
import dayjs from "dayjs";

import { DatePickerWithRange, type DateRangeOption } from ".";

export default {
  title: "Components/DatePickerWithRange",
  component: DatePickerWithRange,
  tags: ["autodocs"],
  argTypes: {
    className: {
      control: {
        type: "text",
      },
    },
    dateRangeOptions: {
      control: {
        type: "object",
      },
    },
    defaultSelectedOption: {
      control: {
        type: "text",
      },
    },
  },
} satisfies Meta<typeof DatePickerWithRange>;

type Story = StoryObj<typeof DatePickerWithRange>;

const now = dayjs();
const dateRangeOptions: DateRangeOption[] = [
  { label: "Last 7 days", values: { from: now.subtract(7, "days").toDate(), to: now.toDate() } },
  { label: "Last 30 days", values: { from: now.subtract(30, "days").toDate(), to: now.toDate() } },
  {
    label: "Last 3 months",
    values: { from: now.subtract(3, "months").toDate(), to: now.toDate() },
  },
  {
    label: "Last 6 months",
    values: { from: now.subtract(6, "months").toDate(), to: now.toDate() },
  },
  {
    label: "Last 12 months",
    values: { from: now.subtract(12, "months").toDate(), to: now.toDate() },
  },
];

const dateRangeOptionsNext: DateRangeOption[] = [
  {
    label: "Next 7 days",
    values: { from: now.add(1, "day").toDate(), to: now.add(7, "days").toDate() },
  },
  {
    label: "Next 30 days",
    values: { from: now.add(1, "day").toDate(), to: now.add(30, "days").toDate() },
  },
  {
    label: "Next 3 months",
    values: { from: now.add(1, "day").toDate(), to: now.add(3, "months").toDate() },
  },
  {
    label: "Next 6 months",
    values: { from: now.add(1, "day").toDate(), to: now.add(6, "months").toDate() },
  },
  {
    label: "Next 12 months",
    values: { from: now.add(1, "day").toDate(), to: now.add(12, "months").toDate() },
  },
];

export const Default: Story = {
  args: {
    dateRangeOptions,
    defaultSelectedOption: "Last 12 months",
    onChange: fn(),
  },
};

export const WithInitialRange: Story = {
  args: {
    className: "",
    dateRangeOptions,
    defaultSelectedOption: "Last 7 days",
    onChange: fn(),
  },
};

export const WithoutDefaultOption: Story = {
  args: {
    dateRangeOptions,
    onChange: fn(),
  },
};

export const WithoutDateRangeOptions: Story = {
  args: {
    onChange: fn(),
  },
};

export const WithInputTypeAndDisabledDates: Story = {
  args: {
    onChange: fn(),
    variant: "input",
    placeholder: "Add date range",
    disableSelection: {
      before: dayjs().add(1, "day").toDate(),
    },
  },
};

export const WithInputTypeAndDateRange: Story = {
  args: {
    onChange: fn(),
    dateRangeOptions: dateRangeOptionsNext,
    variant: "input",
    placeholder: "Add date range",
    disableSelection: {
      before: dayjs().add(1, "day").toDate(),
    },
  },
};
