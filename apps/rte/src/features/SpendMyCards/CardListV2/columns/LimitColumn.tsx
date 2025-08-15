import { identity } from "lodash";

import { Text } from "@core/ui";
import { FormattedNumber } from "@core/ui-legacy";
import { convertToDollars } from "@core/ui-legacy/utils";
import { cn } from "@core/ui/lib/utils";

import type { ScheduledCardEvent } from "../../../../common/types";
import { CardScheduledEventIcon } from "../../../../components/CardScheduledEventIcon";
import { Cell } from "../components/Cell";

type LimitColumnProps = {
  decimalPrecision: number;
  isProvisioning: boolean;
  title: string;
  value: number;
  scheduledEvents?: ScheduledCardEvent[];
};

const getLimitColor = (isProvisioning: boolean) => {
  return isProvisioning ? "text-text-300" : "text-text-500";
};

export const LimitColumn = ({
  value,
  decimalPrecision,
  isProvisioning,
  title,
  scheduledEvents,
}: LimitColumnProps) => {
  const cardLimitEvent = scheduledEvents?.find((event) => event.type === "limit-change");
  return (
    <Cell className="flex-col items-start">
      <div className={cn("flex items-center gap-1", getLimitColor(isProvisioning))}>
        <FormattedNumber
          value={convertToDollars(value)}
          transform={identity}
          decimalPrecision={decimalPrecision}
          className="text-base"
        />
        {cardLimitEvent && <CardScheduledEventIcon event={cardLimitEvent} />}
      </div>
      <Text variant="medium" color="text-400">
        {title}
      </Text>
    </Cell>
  );
};
