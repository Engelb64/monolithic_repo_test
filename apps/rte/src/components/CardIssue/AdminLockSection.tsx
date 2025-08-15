import type { Dispatch, SetStateAction } from "react";

import { useFlag } from "@core/feature-flags/clients";
import { Switch, Text } from "@core/ui";
import { cn } from "@core/ui/lib/utils";

type AdminLockSectionProps = {
  isLocked: boolean;
  setIsLocked: Dispatch<SetStateAction<boolean>>;
};

export const AdminLockSection = ({ isLocked, setIsLocked }: AdminLockSectionProps) => {
  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");

  return (
    <div
      className={cn(
        "flex flex-col items-start gap-[1.125rem] self-stretch rounded-lg border border-solid bg-neutrals-100 px-4 py-[0.875rem]",
        hasAdvancedCardControls ? "border-neutrals-300" : "border-neutrals-200",
      )}
    >
      <div className="flex items-center justify-between self-stretch">
        <Text color="text-500" variant="body">
          Admin lock card when issued
        </Text>
        <Switch checked={isLocked} onCheckedChange={setIsLocked} />
      </div>
    </div>
  );
};
