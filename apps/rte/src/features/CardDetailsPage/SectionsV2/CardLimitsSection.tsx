import { getMccOrGroupTitleByID } from "@core/card-templates-sdk";
import {
  CadenceCycleMonthDays,
  CadenceCycleWeekdays,
  CadenceFrequency,
  type TCadence,
  type TCadenceCycleMonthDays,
} from "@core/cards-sdk";
import { Badge, Text } from "@core/ui";
import { cn } from "@core/ui/lib/utils";

import type { CardType } from "../../../common/types";

const getRemainingCadenceText = (cadence: TCadence) => {
  if (cadence === CadenceFrequency.never) return "Remaining";
  if (cadence === CadenceFrequency.daily) return "Remaining today";
  if (CadenceCycleWeekdays[cadence]) return `Remaining this week`;
  if (Object.values(CadenceCycleMonthDays).includes(cadence as TCadenceCycleMonthDays))
    return `Remaining this month`;
  return "Remaining";
};

const LimitsRow = ({
  title,
  spent,
  amount,
  remainingCadenceText,
  isHeader = false,
  isTemporary = false,
}: {
  amount: number;
  remainingCadenceText: string;
  spent: number;
  title: string;
  isHeader?: boolean;
  isTemporary?: boolean;
}) => {
  return (
    <div
      className={cn(
        "border-neutrals-300 first:rounded-t-lg last:rounded-b-lg border-[1px] border-solid px-6 py-4 border-b-0 last:border-b-[1px]",
        isHeader ? "bg-neutrals-100" : "bg-neutrals-50",
        isTemporary && "pt-0",
      )}
    >
      {isTemporary && <Badge variant="accent" text="TEMPORARY" className="mb-1 mt-3" />}
      <div className="flex items-center justify-between">
        <Text variant="h2" weight="bold" color="text-500">
          {title}
        </Text>
        <Text variant="large" color="text-500">
          ${Math.ceil((amount - spent) / 100).toLocaleString()}
        </Text>
      </div>
      <div className="flex items-center justify-between">
        <div>
          <Text variant="body" color="text-500" className="inline">
            ${Math.ceil(spent / 100).toLocaleString()}
          </Text>
          <Text variant="body" color="text-400" className="inline">
            {" "}
            spent of ${Math.ceil(amount / 100).toLocaleString()}
          </Text>
        </div>
        <Text variant="body" color="text-400">
          {remainingCadenceText}
        </Text>
      </div>
    </div>
  );
};

export const CardLimitsSection = ({ card }: { card: CardType }) => {
  if (!card.cardControls) return null;

  const areMerchantLimitsActive =
    card.template?.rules?.enabled && card.template?.rules?.limit?.length;
  const hasActiveTemporaryLimit = card.scheduledEvents?.some(
    (event) => event.type === "limit-change" && event.status === "active",
  );

  return (
    <div className="flex flex-col gap-[1.5rem]">
      <div className="flex items-center justify-between rounded-lg border border-solid border-neutrals-300 bg-neutrals-100 px-6 py-4">
        <Text variant="h2" weight="bold" color="text-500">
          Single transaction limit
        </Text>
        <Text variant="large" color="text-500">
          ${Math.ceil(card.cardControls.transactionAmountLimit / 100).toLocaleString()}
        </Text>
      </div>
      <div className="flex flex-col">
        <LimitsRow
          title="Max daily limit"
          spent={card.cardControls.dailyAmountLimitUsed + card.cardControls.dailyAmountLimitHold}
          amount={card.cardControls.dailyAmountLimit}
          remainingCadenceText="Remaining today"
          isHeader
        />
        {areMerchantLimitsActive &&
          card.mccGroupControls?.map((control) => (
            <LimitsRow
              key={control.ID}
              title={getMccOrGroupTitleByID(control.ID!)}
              spent={control.dailyAmountLimitUsed + control.dailyAmountLimitHold}
              amount={control.dailyAmountLimit}
              remainingCadenceText="Remaining today"
            />
          ))}
        {areMerchantLimitsActive &&
          card.mccControls?.map((control) => (
            <LimitsRow
              key={control.ID}
              title={getMccOrGroupTitleByID(control.ID!)}
              spent={control.dailyAmountLimitUsed + control.dailyAmountLimitHold}
              amount={control.dailyAmountLimit}
              remainingCadenceText="Remaining today"
            />
          ))}
      </div>
      <div className="flex flex-col">
        <LimitsRow
          title="Total card limit"
          spent={card.cardControls.amountUsed + card.cardControls.amountHold}
          amount={card.cardControls.amount}
          remainingCadenceText={getRemainingCadenceText(card.cadence!)}
          isHeader
          isTemporary={hasActiveTemporaryLimit}
        />
        {areMerchantLimitsActive &&
          card.mccGroupControls?.map((control) => (
            <LimitsRow
              key={control.ID}
              title={getMccOrGroupTitleByID(control.ID!)}
              spent={control.amountUsed + control.amountHold}
              amount={control.amount}
              remainingCadenceText={getRemainingCadenceText(card.cadence!)}
            />
          ))}
        {areMerchantLimitsActive &&
          card.mccControls?.map((control) => (
            <LimitsRow
              key={control.ID}
              title={getMccOrGroupTitleByID(control.ID!)}
              spent={control.amountUsed + control.amountHold}
              amount={control.amount}
              remainingCadenceText={getRemainingCadenceText(card.cadence!)}
            />
          ))}
      </div>
    </div>
  );
};

export default CardLimitsSection;
