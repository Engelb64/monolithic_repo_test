import { Icon, Text } from "@core/ui";

import InfoIcon from "../../assets/imgs/info-blue.svg";
import type { CardType } from "../../common/types";
import { CardScheduledEventIcon } from "../../components/CardScheduledEventIcon";
import { cardBehaviorEnum, getExpiresAt } from "../../utils";
import { CARD_TYPE } from "../../utils/constants";
import type { CardSecurityInfo } from "../CardDetailsPage/types";

type CardDetailsProps = {
  card: CardType;
  cardSecurityInfo?: CardSecurityInfo;
};

const getCardTypeText = (card: CardType) => {
  let cardTypeText = "Physical card";
  if (card.cardFormat === "virtual") {
    cardTypeText = "Virtual card";
  }
  if (card.cardBehavior === "singleTransaction") {
    cardTypeText = "One-time virtual card";
  }
  return cardTypeText;
};

export const CardDetails = ({ card, cardSecurityInfo }: CardDetailsProps) => {
  const {
    cardBehavior,
    cardFormat,
    last4,
    expirationYYMM,
    limit,
    isPendingClose,
    scheduledEvents,
  } = card;

  const isVirtual = cardFormat === CARD_TYPE.VIRTUAL;

  const isOneTime = isVirtual && cardBehavior === cardBehaviorEnum.SINGLE_TRANSACTION;

  return (
    <div className="flex flex-col justify-between">
      <div>
        <Text variant="medium" weight="bold" color="text-400">
          Card Number
        </Text>
        <Text variant="medium" weight="bold" color="text-400">{`${getCardTypeText(card)} ${
          cardSecurityInfo?.unmaskedCardNumber || `(... ${last4})`
        }`}</Text>
      </div>
      <div>
        <Text variant="medium" weight="bold" color="text-400">
          Expires
        </Text>
        <Text variant="medium" weight="bold" color="text-400">
          {getExpiresAt(expirationYYMM)}
        </Text>
      </div>
      <div>
        <Text variant="medium" weight="bold" color="text-400">
          Card limit
        </Text>
        <div className="flex items-center gap-1">
          <Text variant="medium" weight="bold" color="text-400">
            {new Intl.NumberFormat("en-US", {
              style: "currency",
              currency: "USD",
            }).format(limit / 100)}
          </Text>
          {scheduledEvents?.map((event) => (
            <CardScheduledEventIcon key={event.type} event={event} />
          ))}
        </div>
      </div>
      {isOneTime && !isPendingClose && (
        <div className="flex items-start gap-1 self-stretch">
          <img
            src={InfoIcon}
            alt="Information about one-time virtual card behavior"
            className="size-[1.125rem]"
          />
          <Text variant="medium">
            This One-Time Virtual Card will close after a single transaction.
          </Text>
        </div>
      )}
      {isOneTime && isPendingClose && (
        <div className="flex items-center gap-x-1">
          <Icon size="small" name="CircleAlert" color="white" background="danger-500" />
          <Text className="text-nowrap" variant="medium" color="text-400">
            This One-Time Virtual Card has been used and will close after the transaction settles.
          </Text>
        </div>
      )}
    </div>
  );
};
