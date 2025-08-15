import { useMemo } from "react";

import { Badge, Text, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@core/ui";

import AlertIcon from "../../../../assets/imgs/alert_circle_fill.svg";
import InfoIcon from "../../../../assets/imgs/info-blue.svg";
import type { ScheduledCardEvent } from "../../../../common/types";
import { CardScheduledEventIcon } from "../../../../components/CardScheduledEventIcon";
import { getCardStatus, getStatusBadgeVariant } from "../../../../utils";
import { Cell } from "../components/Cell";

type StatusColumnProps = {
  values: string[];
  isAdminLocked?: boolean;
  isOneTime?: boolean;
  isPendingClose?: boolean;
  scheduledEvents?: ScheduledCardEvent[];
};

export const StatusColumn = ({
  values,
  isAdminLocked,
  isOneTime,
  isPendingClose,
  scheduledEvents,
}: StatusColumnProps) => {
  const events = useMemo(
    () => (scheduledEvents ? scheduledEvents.filter((event) => event.type !== "limit-change") : []),
    [scheduledEvents],
  );
  return (
    <Cell className="inline-flex items-center gap-2">
      {events.map((event) => (
        <CardScheduledEventIcon event={event} key={event.type} />
      ))}
      {isPendingClose ? (
        <>
          {isOneTime && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <img src={AlertIcon} alt="info-icon" className="size-[1.125rem]" />
                </TooltipTrigger>
                <TooltipContent align="center" className="px-4 py-2">
                  <Text variant="subtext">
                    This One-Time Virtual Card has been used and will close after the transaction
                    settles.
                  </Text>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          <Badge variant="neutral" text="PENDING CLOSURE" />
        </>
      ) : (
        <>
          {isOneTime && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <img src={InfoIcon} alt="info-icon" className="size-[1.125rem]" />
                </TooltipTrigger>
                <TooltipContent align="center" className="px-4 py-2">
                  <Text variant="subtext">
                    This One-Time Virtual Card will close after a single transaction.
                  </Text>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          {values.map((val) => {
            const text = getCardStatus(val, isAdminLocked);
            return <Badge key={text} variant={getStatusBadgeVariant(val)} text={text} />;
          })}
        </>
      )}
    </Cell>
  );
};
