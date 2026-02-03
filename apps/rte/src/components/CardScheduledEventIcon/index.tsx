import dayjs from "dayjs";

import { Text, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@core/ui";
import { convertToDollars } from "@core/ui-legacy/utils";
import { DollarSign, Lock, LockOpen, X } from "@core/ui/components/Icon/icons";

import type { ScheduledCardEvent, ScheduledCardEventType } from "../../common/types";

type Props = {
  event: ScheduledCardEvent;
};

const DATE_FORMAT = "MMM D, YYYY";

const formatDate = (date: string) => dayjs(date).startOf("day").format(DATE_FORMAT);

const getIcon = (eventType: ScheduledCardEventType) => {
  switch (eventType) {
    case "admin-lock": {
      return Lock;
    }
    case "admin-unlock": {
      return LockOpen;
    }
    case "close": {
      return X;
    }
    case "limit-change": {
      return DollarSign;
    }
    default:
      return undefined;
  }
};

const getText = ({ type, limit, effectiveDate, endDate }: ScheduledCardEvent) => {
  let text = "";
  switch (type) {
    case "admin-lock": {
      text = `Card is scheduled to admin lock from ${formatDate(effectiveDate)}`;
      if (endDate) {
        text += ` until ${formatDate(endDate)}`;
      }
      break;
    }
    case "admin-unlock": {
      text = `Card is scheduled to unlock from ${formatDate(effectiveDate)}`;
      if (endDate) {
        text += ` until ${formatDate(endDate)}`;
      }
      break;
    }
    case "close": {
      text = `Card will auto-close on ${formatDate(effectiveDate)}`;
      break;
    }
    case "limit-change": {
      text = `This card has a temporary limit of $${convertToDollars(limit ?? 0)} from ${formatDate(
        effectiveDate,
      )}`;
      if (endDate) {
        text += ` until ${formatDate(endDate)}`;
      }
      break;
    }
    default:
      break;
  }
  return `${text}.`;
};

export const CardScheduledEventIcon = ({ event }: Props) => {
  const Icon = getIcon(event.type);
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            role="img"
            aria-label={getText(event)}
            className="flex size-5 cursor-help items-center justify-center rounded-full bg-primary-300"
          >
            {Icon && <Icon className="fill-none text-primary-400" size="0.75rem" />}
          </div>
        </TooltipTrigger>
        <TooltipContent className="max-w-[22rem] text-wrap px-4 py-2 text-left" align="center">
          <Text variant="subtext">{getText(event)}</Text>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};
