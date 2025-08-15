import { Text } from "@core/ui";

import AlertIcon from "../../../assets/imgs/alert_triangle.svg";

export type ConflictWith = "locking schedule" | "auto-close date" | "temporary limit dates";

export const ConflictWarning = ({ conflictWith }: { conflictWith: ConflictWith }) => {
  return (
    <div className="flex items-center gap-2">
      <img src={AlertIcon} alt="alert icon" />
      <Text variant="medium">
        <span className="font-semibold">Warning:</span> The dates selected conflict with the
        card&apos;s&nbsp;{conflictWith}.
      </Text>
    </div>
  );
};
