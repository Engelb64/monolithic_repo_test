import { useCallback, useEffect, useMemo, useState, type HTMLAttributes } from "react";
import dayjs from "dayjs";
import type { DateRange, Matcher } from "react-day-picker";

import { cn } from "../../lib/utils";
import { Button } from "../Button";
import { Calendar } from "../Calendar";
import { DateInputButton, type DateInputButtonProps } from "../DatePicker/DateInputButton";
import { Popover, PopoverContent, PopoverTrigger } from "../Popover";
import { SideNavigation } from "./SideNavigation";

export type Range = DateRange;

export type DateRangeOption = {
  label: string;
  values: {
    from: Date;
    to: Date;
  };
};

export type DatePickerWithRangeProps = {
  dateRangeOptions: DateRangeOption[];
  onChange: (range?: DateRange) => void;
  "aria-label"?: string;
  className?: string;
  defaultSelectedOption?: string;
  disableSelection?: Matcher | Matcher[];
  disabled?: boolean;
  endDate?: string;
  startDate?: string;
  variant?: "button" | "input";
} & Omit<DateInputButtonProps, "open" | "selectedDate"> &
  Omit<HTMLAttributes<HTMLDivElement>, "onChange">;

const calculateDateRange = (
  option: string,
  dateRangeOptions: DateRangeOption[],
): DateRange | undefined => {
  const rangeOption = dateRangeOptions?.find((range) => range.label === option);
  return rangeOption?.values;
};

export const DatePickerWithRange = ({
  className,
  onChange,
  dateRangeOptions,
  defaultSelectedOption,
  startDate,
  endDate,
  variant = "button",
  error,
  placeholder,
  disableSelection,
  disabled,
  "aria-label": ariaLabel,
}: DatePickerWithRangeProps) => {
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [date, setDate] = useState<DateRange | undefined>();
  const [selectedOption, setSelectedOption] = useState<string | undefined>(defaultSelectedOption);
  const [userChangedDate, setUserChangedDate] = useState(false);
  const [calendarKey, setCalendarKey] = useState(0);

  useEffect(() => {
    // Set default values
    if (defaultSelectedOption) {
      let dateRange = calculateDateRange(defaultSelectedOption, dateRangeOptions);
      if (!dateRange && startDate && endDate) {
        dateRange = {
          from: dayjs(startDate).startOf("day").toDate(),
          to: dayjs(endDate).endOf("day").toDate(),
        };
      }
      if (dateRange) {
        setDate(dateRange);
      }
      setSelectedOption(defaultSelectedOption);
      setUserChangedDate(false);
    }
  }, [dateRangeOptions, defaultSelectedOption, endDate, startDate]);

  const handleDateSelect = useCallback(
    (range?: DateRange) => {
      if (range?.from && range?.to) {
        const adjustedRange: DateRange = {
          from: dayjs(range.from).startOf("day").toDate(),
          to: dayjs(range.to).endOf("day").toDate(),
        };
        setDate(adjustedRange);
        onChange(adjustedRange);
      } else {
        setDate(range);
        onChange(range);
      }
      setSelectedOption(undefined);
      setUserChangedDate(true);
    },
    [onChange],
  );

  const dateRangeSelectText = useMemo(() => {
    let formattedDate = "Pick a date";
    if (userChangedDate && date?.from) {
      formattedDate = date.to
        ? `${dayjs(date.from).format("MMM DD")} - ${dayjs(date.to).format("MMM DD")}`
        : dayjs(date.from).format("MMM DD YYYY");
    } else if (selectedOption && !userChangedDate) {
      formattedDate = selectedOption;
    }
    return formattedDate;
  }, [selectedOption, userChangedDate, date]);

  const dateRangeInputText = useMemo(() => {
    if (userChangedDate && date?.from) {
      return date.to
        ? `${dayjs(date.from).format("MM/DD/YYYY")} - ${dayjs(date.to).format("MM/DD/YYYY")}`
        : dayjs(date.from).format("MM/DD/YYYY");
    }
    if (selectedOption && !userChangedDate) {
      return selectedOption;
    }
    return undefined;
  }, [selectedOption, userChangedDate, date]);

  const handleDateRangeOptionSelect = useCallback(
    (value: string) => {
      setSelectedOption(value);
      setUserChangedDate(false);
      const dateRange = calculateDateRange(value, dateRangeOptions);
      setCalendarKey((prevKey) => prevKey + 1);

      setDate(dateRange);
      onChange(dateRange);
    },
    [dateRangeOptions, onChange],
  );

  return (
    <div className={cn("grid gap-2", className)} data-testid="date-picker-with-range">
      <Popover modal onOpenChange={setIsPopoverOpen}>
        <PopoverTrigger asChild>
          {variant === "button" ? (
            <Button
              data-testid="date-range-button"
              variant="secondary"
              size="medium"
              shape="pill"
              iconName="CalendarDays"
              iconNameRight={isPopoverOpen ? "ChevronUp" : "ChevronDown"}
              iconPosition="both"
              text={dateRangeSelectText}
              disabled={disabled}
            />
          ) : (
            <DateInputButton
              open={isPopoverOpen}
              error={error}
              placeholder={placeholder}
              disabled={disabled}
              selectedDate={dateRangeInputText}
              ariaLabel={ariaLabel}
            />
          )}
        </PopoverTrigger>
        <PopoverContent className="flex w-auto p-0" align="start">
          <Calendar
            key={calendarKey}
            initialFocus
            mode="range"
            defaultMonth={date?.from}
            selected={date}
            onSelect={handleDateSelect}
            numberOfMonths={2}
            disabled={disableSelection}
          />
          {dateRangeOptions && (
            <SideNavigation
              options={dateRangeOptions}
              selectedOption={selectedOption}
              onSelect={handleDateRangeOptionSelect}
              userChangedDate={userChangedDate}
            />
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
};
