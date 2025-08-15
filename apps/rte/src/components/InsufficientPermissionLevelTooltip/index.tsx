import type { PropsWithChildren } from "react";

import {
  Text,
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@core/ui";

type InsufficientPermissionLevelTooltipProps = PropsWithChildren<{
  omit: boolean;
}>;

export const INSUFFICIENT_PERMISSION_LEVEL_TEXT =
  "You do not have the required level of access. Please request a higher level of permission from your admin.";

const InsufficientPermissionLevelTooltip = ({
  omit,
  children,
}: InsufficientPermissionLevelTooltipProps) => {
  if (omit) {
    return children;
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent
          side="bottom"
          align="end"
          alignOffset={-15}
          className="max-w-[21.875rem] px-4 py-2 shadow-card"
        >
          <Text color="primary-600" variant="subtext">
            {INSUFFICIENT_PERMISSION_LEVEL_TEXT}
          </Text>
          <TooltipArrow className="fill-white" />
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};

export default InsufficientPermissionLevelTooltip;
