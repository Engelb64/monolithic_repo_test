import { useMemo } from "react";
import dayjs from "dayjs";

import { Icon, Input, Switch, Text, type DateRange } from "@core/ui";
import { cn } from "@core/ui/lib/utils";

import type { CardLimitFrequency } from "../../../common/types";
import { ConflictWarning, type ConflictWith } from "../components/ConflictWarning";
import { Label } from "../components/Label";
import type { ValidationErrors } from "../hooks/useValidation";
import { DISPLAY_FORMAT, findMatchingDateRange, normalizeDate } from "../utils";
import { MonthlyFrequencySection } from "./MonthlyFrequencySection";
import { OneTimeFrequencySection } from "./OneTimeFrequencySection";

type Props = {
  conflictWarnings: ConflictWith[];
  errors: Pick<ValidationErrors, "temporaryLimit" | "temporaryLimitDateRange">;
  frequency: CardLimitFrequency;
  isActiveSchedule: boolean;
  onDateRangeChange: (dateRange?: DateRange) => void;
  onLimitChange: (limit?: number) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  dateRange?: DateRange;
  endDate?: string;
  limit?: number;
  startDate?: string;
};

const buildScheduleInfoText = (limit?: number, dateRange?: DateRange) => {
  const limitPart = limit ? ` $${limit}` : "";
  let datePart = "..";
  if (dateRange?.from) {
    datePart = normalizeDate(dateRange.from, DISPLAY_FORMAT);
  }

  if (dateRange?.to) {
    datePart += ` until ${normalizeDate(dateRange.to, DISPLAY_FORMAT)}`;
  }
  return `This card will have a limit of${limitPart} from ${datePart}.`;
};

export const TemporaryLimitSection = ({
  open,
  onOpenChange,
  limit,
  startDate,
  endDate,
  frequency,
  dateRange,
  onDateRangeChange,
  onLimitChange,
  errors,
  conflictWarnings,
  isActiveSchedule = false,
}: Props) => {
  const defaultSelectedOption = useMemo(() => {
    if (!startDate || !endDate || !open) return undefined;
    return findMatchingDateRange(startDate, endDate);
  }, [endDate, open, startDate]);

  const scheduleInfoText = useMemo(() => {
    if (!open) return undefined;
    const range = dateRange || {
      from: startDate ? dayjs(startDate).startOf("day").toDate() : undefined,
      to: endDate ? dayjs(endDate).startOf("day").toDate() : undefined,
    };
    return buildScheduleInfoText(limit, range);
  }, [limit, dateRange, endDate, startDate, open]);

  return (
    <div className="flex w-full flex-col items-start gap-3.5 rounded-lg border border-solid border-neutrals-300 bg-neutrals-100 px-4 py-3">
      <div className="flex w-full items-center justify-between">
        <Text id="temporary-limit-label">Set a temporary limit</Text>
        <Switch
          checked={open}
          onCheckedChange={onOpenChange}
          aria-labelledby="temporary-limit-label"
        />
      </div>
      {open && (
        <div className="flex w-full flex-col items-start gap-3.5">
          <div className="flex w-[18.75rem] flex-col items-start">
            <Label text="Temporary card limit" required htmlFor="temp-card-limit-input" />
            <Input
              className={cn(
                "rounded border border-solid  outline-none focus:border-text-500",
                errors.temporaryLimit ? "border-danger-600" : "border-neutrals-300",
              )}
              id="temp-card-limit-input"
              placeholder="Add amount"
              type="number"
              value={limit}
              iconAfter={<Icon size="small" color="text-500" name="DollarSign" />}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                const { value } = e.target;

                if (value && !Number.isNaN(Number(value))) {
                  onLimitChange(Number(value));
                } else {
                  onLimitChange(undefined);
                }
              }}
            />
            {errors.temporaryLimit && (
              <Text variant="subtext" color="danger-600">
                {errors.temporaryLimit}
              </Text>
            )}
          </div>
          {frequency === "Monthly" ? (
            <MonthlyFrequencySection
              onDateRangeSelect={onDateRangeChange}
              startDate={startDate}
              endDate={endDate}
              defaultSelectedOption={defaultSelectedOption}
              error={errors.temporaryLimitDateRange}
              isActiveSchedule={isActiveSchedule}
            />
          ) : (
            <OneTimeFrequencySection
              onDateRangeSelect={onDateRangeChange}
              startDate={startDate}
              endDate={endDate}
              defaultSelectedOption={defaultSelectedOption}
              error={errors.temporaryLimitDateRange}
              isActiveSchedule={isActiveSchedule}
            />
          )}
          <Text variant="medium">{scheduleInfoText}</Text>
          {conflictWarnings.map((conflictWith) => (
            <ConflictWarning key={conflictWith} conflictWith={conflictWith} />
          ))}
        </div>
      )}
    </div>
  );
};
