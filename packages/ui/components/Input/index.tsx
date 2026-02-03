import { forwardRef, type InputHTMLAttributes } from "react";

import { cn } from "../../lib/utils";
import { Text } from "../Text";

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  error?: string;
  icon?: React.ReactNode;
  iconAfter?: React.ReactNode;
};

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, icon, iconAfter, error, ...props }, ref) => {
    const hasError = !!error;

    return (
      <div className="flex w-full flex-col">
        <div className="relative w-full">
          {icon && <div className="absolute left-3 top-1/2 translate-y-[-40%] pl-1">{icon}</div>}
          <input
            type={type}
            className={cn(
              `h-[2.25rem] w-full rounded-[0.25rem] border border-solid ${
                hasError
                  ? "border-[#AF2712] focus-visible:border-[#AF2712] hover:border-[#AF2712]"
                  : "border-[#E4E7ED] focus-visible:border-[#3B82F6] hover:border-[#9CA3AF]"
              } bg-white px-3 text-base text-text-500 placeholder-text-300 disabled:cursor-not-allowed disabled:opacity-50 outline-none focus-visible:outline-2 focus-visible:outline-[#3B82F6] focus-visible:outline-offset-2 appearance-none [-webkit-appearance:none]`,
              icon ? "pl-10" : "",
              iconAfter ? "pr-10" : "",
              className,
            )}
            ref={ref}
            tabIndex={props.tabIndex ?? 0}
            {...props}
          />
          {iconAfter && (
            <div className="absolute right-3 top-1/2 translate-y-[-40%] pr-1">{iconAfter}</div>
          )}
        </div>
        {hasError && (
          <Text className="leading-5 text-[#AF2712]" variant="subtext" weight="light">
            {error}
          </Text>
        )}
      </div>
    );
  },
);

export { Input };
