import { useMemo } from "react";
import dayjs from "dayjs";

import { Checkbox, DatePicker, Switch, Text } from "@core/ui";

import { ConflictWarning, type ConflictWith } from "../components/ConflictWarning";
import { Label } from "../components/Label";
import type { ValidationErrors } from "../hooks/useValidation";
import { DISPLAY_FORMAT, getDisabledDates, normalizeDate } from "../utils";

export type LockAction = "Admin lock" | "Unlock";

type Props = {
  action: LockAction;
  conflictWarnings: ConflictWith[];
  errors: Pick<ValidationErrors, "lockStartDate" | "lockEndDate">;
  isActiveSchedule: boolean;
  onEndDateChange: (date?: Date) => void;
  onOpenChange: (value: boolean) => void;
  onStartDateChange: (date?: Date) => void;
  open: boolean;
  endDate?: Date;
  initialEndDate?: Date;
  initialStartDate?: Date;
  lockImmediately?: boolean;
  onLockImmediately?: (value: boolean) => void;
  startDate?: Date;
};

const getScheduleInfoText = (action: LockAction, startDate?: Date, endDate?: Date) => {
  let datePart = "..";
  if (startDate) {
    datePart = normalizeDate(startDate, DISPLAY_FORMAT);
  }
  if (endDate) {
    datePart += ` to ${normalizeDate(endDate, DISPLAY_FORMAT)}`;
  }
  return `${action} card from ${datePart}.`;
};

export const LockSection = ({
  onEndDateChange,
  onStartDateChange,
  open,
  onOpenChange,
  endDate,
  startDate,
  initialEndDate,
  initialStartDate,
  errors,
  action,
  conflictWarnings,
  lockImmediately,
  onLockImmediately,
  isActiveSchedule = false,
}: Props) => {
  const disableSelection = useMemo(() => {
    const disabledDates = getDisabledDates();
    if (isActiveSchedule) {
      return [disabledDates, dayjs(initialStartDate).startOf("day").toDate()];
    }
    return disabledDates;
  }, [isActiveSchedule, initialStartDate]);

  return (
    <div className="flex flex-col items-start gap-3.5 self-stretch rounded-lg border border-solid border-neutrals-300 bg-neutrals-100 px-4 py-3">
      <div className="flex items-center justify-between self-stretch">
        <Text id="admin-lock-schedule-label">Set a schedule to {action.toLowerCase()} card</Text>
        <Switch
          checked={open}
          onCheckedChange={onOpenChange}
          aria-labelledby="admin-lock-schedule-label"
        />
      </div>
      {open && (
        <>
          <div className="flex flex-col items-start gap-3.5 self-stretch rounded-lg border border-solid border-neutrals-300 bg-neutrals-100 px-4 py-[1.125rem]">
            <div className="flex items-start gap-3.5 self-stretch">
              <div className="flex flex-[1_0_0] flex-col items-start self-stretch">
                <Label text="Start date" required htmlFor="lock-start-date-input" />
                <DatePicker
                  id="lock-start-date-input"
                  placeholder="Add date"
                  onChange={onStartDateChange}
                  disableSelection={disableSelection}
                  initialDate={initialStartDate}
                  disabled={Boolean(isActiveSchedule || lockImmediately)}
                  error={Boolean(errors.lockStartDate)}
                  aria-label="Start date – Add date"
                />
                {errors.lockStartDate && (
                  <Text variant="subtext" color="danger-600" role="alert" aria-live="polite">
                    {errors.lockStartDate}
                  </Text>
                )}
              </div>
              <div className="flex flex-[1_0_0] flex-col items-start self-stretch">
                <Label text="End date (optional)" required={false} htmlFor="lock-end-date-input" />
                <DatePicker
                  id="lock-end-date-input"
                  placeholder="Add date"
                  onChange={onEndDateChange}
                  disableSelection={disableSelection}
                  initialDate={initialEndDate}
                  disabled={lockImmediately}
                  error={Boolean(errors.lockEndDate)}
                  aria-label="End date – Add date"
                />
                {errors.lockEndDate && (
                  <Text variant="subtext" color="danger-600" role="alert" aria-live="polite">
                    {errors.lockEndDate}
                  </Text>
                )}
              </div>
            </div>
            {onLockImmediately && (
              <Checkbox
                checked={lockImmediately}
                onCheckedChange={onLockImmediately}
                label="Admin lock card upon issuance"
              />
            )}
          </div>
          <Text>
            {lockImmediately
              ? "Admin lock card when issued."
              : getScheduleInfoText(action, startDate, endDate)}
          </Text>
          {conflictWarnings.map((conflictWith) => (
            <ConflictWarning key={conflictWith} conflictWith={conflictWith} />
          ))}
        </>
      )}
    </div>
  );
};
