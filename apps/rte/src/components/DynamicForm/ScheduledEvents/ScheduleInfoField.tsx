import { useContext, useEffect, useState } from "react";
import dayjs from "dayjs";

import { Text, type DateRange } from "@core/ui";

import DynamicFormContext from "../../../common/DynamicFormContext";
import { normalizeDate } from "../../CardControlsSidebar/utils";
import type { FieldProps } from "../types";

const getTemporaryLimitInfo = (limit?: number, dateRange?: DateRange) => {
  const limitPart = limit ? ` $${limit}` : "";
  let datePart = "..";
  if (dateRange?.from) {
    datePart = normalizeDate(dateRange.from, "MMM D, YYYY");
  }

  if (dateRange?.to) {
    datePart += ` until ${normalizeDate(dateRange.to, "MMM D, YYYY")}`;
  }
  return `This card will have a limit of${limitPart} from ${datePart}.`;
};

const getCloseScheduleInfo = (date?: Date) => {
  if (!date) return "Close card on ...";
  return `Close card on ${normalizeDate(date, "MMM D, YYYY")}`;
};

const getLockScheduleInfo = (startDate?: Date, endDate?: Date) => {
  let datePart = "..";
  if (startDate) {
    datePart = normalizeDate(startDate, "MMM D, YYYY");
  }
  if (endDate) {
    datePart += ` to ${normalizeDate(endDate, "MMM D, YYYY")}`;
  }
  return `Admin lock card from ${datePart}.`;
};

export const ScheduleInfoField = ({ field }: FieldProps) => {
  const { property } = field ?? {};
  const { form } = useContext(DynamicFormContext);
  const [value, setValue] = useState<string>();
  const {
    temporaryCardLimit,
    temporaryCardLimitDateRange,
    temporaryCardLimitDateRangeType,
    autoCloseDate,
    scheduledLockStartDate,
    scheduledLockEndDate,
  } = form.getFieldsValue();

  useEffect(() => {
    if (property === "temporaryCardLimitInfo") {
      let dateRange = temporaryCardLimitDateRange;
      if (temporaryCardLimitDateRangeType === "default") {
        dateRange = {
          from: dayjs().startOf("day").toDate(),
          to: dayjs().startOf("day").endOf("month").add(1, "day").toDate(),
        };
      }
      setValue(getTemporaryLimitInfo(temporaryCardLimit, dateRange));
    }
    if (property === "autoCloseCardInfo") {
      setValue(getCloseScheduleInfo(autoCloseDate));
    }
    if (property === "scheduledLockCardInfo") {
      setValue(getLockScheduleInfo(scheduledLockStartDate, scheduledLockEndDate));
    }
  }, [
    temporaryCardLimit,
    temporaryCardLimitDateRange,
    property,
    temporaryCardLimitDateRangeType,
    autoCloseDate,
    scheduledLockStartDate,
    scheduledLockEndDate,
  ]);

  return <Text>{value}</Text>;
};

export default ScheduleInfoField;
