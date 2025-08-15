import type { ReactNode } from "react";

import { Icon, Text, type IconNames } from "@core/ui";

type InfoRowProps = {
  iconName: IconNames;
  value: ReactNode;
  title?: string;
};

export const InfoRow = ({ iconName, title, value }: InfoRowProps) => (
  <div className="flex items-center gap-2">
    <Icon size="large" color="primary-400" background="primary-300" name={iconName} />
    <div className="flex flex-col items-start justify-end">
      {title && (
        <Text variant="medium" color="text-400">
          {title}
        </Text>
      )}
      <Text color="text-500">{value}</Text>
    </div>
  </div>
);
