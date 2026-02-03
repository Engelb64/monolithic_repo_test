/* eslint-disable react/jsx-props-no-spreading */
import { forwardRef, type ButtonHTMLAttributes } from "react";

import { cn } from "../../lib/utils";
import { Icon } from "../Icon";
import { Text } from "../Text";

export type DateInputButtonProps = {
  open: boolean;
  "aria-describedby"?: string;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
  error?: boolean;
  placeholder?: string;
  popoverId?: string;
  selectedDate?: string;
};

type Props = DateInputButtonProps & ButtonHTMLAttributes<HTMLButtonElement>;

const getBorderColor = (open: boolean, error?: boolean) => {
  if (error) return "border-danger-600";
  return open ? "border-text-500" : "border-neutrals-300";
};

export const DateInputButton = forwardRef<HTMLButtonElement, Props>(
  (
    { selectedDate, placeholder, open, error, disabled, popoverId, className, ariaLabel, ...rest },
    ref,
  ) => {
    const label = selectedDate ?? placeholder;
    const accessibleLabel = ariaLabel || label || "Select date";

    return (
      <div className="flex flex-col items-start self-stretch">
        <button
          aria-label={accessibleLabel}
          title={label || "Select date"}
          data-testid="date-input-button"
          className={cn(
            "flex h-9 w-full items-center justify-between gap-2.5 self-stretch rounded border border-solid bg-neutrals-50 px-3 py-1.5 !cursor-default",
            getBorderColor(open, error),
            disabled ? "bg-neutrals-200" : "bg-neutrals-50",
            className,
          )}
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open ? "true" : "false"}
          aria-controls={`popover-content-${popoverId}`}
          ref={ref}
          {...rest}
        >
          <span className="sr-only">{label || "Select date"}</span>
          {selectedDate ? (
            <Text variant="body" color="text-500">
              {selectedDate}
            </Text>
          ) : (
            <Text variant="body" color={disabled ? "text-400" : "text-300"}>
              {placeholder}
            </Text>
          )}

          <Icon name="CalendarDays" size="small" color="text-500" />
        </button>
      </div>
    );
  },
);
