import { CadenceCycleWeekdays } from "@core/cards-sdk";
import {
  Dropdown,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  type DropdownOption,
} from "@core/ui";

export const dayOfWeekPickerOptions = [
  { value: CadenceCycleWeekdays.monday, label: "Monday" },
  { value: CadenceCycleWeekdays.tuesday, label: "Tuesday" },
  { value: CadenceCycleWeekdays.wednesday, label: "Wednesday" },
  { value: CadenceCycleWeekdays.thursday, label: "Thursday" },
  { value: CadenceCycleWeekdays.friday, label: "Friday" },
  { value: CadenceCycleWeekdays.saturday, label: "Saturday" },
  { value: CadenceCycleWeekdays.sunday, label: "Sunday" },
];

export const DayOfWeekPicker = ({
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
              value={value || { value: "monday", label: "Monday" }}
              options={dayOfWeekPickerOptions}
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
      value={value || { value: "monday", label: "Monday" }}
      options={dayOfWeekPickerOptions}
      isClearable={false}
      isSearchable={false}
    />
  );
};
