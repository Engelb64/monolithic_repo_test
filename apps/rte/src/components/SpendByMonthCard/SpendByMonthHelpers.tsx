import React from "react";
import dayjs from "dayjs";

import { Text } from "@core/ui";
import Colors from "@core/ui-legacy/themes/colors";

export type SpendByMonthData = {
  date: string;
  total: number;
};

export type SpendByMonthProps = {
  data: SpendByMonthData[];
  isLoading: boolean;
};

export const calculatePadding = (numColumns: number): number => {
  const MAX_PADDING = 0.82;
  const MIN_PADDING = 0.365;
  const MAX_COLUMNS = 6;

  if (numColumns <= 1) return MAX_PADDING;
  if (numColumns >= MAX_COLUMNS) return MIN_PADDING;

  const padding =
    MAX_PADDING - ((MAX_PADDING - MIN_PADDING) / (MAX_COLUMNS - 1)) * (numColumns - 1);
  return padding;
};

export const theme = {
  axis: {
    ticks: {
      text: {
        fill: Colors.monumental,
        fontSize: "0.75rem",
      },
      line: {
        stroke: "#E6E6E6",
      },
    },
  },
};

export const formatData = (data: SpendByMonthData[]) => {
  return data
    .sort((dateA, dateB) => new Date(dateA.date).getTime() - new Date(dateB.date).getTime())
    .map((item) => ({
      month: dayjs(item.date).format("MMM"),
      total: item.total,
    }));
};

export const getMaxValue = (data: SpendByMonthData[]) => {
  const maxValue = Math.max(...data.map((item) => item.total));
  return Math.ceil(maxValue / 100) * 100;
};

type CustomTooltipProps = {
  id: string | number;
  value: number;
};

export const CustomTooltip = ({ id, value }: CustomTooltipProps) => {
  const announcementText = `${id}: $${value.toLocaleString()}`;

  // Update the live region for screen readers
  React.useEffect(() => {
    // Try to find the appropriate live region based on context
    const liveRegion =
      document.querySelector("#spend-by-month-announcements") ||
      document.querySelector("#pie-chart-announcements");
    if (liveRegion) {
      liveRegion.textContent = announcementText;
    }
  }, [announcementText]);

  return (
    <div
      role="tooltip"
      aria-label={announcementText}
      style={{
        padding: "12px 16px",
        background: "white",
        border: "1px solid #f0f0f0",
        borderRadius: 6.25,
        color: "#001c3d",
        lineHeight: "1.4",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        // Ensure text scales with user font size preferences
        fontSize: "clamp(12px, 1rem, 16px)",
        boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
        zIndex: 1000,
      }}
    >
      <Text weight="bold" style={{ fontSize: "inherit" }}>
        {announcementText}
      </Text>
    </div>
  );
};
