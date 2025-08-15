import { useMemo } from "react";
import { identity } from "lodash";

import { useFlag } from "@core/feature-flags/clients";
import { Text } from "@core/ui";
import { FormattedNumber } from "@core/ui-legacy";
import { convertToDollars } from "@core/ui-legacy/utils";

import type { ScheduledCardEvent } from "../../../../common/types";
import { CardScheduledEventIcon } from "../../../../components/CardScheduledEventIcon";
import { Cell } from "../components/Cell";

type BalanceColumnProps = {
  availableValue: number;
  decimalPrecision: number;
  isProvisioning: boolean;
  limitValue: number;
  title: string;
  scheduledEvents?: ScheduledCardEvent[];
};

const getBalanceColor = (isProvisioning: boolean, availableValue: number) => {
  if (isProvisioning) return "text-text-300";
  return availableValue <= 1 ? "text-danger-600" : "text-text-500";
};

export const BalanceColumn = ({
  availableValue,
  limitValue,
  decimalPrecision,
  isProvisioning,
  title,
  scheduledEvents,
}: BalanceColumnProps) => {
  const availableValueInDollars = useMemo(() => convertToDollars(availableValue), [availableValue]);
  const limitValueInDollars = useMemo(() => convertToDollars(limitValue), [limitValue]);
  const cardFrequencyEvent = scheduledEvents?.find((event) => event.type === "limit-change");
  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");

  return (
    <Cell className="flex-col items-start">
      {hasAdvancedCardControls ? (
        <div className="flex flex-row items-center gap-2">
          <div className={getBalanceColor(isProvisioning, availableValueInDollars)}>
            <FormattedNumber
              value={availableValueInDollars}
              transform={identity}
              decimalPrecision={decimalPrecision}
              className="text-base font-semibold"
            />
          </div>
          <Text>/</Text>

          <FormattedNumber
            value={limitValueInDollars}
            transform={identity}
            decimalPrecision={decimalPrecision}
            className="font-[350] text-text-400"
          />
          <Text variant="medium" color="text-400">
            total limit
          </Text>
          {cardFrequencyEvent && <CardScheduledEventIcon event={cardFrequencyEvent} />}
        </div>
      ) : (
        <div className="flex flex-col">
          <FormattedNumber
            value={availableValueInDollars}
            transform={identity}
            decimalPrecision={decimalPrecision}
            className="text-base font-semibold"
          />
          <Text variant="medium" color="text-400">
            {title}
          </Text>
        </div>
      )}
    </Cell>
  );
};
