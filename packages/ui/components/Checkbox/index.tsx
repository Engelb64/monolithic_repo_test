import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check, Minus } from "lucide-react";

import { cn } from "../../lib/utils";

export type CheckboxProps = ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> & {
  "aria-label"?: string;
  label?: string;
};

const Checkbox = forwardRef<ElementRef<typeof CheckboxPrimitive.Root>, CheckboxProps>(
  ({ className, label, id, "aria-label": ariaLabel, ...props }, ref) => {
    const checkboxId = id ?? crypto.randomUUID();
    const labelId = `${checkboxId}-label`;

    return (
      <div className="flex items-center space-x-2">
        <CheckboxPrimitive.Root
          ref={ref}
          aria-labelledby={label ? labelId : undefined}
          aria-label={label ? undefined : (ariaLabel ?? "Checkbox")}
          id={checkboxId}
          className={cn(
            "group h-4 w-4 shrink-0 rounded border border-primary-500 bg-neutrals-50 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-neutrals-200 disabled:border-text-300 focus:ring-2 focus:ring-primary-400 focus:ring-offset-2 hover:data-[state=unchecked]:bg-neutrals-200",
            "data-[state=checked]:bg-primary-500 data-[state=checked]:text-primary-foreground hover:data-[state=checked]:bg-primary-600",
            "data-[state=indeterminate]:bg-primary-500 data-[state=indeterminate]:text-primary-foreground hover:data-[state=indeterminate]:bg-primary-600",
            "disabled:data-[state=checked]:bg-primary-400 disabled:data-[state=checked]:border-primary-400 disabled:data-[state=checked]:opacity-50",
            "disabled:data-[state=indeterminate]:bg-primary-400 disabled:data-[state=indeterminate]:border-primary-400 disabled:data-[state=indeterminate]:opacity-50",
            className,
          )}
          {...props}
        >
          <CheckboxPrimitive.Indicator
            className={cn("flex items-center justify-center w-4 -m-[0.45rem]")}
          >
            <Minus className="hidden size-3.5 fill-none text-text-50 group-data-[state=indeterminate]:block" />
            <Check className="hidden size-3.5 fill-none text-text-50 group-data-[state=checked]:block" />
          </CheckboxPrimitive.Indicator>
        </CheckboxPrimitive.Root>
        {label && (
          <label
            htmlFor={checkboxId}
            id={labelId}
            className="leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
          >
            {label}
          </label>
        )}
      </div>
    );
  },
);

export { Checkbox };
