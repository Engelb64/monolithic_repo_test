import { useCallback, useEffect, useState } from "react";
import dayjs from "dayjs";

import { type IconNames } from "@core/ui";

import type { CardType, ScheduledCardEvent } from "./types";

export type CardScheduleReminder = {
  iconName: IconNames;
  text: string;
};

const formatDate = (date: string) => dayjs(date).format("MMM D, YYYY");

const createRemindersFromScheduledEvent = ({
  type,
  effectiveDate,
  endDate,
  status,
}: ScheduledCardEvent): CardScheduleReminder | undefined => {
  const startDate = dayjs(effectiveDate).startOf("day");
  const today = dayjs().startOf("day");
  const weekBeforeStart = startDate.subtract(7, "days");
  const isActive = status === "active";

  const showReminder = today.isAfter(weekBeforeStart) && today.isBefore(startDate);

  if (type === "admin-lock" && showReminder) {
    return {
      iconName: "Lock",
      text: `Locks starting ${formatDate(effectiveDate)}`,
    };
  }

  if (type === "admin-unlock" && showReminder) {
    return {
      iconName: "LockOpen",
      text: `Unlocks starting ${formatDate(effectiveDate)}`,
    };
  }

  if (type === "close" && showReminder) {
    return {
      iconName: "X",
      text: `Closes on ${formatDate(effectiveDate)}`,
    };
  }

  if (type === "limit-change" && isActive && endDate) {
    const endDateFormatted = dayjs(endDate).endOf("day");
    const weekBeforeEnd = endDateFormatted.subtract(7, "days");
    if (today.isAfter(weekBeforeEnd)) {
      return {
        iconName: "DollarSign",
        text: `Temporary limit ends on ${formatDate(endDate)}`,
      };
    }
  }

  return undefined;
};

export const useCardScheduleReminders = (card?: CardType) => {
  const [reminders, setReminders] = useState<CardScheduleReminder[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (card?.scheduledEvents) {
      const data = card.scheduledEvents.reduce<CardScheduleReminder[]>((acc, event) => {
        const reminder = createRemindersFromScheduledEvent(event);
        if (reminder) acc.push(reminder);
        return acc;
      }, []);

      setReminders(data);
      setOpen(Boolean(data.length));
    }
  }, [card]);

  const handleClose = useCallback(() => setOpen(false), []);

  return { reminders, open, closeReminders: handleClose };
};
