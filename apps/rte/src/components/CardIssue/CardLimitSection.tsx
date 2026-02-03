import { useState } from "react";

import { useFlag } from "@core/feature-flags/clients";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Icon,
  Text,
} from "@core/ui";
import { cn } from "@core/ui/lib/utils";

import type { CardLimitFrequency } from "../../common/types";
import { Label } from "../CardControlsSidebar/components/Label";
import { TemporaryLimitSection } from "../CardControlsSidebar/sections/TemporaryLimitSection";
import { CardLimitInput } from "./components/CardLimitInput";
import type { TemporaryLimitEventProps } from "./types";

type CardLimitSectionProps = {
  frequency: CardLimitFrequency;
  isOneTime: boolean;
  onChange: (value?: number) => void;

  onFrequencyChange: (frequency: CardLimitFrequency) => void;
  errorMessage?: string;
  limit?: number;
};

type Props = CardLimitSectionProps & TemporaryLimitEventProps;

const frequenciesList: CardLimitFrequency[] = ["Never resets", "Monthly"];

export const CardLimitSection = ({
  onChange,
  errorMessage,
  limit,
  isOneTime,
  scheduledEventsErrors,
  scheduledEventsWarnings,
  frequency,
  temporaryLimit,
  temporaryLimitDateRange,
  isTemporaryLimitOpen,
  onFrequencyChange,
  onTemporaryLimitChange,
  onTemporaryLimitDateRangeChange,
  onTemporaryLimitOpen,
}: Props) => {
  const hasScheduledCardLimits = useFlag("release-scheduled-card-limits");

  const [isFocused, setIsFocused] = useState(false);
  const [isFrequencyOpen, setIsFrequencyOpen] = useState(false);

  return (
    <div className="flex flex-col items-start gap-[1.125rem] self-stretch rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 px-4 py-[0.875rem]">
      <div className="flex flex-col items-start gap-1 self-stretch">
        <div className="flex flex-col items-start">
          <label htmlFor="card-limit-input" className="text-sm/5 font-bold text-text-500">
            Card limit*
          </label>
          <CardLimitInput
            id="card-limit-input"
            $isFocused={isFocused}
            $isError={Boolean(errorMessage)}
            placeholder="Add amount"
            aria-label="Card limit – Add amount"
            className="rounded-[0.25rem] border border-solid border-neutrals-200 bg-neutrals-50 placeholder:!text-[color:var(--cen-colors-placeholder-500)] focus:border-text-500"
            type="number"
            addonAfter="$"
            defaultValue={limit}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const { value } = e.target;
              if (value && !Number.isNaN(Number(value))) {
                onChange(Number(value));
              } else {
                onChange(undefined);
              }
            }}
            onFocus={() => {
              setIsFocused(true);
            }}
            onBlur={() => {
              setIsFocused(false);
            }}
          />
          {errorMessage && (
            <Text variant="subtext" color="danger-600" role="alert" aria-live="polite">
              {errorMessage}
            </Text>
          )}
        </div>
        <Text variant="subtext" color="text-400">
          Remember to factor in tax, incidentals and emergency funds.
        </Text>
      </div>
      {hasScheduledCardLimits && !isOneTime ? (
        <>
          <div className="flex w-[18.75rem] flex-col items-start">
            <Label text="Frequency" htmlFor="frequency-dropdown" required />
            <DropdownMenu onOpenChange={setIsFrequencyOpen}>
              <DropdownMenuTrigger asChild>
                <button
                  id="frequency-dropdown"
                  className={cn(
                    "flex w-full !cursor-default items-center justify-between rounded border border-solid border-neutrals-300 bg-neutrals-50 px-3 py-1.5 active:cursor-default",
                    isFrequencyOpen ? "border-text-500" : "border-neutrals-300",
                  )}
                >
                  {frequency}

                  <Icon
                    name={isFrequencyOpen ? "ChevronUp" : "ChevronDown"}
                    size="small"
                    color="text-500"
                  />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-[18.75rem] px-0 py-3">
                {frequenciesList.map((value) => (
                  <DropdownMenuItem
                    key={value}
                    className="px-4 py-2 hover:bg-primary-200"
                    onClick={() => onFrequencyChange(value)}
                  >
                    <Text weight={frequency === value ? "bold" : "normal"}>{value}</Text>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <TemporaryLimitSection
            frequency={frequency}
            open={isTemporaryLimitOpen}
            dateRange={temporaryLimitDateRange}
            onOpenChange={onTemporaryLimitOpen}
            onDateRangeChange={onTemporaryLimitDateRangeChange}
            onLimitChange={onTemporaryLimitChange}
            limit={temporaryLimit}
            errors={scheduledEventsErrors}
            conflictWarnings={scheduledEventsWarnings.temporaryLimit}
            isActiveSchedule={false}
          />
        </>
      ) : (
        <div className="flex flex-col items-start justify-end">
          <Text variant="medium" weight="bold" color="text-400">
            Frequency
          </Text>
          <Text color="text-500">{isOneTime ? "Never resets" : "Monthly"}</Text>
        </div>
      )}
    </div>
  );
};

export default CardLimitSection;
