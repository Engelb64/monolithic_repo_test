import { useMemo } from "react";
import dayjs from "dayjs";

import {
  DatePicker,
  Icon,
  Switch,
  Text,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@core/ui";

import { ConflictWarning, type ConflictWith } from "../components/ConflictWarning";
import { Label } from "../components/Label";
import { DISPLAY_FORMAT, normalizeDate } from "../utils";

type Props = {
  conflictWarnings: ConflictWith[];
  onDateChange: (date?: Date) => void;
  onOpenChange: (value: boolean) => void;
  open: boolean;
  autoCloseDate?: Date;
  error?: string;
  initialDate?: Date;
};

const getScheduleInfoText = (date?: Date) => {
  if (!date) return "Close card on ...";
  return `Close card on ${normalizeDate(date, DISPLAY_FORMAT)}.`;
};

export const AutoCloseSection = ({
  autoCloseDate,
  open,
  onOpenChange,
  initialDate,
  error,
  onDateChange,
  conflictWarnings,
}: Props) => {
  const disableSelection = useMemo(
    () => ({
      before: dayjs().add(1, "day").startOf("day").toDate(),
    }),
    [],
  );
  return (
    <div className="flex flex-col items-start gap-3.5 self-stretch rounded-lg border border-solid border-neutrals-300 bg-neutrals-100 px-4 py-3">
      <div className="flex items-center justify-between self-stretch">
        <div className="flex items-center gap-1">
          <Text id="auto-close-label">Auto-close</Text>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex items-center justify-center">
                  <Icon name="CircleHelp" color="text-400" size="xsmall" />
                </div>
              </TooltipTrigger>
              <TooltipContent align="center" className="max-w-96 px-4 py-2">
                <Text variant="subtext">
                  Set a date for which the card will automatically close. You will be sent a
                  reminder prior to this date.
                </Text>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <Switch checked={open} onCheckedChange={onOpenChange} aria-labelledby="auto-close-label" />
      </div>
      {open && (
        <>
          <div className="flex flex-col items-start gap-[1.125rem] self-stretch rounded-lg border border-solid border-neutrals-300 bg-neutrals-100 px-4 py-[1.125rem]">
            <div className="flex w-[18.75rem] flex-col items-start">
              <Label text="Effective date" required htmlFor="effective-date-input" />
              <DatePicker
                id="effective-date-input"
                placeholder="Add date"
                onChange={onDateChange}
                disableSelection={disableSelection}
                initialDate={initialDate}
                error={Boolean(error)}
                aria-label="Effective date – Add date"
              />
              {error && (
                <Text variant="subtext" color="danger-600" role="alert" aria-live="polite">
                  {error}
                </Text>
              )}
            </div>
          </div>
          <Text>{getScheduleInfoText(autoCloseDate)}</Text>
          {conflictWarnings.map((conflictWith) => (
            <ConflictWarning key={conflictWith} conflictWith={conflictWith} />
          ))}
        </>
      )}
    </div>
  );
};
