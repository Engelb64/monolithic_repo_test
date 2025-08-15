import { useCallback, useMemo, useState } from "react";
import dayjs from "dayjs";

import { Permissions } from "@core/access-checker";
import { CardBehavior } from "@core/cards-sdk";
import { useFlag } from "@core/feature-flags/clients";
import { Button, Text, type IconNames } from "@core/ui";

import type { Cardholder, CardType, ScheduledCardEvent } from "../../../common/types";
import { AdjustLimitSidebar } from "../../../components/AdjustLimitSidebar";
import { FrequencyInfoItem } from "../../../components/AdvancedCardControl/FrequencyInfoItem";
import { CardControlsSidebar } from "../../../components/CardControlsSidebar";
import { InfoRow } from "../../../components/CardIssue/components/InfoRow";
import { convertAmountToDollars } from "../../../components/CardPreviewV2/utils";
import { cardBehaviorEnum } from "../../../utils/cards";
import { useHasAccessToCard } from "../../../utils/entitlements";
import type { PageMode, RefetchCard } from "../types";
import { Section } from "./components";

type CardDetailsSectionProps = {
  card: CardType;
  cardholder: Cardholder;
  mode: PageMode;
  refetchCard: RefetchCard;
};

type EventDisplayInfo = {
  iconName: IconNames;
  text: string;
  title: string;
};

const formatDate = (date: string) => dayjs(date).startOf("day").format("MMM D, YYYY");

const createEventDisplayInfo = ({
  type,
  effectiveDate,
  endDate,
}: ScheduledCardEvent): EventDisplayInfo | undefined => {
  switch (type) {
    case "admin-lock": {
      let text = `Admin lock card from ${formatDate(effectiveDate)}`;
      if (endDate) {
        text += ` to ${formatDate(endDate)}`;
      }
      return {
        iconName: "Lock",
        title: "Locking schedule",
        text,
      };
    }
    case "admin-unlock": {
      let text = `Unlock from ${formatDate(effectiveDate)}`;
      if (endDate) {
        text += ` to ${formatDate(endDate)}`;
      }
      return {
        iconName: "LockOpen",
        title: "Locking schedule",
        text,
      };
    }
    case "close": {
      return {
        iconName: "X",
        title: "Auto-close",
        text: formatDate(effectiveDate),
      };
    }
    default:
      return undefined;
  }
};

const getTemporaryLimitText = (limit: number, from: string, to: string) => {
  return `$${convertAmountToDollars(limit, 0)} from ${formatDate(from)} until ${formatDate(to)}`;
};

const CardLimitValue = ({ card }: { card: CardType }) => {
  const { limit, scheduledEvents } = card;
  const temporaryLimitChangeEvent = scheduledEvents?.find((event) => event.type === "limit-change");

  if (!temporaryLimitChangeEvent) {
    return <Text variant="body">{`$${convertAmountToDollars(limit, 0)}`}</Text>;
  }

  const { originalLimit, effectiveDate, endDate, status } = temporaryLimitChangeEvent;

  const originalLimitValue = status === "active" ? originalLimit : limit;

  return (
    <div className="flex gap-1">
      <Text variant="body" color="text-400" className="line-through">{`$${convertAmountToDollars(
        originalLimitValue ?? 0,
        0,
      )}`}</Text>
      <Text variant="body">
        {getTemporaryLimitText(temporaryLimitChangeEvent.limit!, effectiveDate, endDate!)}
      </Text>
    </div>
  );
};

export const CardDetailsSection = ({
  card,
  mode,
  cardholder,
  refetchCard,
}: CardDetailsSectionProps) => {
  const {
    cardBehavior = cardBehaviorEnum.STANDARD,
    isProvisioning,
    isPendingClose,
    scheduledEvents,
    templateName,
    template,
    cadence,
  } = card;
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const cardScheduledEvents = useMemo(
    () =>
      scheduledEvents
        ? scheduledEvents.reduce<EventDisplayInfo[]>((acc, event) => {
            const data = createEventDisplayInfo(event);
            if (data) acc.push(data);
            return acc;
          }, [])
        : [],
    [scheduledEvents],
  );

  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");
  const hasScheduledCardClosure = useFlag("release-scheduled-card-closure");
  const hasScheduledCardLimits = useFlag("release-scheduled-card-limits");
  const hasScheduledCardLock = useFlag("release-scheduled-card-lock");

  const canAdjustLimits = useHasAccessToCard(Permissions.cards.action.limits, card);

  const showCardControlsSidebar =
    hasScheduledCardClosure || hasScheduledCardLimits || hasScheduledCardLock;

  const handleOk = useCallback(async () => {
    setIsSidebarOpen(false);

    try {
      await refetchCard();
    } catch (error) {
      window.console.error(error);
    }
  }, [refetchCard]);

  return (
    <Section>
      <div className="flex w-full flex-col items-start gap-4">
        <div className="flex w-full items-center justify-between self-start">
          <Text variant="h2" weight="bold">
            Card controls
          </Text>
          {mode === "admin" && (
            <Button
              variant="secondary"
              size="medium"
              text={showCardControlsSidebar ? "Edit" : "Adjust limit"}
              disabled={isPendingClose || isProvisioning || !canAdjustLimits}
              onClick={() => setIsSidebarOpen(true)}
            />
          )}
        </div>

        <div className="flex flex-col items-start gap-3">
          {hasAdvancedCardControls && templateName && (
            <InfoRow iconName="PencilRuler" title="Card template" value={templateName} />
          )}
          <InfoRow
            iconName="DollarSign"
            title="Card limit"
            value={<CardLimitValue card={card} />}
          />
          {hasAdvancedCardControls && cardBehavior === CardBehavior.customCycle ? (
            <FrequencyInfoItem label="Frequency" value={template?.cadence ?? cadence} />
          ) : (
            <InfoRow
              iconName="CalendarDays"
              title="Frequency"
              value={cardBehavior === cardBehaviorEnum.STANDARD ? "Monthly" : "Never resets"}
            />
          )}
          {cardScheduledEvents.map(({ iconName, text, title }) => {
            return <InfoRow key={text} iconName={iconName} title={title} value={text} />;
          })}
        </div>
      </div>

      {isSidebarOpen &&
        (showCardControlsSidebar ? (
          <CardControlsSidebar
            open={isSidebarOpen}
            card={card}
            cardholder={cardholder}
            onConfirm={handleOk}
            onClose={() => setIsSidebarOpen(false)}
          />
        ) : (
          <AdjustLimitSidebar
            open={isSidebarOpen}
            selectedCards={card}
            onConfirm={handleOk}
            onClose={() => setIsSidebarOpen(false)}
          />
        ))}
    </Section>
  );
};

export default CardDetailsSection;
