import type { ReactNode } from "react";

import { Icon, Text, type IconNames } from "@core/ui";
import { cn } from "@core/ui/lib/utils";

export type ConditionalFormInputWrapperProps = {
  children: ReactNode;
  iconName: IconNames;
  title: string;
  condition?: boolean;
  subtitle?: string;
};

export const ConditionalFormInputWrapper = ({
  children,
  condition,
  title,
  subtitle,
  iconName,
}: ConditionalFormInputWrapperProps) => {
  return (
    <div
      className={cn(
        condition &&
          "bg-neutrals-100 border-[1px] border-solid border-neutrals-200 px-4 py-3 gap-3 rounded-lg w-full",
      )}
    >
      {condition && (
        <div className="flex items-center gap-2">
          <Icon
            name={iconName}
            color="text-500"
            background="neutrals-300"
            customSize={{ container: "h-6 w-6", icon: 16 }}
          />
          <Text variant="body" color="text-500">
            {title}
          </Text>
        </div>
      )}
      {condition && subtitle && (
        <Text variant="subtext" color="text-400" className="pl-8 pt-1">
          {subtitle}
        </Text>
      )}
      <div className={cn(condition && "pl-8 pt-3")}>{children}</div>
    </div>
  );
};
