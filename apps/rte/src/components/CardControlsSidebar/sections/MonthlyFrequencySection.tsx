import { useCallback, useMemo, useState } from "react";
import dayjs from "dayjs";

import { DatePickerWithRange, RadioGroup, RadioGroupItem, Text, type DateRange } from "@core/ui";

import { Label } from "../components/Label";
import {
  getDateRangeOptions,
  getDisabledDates,
  getEndOfCycleLimit,
  normalizeDate,
  parseDate,
} from "../utils";

type Props = {
  isActiveSchedule: boolean;
  onDateRangeSelect: (range?: DateRange) => void;
  defaultSelectedOption?: string;
  endDate?: string;
  error?: string;
  startDate?: string;
};

const options = {
  default: "default",
  custom: "custom",
} as const;

type Option = keyof typeof options;

export const MonthlyFrequencySection = ({
  onDateRangeSelect,
  defaultSelectedOption,
  startDate,
  endDate,
  error,
  isActiveSchedule = false,
}: Props) => {
  const today = dayjs().startOf("day").toDate();
  const { to: endOfCycleTo } = getEndOfCycleLimit();

  const isDefaultOption =
    normalizeDate(startDate) === normalizeDate(today) &&
    normalizeDate(endDate) === normalizeDate(endOfCycleTo);

  const [option, setOption] = useState<Option>(
    isDefaultOption || !startDate ? options.default : options.custom,
  );

  const [range, setRange] = useState<DateRange | undefined>({
    from: parseDate(startDate),
    to: parseDate(endDate),
  });

  const handleSelect = useCallback(
    (value?: DateRange) => {
      // Do not set to undefined if in edit mode
      if (startDate && value) {
        setRange(value);
        onDateRangeSelect(value);
      } else if (!startDate) {
        setRange(value);
        onDateRangeSelect(value);
      }
    },
    [onDateRangeSelect],
  );

  const handleOptionChange = useCallback(
    (value: Option) => {
      setOption(value);
      if (value === options.default) {
        onDateRangeSelect(getEndOfCycleLimit());
      } else {
        onDateRangeSelect({
          from: range?.from,
          to: range?.to,
        });
      }
    },
    [onDateRangeSelect, range?.from, range?.to],
  );

  const dateRangeOptions = useMemo(() => getDateRangeOptions(), []);
  const disableSelection = useMemo(() => {
    const disabledDates = getDisabledDates();
    if (isActiveSchedule) {
      return [disabledDates, dayjs(startDate).startOf("day").toDate()];
    }
    return disabledDates;
  }, [isActiveSchedule, startDate]);

  return (
    <fieldset className="flex w-[18.75rem] flex-col items-start gap-2 border-0 p-0 m-0">
      <legend className="text-sm/5 font-bold text-text-500">
        <Label text="Effective" required={false} />
      </legend>
      <RadioGroup
        onValueChange={handleOptionChange}
        value={option}
        className="flex w-full flex-col items-start gap-2"
      >
        <RadioGroupItem value={options.default} label="Until the end of the current reset cycle" />
        <div className="flex w-full flex-col">
          <div className="flex w-full items-center gap-2 self-stretch">
            <span
              id="effective-custom-date-range-label"
              style={{
                position: "absolute",
                width: "1px",
                height: "1px",
                padding: "0",
                margin: "-1px",
                overflow: "hidden",
                clip: "rect(0, 0, 0, 0)",
                whiteSpace: "nowrap",
                borderWidth: "0",
              }}
            >
              Custom date range – Add a date range
            </span>
            <RadioGroupItem
              value={options.custom}
              id="effective-custom-date-range"
              aria-labelledby="effective-custom-date-range-label"
            />
            <DatePickerWithRange
              onChange={handleSelect}
              placeholder={option === options.default ? "Custom date range" : "Add date range"}
              dateRangeOptions={dateRangeOptions}
              disableSelection={disableSelection}
              defaultSelectedOption={defaultSelectedOption}
              startDate={startDate}
              endDate={endDate}
              variant="input"
              className="w-full"
              disabled={option === options.default}
              error={Boolean(error)}
              aria-label="Custom date range – Add a date range"
            />
          </div>
          {error && (
            <Text className="pl-6" variant="subtext" color="danger-600">
              {error}
            </Text>
          )}
        </div>
      </RadioGroup>
    </fieldset>
  );
};
