import type { DateRangeOption } from ".";
import { cn } from "../../lib/utils";
import { Icon } from "../Icon";
import { Text } from "../Text";

export type SideNavigationProps = {
  onSelect: (option: string) => void;
  className?: string;
  options?: DateRangeOption[];
  selectedOption?: string;
  userChangedDate?: boolean;
};

export const SideNavigation = ({
  options,
  onSelect,
  selectedOption,
  className,
  userChangedDate,
  ...props
}: SideNavigationProps) => {
  return (
    <div
      className={cn(
        "flex flex-col w-[12.375rem] pt-[0.75rem] pb-[0.75rem] bg-neutrals-100 rounded-r-lg",
        className,
      )}
      {...props}
    >
      {options?.map(({ label }) => {
        const isSelected = label === selectedOption && !userChangedDate;
        return (
          <button
            key={label}
            onClick={() => onSelect(label)}
            aria-current={isSelected ? "date" : undefined}
            className={cn(
              "flex items-center border-transparent pl-[1rem] h-[2.5rem] w-full text-left focus:outline-none whitespace-nowrap",
              isSelected ? "bg-primary-200" : "bg-neutrals-100 hover:bg-primary-200",
            )}
          >
            <Text className="grow">{label}</Text>
            {label === selectedOption && !userChangedDate && (
              <Icon
                name="Check"
                size="small"
                color="primary-400"
                background={isSelected ? "primary-200" : "neutral-100"}
              />
            )}
          </button>
        );
      })}
    </div>
  );
};
