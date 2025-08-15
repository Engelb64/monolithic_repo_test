import { Icon, Input, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@core/ui";
import { cn } from "@core/ui/lib/utils";

const InputComponent = ({
  onInputChange,
  displayValue,
  placeholder,
  error,
  className,
  isDisabled,
}) => {
  return (
    <Input
      onChange={onInputChange}
      value={displayValue}
      placeholder={placeholder}
      type="number"
      error={error}
      className={cn(
        "disabled:border-neutrals-250 disabled:bg-neutrals-200 disabled:opacity-100",
        className,
      )}
      disabled={isDisabled}
      iconAfter={
        isDisabled ? (
          <Icon size="small" color="text-500" name="PencilRuler" />
        ) : (
          <Icon size="small" color="text-500" name="DollarSign" />
        )
      }
    />
  );
};

// Card limit in cents. 100 = $1.00, 10000 = $100.00, etc.
// Also, limit must not contain cents, e.g, 10055 = $100.55 is not allowed
export const CardLimitInput = ({
  value,
  placeholder,
  onChange,
  isDisabled = false,
  disabledTooltip,
  className,
  error,
}: {
  onChange: (e: number | undefined) => void;
  placeholder: string;
  className?: string;
  disabledTooltip?: string;
  error?: string;
  isDisabled?: boolean;
  value?: number | undefined;
}) => {
  const displayValue = value ? Math.floor(value / 100) : "";
  const onInputChange = (e) => {
    const rawValue = e.target.value.replace(/[^0-9]/g, ""); // Allow only digits
    const newValue = rawValue === "" ? undefined : Number(rawValue) * 100;
    onChange(newValue);
  };

  if (isDisabled && disabledTooltip) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <InputComponent
              onInputChange={onInputChange}
              displayValue={displayValue}
              placeholder={placeholder}
              error={error}
              className={className}
              isDisabled={isDisabled}
            />
          </TooltipTrigger>
          <TooltipContent>{disabledTooltip}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <InputComponent
      onInputChange={onInputChange}
      displayValue={displayValue}
      placeholder={placeholder}
      error={error}
      className={className}
      isDisabled={isDisabled}
    />
  );
};
