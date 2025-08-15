import { useMemo } from "react";
import dayjs from "dayjs";

import { DatePickerWithRange, Text, type DateRange } from "@core/ui";

import { Label } from "../components/Label";
import { getDateRangeOptions, getDisabledDates } from "../utils";

type Props = {
  isActiveSchedule: boolean;
  onDateRangeSelect: (range?: DateRange) => void;
  defaultSelectedOption?: string;
  endDate?: string;
  error?: string;
  startDate?: string;
};

export const OneTimeFrequencySection = ({
  onDateRangeSelect,
  defaultSelectedOption,
  startDate,
  endDate,
  error,
  isActiveSchedule = false,
}: Props) => {
  const dateRangeOptions = useMemo(() => getDateRangeOptions(), []);
  const disableSelection = useMemo(() => {
    const disabledDates = getDisabledDates();
    if (isActiveSchedule) {
      return [disabledDates, dayjs(startDate).startOf("day").toDate()];
    }
    return disabledDates;
  }, [isActiveSchedule, startDate]);

  return (
    <div className="flex w-[18.75rem] flex-col items-start">
      <Label text="Effective date range" required />
      <DatePickerWithRange
        onChange={onDateRangeSelect}
        placeholder="Add dates"
        dateRangeOptions={dateRangeOptions}
        disableSelection={disableSelection}
        defaultSelectedOption={defaultSelectedOption}
        startDate={startDate}
        endDate={endDate}
        variant="input"
        className="w-full"
        error={Boolean(error)}
      />
      {error && (
        <Text variant="subtext" color="danger-600">
          {error}
        </Text>
      )}
    </div>
  );
};
