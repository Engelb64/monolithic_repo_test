import { useCallback, useMemo, useState } from "react";
import dayjs from "dayjs";
import type { Matcher } from "react-day-picker";

import { Calendar } from "../Calendar";
import { Popover, PopoverContent, PopoverTrigger } from "../Popover";
import { DateInputButton } from "./DateInputButton";

const DATE_FORMAT = "MM/DD/YYYY";

type Props = {
  onChange: (date?: Date) => void;
  placeholder: string;
  "aria-label"?: string;
  className?: string;
  disableSelection?: Matcher | Matcher[];
  disabled?: boolean;
  error?: boolean;
  id?: string;
  initialDate?: Date;
};

export const DatePicker = ({
  initialDate,
  onChange,
  disableSelection,
  placeholder,
  error,
  disabled,
  className,
  id,
  "aria-label": ariaLabel,
}: Props) => {
  const [date, setDate] = useState<Date | undefined>(initialDate);
  const [open, setIsOpen] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<Date | undefined>(initialDate);

  const displayValue = useMemo(() => {
    return date ? dayjs(date).format(DATE_FORMAT) : undefined;
  }, [date]);

  const uniqueId = useMemo(() => crypto.randomUUID(), []);

  const handleDateSelect = useCallback(
    (selectedDate: Date | undefined) => {
      setDate(selectedDate);
      onChange(selectedDate);
      if (selectedDate) {
        setSelectedMonth(selectedDate);
      }
    },
    [onChange],
  );

  return (
    <Popover modal onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <DateInputButton
          id={id}
          open={open}
          error={error}
          selectedDate={displayValue}
          placeholder={placeholder}
          disabled={disabled}
          className={className}
          popoverId={uniqueId}
          ariaLabel={ariaLabel}
        />
      </PopoverTrigger>
      <PopoverContent id={`popover-content-${uniqueId}`} className="w-[18.75rem] p-0" align="start">
        <Calendar
          initialFocus
          month={selectedMonth}
          onMonthChange={setSelectedMonth}
          mode="single"
          selected={date}
          onSelect={handleDateSelect}
          classNames={{
            day_selected:
              "day-selected text-text-50 aria-selected:text-text-50 aria-selected:bg-primary-500 hover:bg-primary-500 hover:text-text-50 focus:bg-primary-500 focus:text-text-50",
          }}
          disabled={disableSelection}
        />
      </PopoverContent>
    </Popover>
  );
};
