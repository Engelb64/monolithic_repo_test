import { Icon, Text } from "@core/ui";

import type { CardScheduleReminder } from "../../common/useCardScheduleReminders";

type Props = {
  reminders: CardScheduleReminder[];
  onClose?: () => void;
};

export const CardScheduleReminders = ({ reminders, onClose }: Props) => {
  return (
    <div className="flex items-start gap-2 self-stretch rounded-lg border border-solid border-primary-400 bg-primary-200 px-4 py-3">
      <div className="flex flex-[1_0_0] flex-col items-start justify-center gap-1">
        <Text variant="body" weight="bold">
          Reminders
        </Text>
        {reminders.map(({ iconName, text }) => {
          return (
            <div key={text} className="flex items-center gap-2">
              <Icon name={iconName} size="small" color="primary-400" />
              <Text variant="medium">{text}</Text>
            </div>
          );
        })}
      </div>
      {onClose && (
        <button className="size-5 border-none bg-transparent p-0" onClick={onClose}>
          <Icon name="X" size="small" color="text-500" />
        </button>
      )}
    </div>
  );
};
