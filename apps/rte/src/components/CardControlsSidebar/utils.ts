import dayjs, { type ConfigType } from "dayjs";

import { convertToPennies } from "@core/ui-legacy/utils";

import type { CardScheduleInput, ScheduleType } from "../../services/rest/schedules/schedules";

export const DATE_FORMAT = "YYYY-MM-DD";
export const DISPLAY_FORMAT = "MMM D, YYYY";

export const getDisabledDates = () => ({
  before: dayjs().startOf("day").toDate(),
});

export const getDateRangeOptions = () => {
  const now = dayjs().startOf("day");
  const today = now.toDate();

  return [
    {
      label: "Next 7 days",
      values: { from: today, to: now.add(7, "days").toDate() },
    },
    {
      label: "Next 30 days",
      values: { from: today, to: now.add(30, "days").toDate() },
    },
    {
      label: "Next 3 months",
      values: { from: today, to: now.add(3, "months").toDate() },
    },
    {
      label: "Next 6 months",
      values: { from: today, to: now.add(6, "months").toDate() },
    },
    {
      label: "Next 12 months",
      values: { from: today, to: now.add(12, "months").toDate() },
    },
  ];
};

export const normalizeDate = (date: ConfigType, format = DATE_FORMAT): string => {
  return dayjs(date).startOf("day").format(format);
};

export const findMatchingDateRange = (startDate: string, endDate: string): string => {
  const normalizedStartDate = normalizeDate(startDate);
  const normalizedEndDate = normalizeDate(endDate);
  const dateRangeOptions = getDateRangeOptions();

  const matchingOption = dateRangeOptions.find(
    (option) =>
      normalizeDate(option.values.from) === normalizedStartDate &&
      normalizeDate(option.values.to) === normalizedEndDate,
  );

  if (matchingOption) {
    return matchingOption.label;
  }

  const formattedDateRange = `${normalizeDate(startDate, "MM/DD/YYYY")} - ${normalizeDate(
    endDate,
    "MM/DD/YYYY",
  )}`;
  return formattedDateRange;
};

export const getEndOfCycleLimit = () => ({
  from: dayjs().startOf("day").toDate(),
  to: dayjs().endOf("month").add(1, "day").startOf("day").toDate(),
});

type CheckDatesForConflictParams = {
  dateToCompare: Date;
  dateToCompareWithFrom: Date;
  operator: "lt" | "gt" | "gte" | "lte" | "eq" | "between";
  dateToCompareWithTo?: Date;
};

export const checkDatesForConflict = ({
  dateToCompare,
  dateToCompareWithFrom,
  operator,
  dateToCompareWithTo,
}: CheckDatesForConflictParams): boolean => {
  const date = normalizeDate(dateToCompare);
  const from = normalizeDate(dateToCompareWithFrom);
  const to = dateToCompareWithTo && normalizeDate(dateToCompareWithTo);

  switch (operator) {
    case "lt": {
      return dayjs(date).isBefore(from);
    }
    case "gt": {
      return dayjs(date).isAfter(from);
    }
    case "eq": {
      return dayjs(date).isSame(from);
    }
    case "gte": {
      return dayjs(date).isSame(from) || dayjs(date).isAfter(from);
    }
    case "lte": {
      return dayjs(date).isSame(from) || dayjs(date).isBefore(from);
    }
    case "between": {
      if (!to) return false;
      const isSame = dayjs(date).isSame(from) || dayjs(date).isSame(to);
      const isBetween = dayjs(date).isAfter(from) && dayjs(date).isBefore(to);
      return isSame || isBetween;
    }
    default: {
      return dayjs(date).isSame(from);
    }
  }
};

export const parseDate = (date?: string) => {
  if (!date) return undefined;
  return dayjs(date).startOf("day").toDate();
};
type CreateScheduleObjectParams = {
  effectiveDate: Date;
  type: ScheduleType;
  endDate?: Date;
  limit?: number;
  originalLimit?: number;
};

export const createScheduleObject = ({
  type,
  effectiveDate,
  endDate,
  limit,
  originalLimit,
}: CreateScheduleObjectParams): CardScheduleInput => {
  const schedule: CardScheduleInput = {
    type,
    effectiveDate: normalizeDate(effectiveDate),
    ...(limit && { limit: convertToPennies(limit) }),
  };
  if (endDate) {
    schedule.endDate = normalizeDate(endDate);
  }
  if (originalLimit) {
    schedule.originalLimit = originalLimit;
  }
  return schedule;
};
