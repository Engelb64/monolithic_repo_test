import dayjs from "dayjs";

import { NO_TEMPLATE, type CardTemplate } from "@core/card-templates-sdk";
import type { TCadence } from "@core/cards-sdk";
import { useFlag } from "@core/feature-flags/clients";
import { Text } from "@core/ui";

import { FrequencyInfoItem } from "../AdvancedCardControl/FrequencyInfoItem";
import { InfoRow } from "./components/InfoRow";
import type { ScheduledEventsData } from "./types";

type CardInfoSectionProps = {
  frequency: string;
  isAdminLocked: boolean;
  cadence?: TCadence;
  limit?: number;
  template?: CardTemplate | null;
};

type Props = CardInfoSectionProps & ScheduledEventsData;

const formatDate = (date: Date) => dayjs(date).format("MMM D, YYYY");

export const CardInfoSection = ({
  limit,
  frequency,
  isAdminLocked,
  temporaryLimit,
  temporaryLimitDateRange,
  autoCloseDate,
  lockStartDate,
  lockEndDate,
  cadence,
  template,
}: Props) => {
  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");
  const hasTemporaryLimit = temporaryLimit && temporaryLimitDateRange;
  const hasAdminLock = !isAdminLocked && lockStartDate;
  return (
    <div className="flex w-full flex-col items-start gap-3 rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 px-4 py-3">
      {hasAdvancedCardControls && (
        <Text variant="body" weight="bold" color="text-500">
          Card controls
        </Text>
      )}
      {hasAdvancedCardControls && (
        <InfoRow
          iconName="PencilRuler"
          title="Card template"
          value={template?.name ?? NO_TEMPLATE}
        />
      )}
      {limit && <InfoRow iconName="DollarSign" title="Card limit" value={`$${limit}`} />}
      {hasTemporaryLimit && (
        <InfoRow
          iconName="DollarSign"
          title="Temporary limit"
          value={`$${temporaryLimit} from ${formatDate(
            temporaryLimitDateRange.from!,
          )} to ${formatDate(temporaryLimitDateRange.to!)}`}
        />
      )}
      {hasAdvancedCardControls ? (
        <FrequencyInfoItem label="Frequency" value={template?.cadence ?? cadence} />
      ) : (
        <InfoRow iconName="CalendarDays" title="Frequency" value={frequency} />
      )}
      {autoCloseDate && (
        <InfoRow iconName="X" title="Auto-close" value={formatDate(autoCloseDate)} />
      )}
      {isAdminLocked && <InfoRow iconName="Lock" value="Admin lock card when issued" />}
      {hasAdminLock && (
        <InfoRow
          iconName="Lock"
          title="Locking schedule"
          value={`Admin lock card from ${formatDate(lockStartDate)} 
              ${lockEndDate ? `until ${formatDate(lockEndDate)}` : ""}`}
        />
      )}
    </div>
  );
};
