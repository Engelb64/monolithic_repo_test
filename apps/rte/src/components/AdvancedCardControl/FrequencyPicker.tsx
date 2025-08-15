import {
  Dropdown,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  type DropdownOption,
} from "@core/ui";

export const frequencyPickerOptions = [
  { value: "never", label: "Never resets" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

export const FrequencyPicker = ({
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
              value={value || { value: "daily", label: "Daily" }}
              options={frequencyPickerOptions}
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
      value={value || { value: "daily", label: "Daily" }}
      options={frequencyPickerOptions}
      isClearable={false}
      isSearchable={false}
    />
  );
};
