import { CadenceCycleMonthDays } from "@core/cards-sdk";
import {
  Dropdown,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  type DropdownOption,
} from "@core/ui";

export const dayOfMonthPickerOptions = [
  ...[...Array.from({ length: 28 }).keys()].map((day) => ({
    value: CadenceCycleMonthDays[day + 1],
    label: `${day + 1}`,
  })),
  { value: "00", label: "Last day of the month" },
];

export const DayOfMonthPicker = ({
  onChange,
  value,
  disabledTooltip,
  isDisabled,
}: {
  onChange: (value: DropdownOption) => void;
  disabledTooltip?: string;
  isDisabled?: boolean;
  value?: { label: string; value: string };
}) => {
  if (isDisabled && disabledTooltip) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Dropdown
              onChange={onChange}
              value={value || { value: "1", label: "1" }}
              options={dayOfMonthPickerOptions}
              isClearable={false}
              isSearchable={false}
              isDisabled
              hideDropdownIndicator
            />
          </TooltipTrigger>
          <TooltipContent>{disabledTooltip}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <Dropdown
      onChange={onChange}
      value={value || { value: "1", label: "1" }}
      options={dayOfMonthPickerOptions}
      isClearable={false}
      isSearchable={false}
    />
  );
};
