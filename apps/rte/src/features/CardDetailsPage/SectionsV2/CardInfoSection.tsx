import { useCallback, useContext, useMemo } from "react";
import dayjs from "dayjs";

import { useFlag } from "@core/feature-flags/clients";
import { Button, Text } from "@core/ui";
import { Spin } from "@core/ui-legacy";

import AlertIcon from "../../../assets/imgs/alert_circle_fill.svg";
import InfoIcon from "../../../assets/imgs/info-blue.svg";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import type { Cardholder, CardStatus, CardType } from "../../../common/types";
import useCardName from "../../../common/useCardName";
import useCardSecurityInfo from "../../../common/useCardSecurityInfo";
import { userHasFeatures } from "../../../common/userHasFeatures";
import { CardPreview } from "../../../components/CardPreviewV2";
import { getCardTypeText } from "../../../components/CardPreviewV2/utils";
import { cardBehaviorEnum, cardStatusCodesEnums, getExpiresAt } from "../../../utils";
import { CARD_TYPE } from "../../../utils/constants";
import featureFlags from "../../../utils/featureFlags";
import type { IAuthUser } from "../../UserInfoPage/types";
import type { PageMode } from "../types";
import { ProvisioningPlaceholder, Section } from "./components";

type CardInfoSectionProps = {
  card: CardType;
  cardholder: Cardholder;
  mode: PageMode;
};

export const CardInfoSection = ({ card, cardholder, mode }: CardInfoSectionProps) => {
  const {
    ID,
    balance = 0,
    cardBehavior = cardBehaviorEnum.STANDARD,
    cardFormat,
    last4,
    statusCode,
    expirationYYMM,
    isProvisioning,
    isActive,
    isAdminLocked,
    isPendingClose,
    scheduledEvents,
  } = card;
  const { toggles } = useContext<IAuthUser>(AuthUserContext);

  const cardName = useCardName(card, cardholder);
  const { activeCardID, setActiveCardID, loading, cardSecurityInfo } = useCardSecurityInfo();
  const showVC = useFlag("release-virtual-cards");
  const handleToggleSecurityInfo = useCallback(() => {
    if (loading) {
      return;
    }

    if (activeCardID) {
      setActiveCardID(null);

      return;
    }

    setActiveCardID(ID);
  }, [activeCardID, ID, loading, setActiveCardID]);

  const cardHasCustomName = cardName.toLowerCase() !== cardholder.fullName.toLowerCase();

  const isVirtual = cardFormat === CARD_TYPE.VIRTUAL;

  const isLocked = statusCode === cardStatusCodesEnums.Inactive;

  const isOneTime = isVirtual && cardBehavior === cardBehaviorEnum.SINGLE_TRANSACTION;

  const statuses = useMemo(() => {
    const values = [statusCode];
    if (statusCode === cardStatusCodesEnums.Inactive && isActive === false) {
      values.push(cardStatusCodesEnums.IssuedInactive as CardStatus);
    }
    return values;
  }, [isActive, statusCode]);

  const closeEvent = useMemo(
    () => scheduledEvents?.find((event) => event.type === "close"),
    [scheduledEvents],
  );

  const toggleSecurityInfoText = `${activeCardID ? "Hide" : "Show"} card number`;

  const expiresAt = getExpiresAt(expirationYYMM);

  const hasVirtualMultiCardsFlag = useMemo(
    () => userHasFeatures(toggles, [featureFlags.VIRTUAL_MULTI_CARD]),
    [toggles],
  );

  return (
    <Section>
      <div className="flex items-start gap-10">
        <div className="flex flex-col items-center gap-2">
          <Spin blur spinning={loading || (hasVirtualMultiCardsFlag && isProvisioning)}>
            <CardPreview
              amount={balance}
              amountDescription="AVAILABLE"
              cardBehavior={cardBehavior}
              isVirtual={isVirtual}
              cardLast4={last4}
              name={cardName}
              statuses={statuses}
              isAdminLocked={isAdminLocked}
              isPendingClose={isPendingClose}
              securityInfo={
                cardSecurityInfo && {
                  ...cardSecurityInfo,
                  cardExpiration: expiresAt ?? expirationYYMM,
                }
              }
            />
          </Spin>
          {showVC && mode === "spender" && isVirtual && (
            <Button
              variant="secondary"
              text={toggleSecurityInfoText}
              disabled={isProvisioning || isLocked || isPendingClose}
              onClick={handleToggleSecurityInfo}
              shape="pill"
              size="medium"
            />
          )}
        </div>
        <div className="flex flex-col items-start gap-4">
          {mode === "spender" && cardHasCustomName && (
            <div className="flex flex-col items-start self-stretch">
              <Text variant="medium" weight="bold" color="text-400">
                Card name
              </Text>
              <Text variant="body" color="text-500">
                {cardName}
              </Text>
              <Text variant="subtext" color="text-400">
                Use this name when filling out information for any purchases or invoices.
              </Text>
            </div>
          )}
          <div className="flex flex-col items-start self-stretch">
            <Text variant="medium" weight="bold" color="text-400">
              Card number
            </Text>
            <Text variant="body" color="text-500">
              {getCardTypeText(isVirtual, cardBehavior)}
              {last4 && ` (... ${last4})`}
            </Text>
          </div>
          <div data-private className="flex flex-col items-start self-stretch">
            <Text variant="medium" weight="bold" color="text-400">
              Expires
            </Text>
            {isProvisioning ? (
              <ProvisioningPlaceholder />
            ) : (
              <Text variant="body" color="text-500">
                {expiresAt}
              </Text>
            )}
          </div>
          {statusCode === cardStatusCodesEnums.FraudBlocked && (
            <div className="flex items-start gap-1 self-stretch">
              <img src={AlertIcon} alt="alert-icon" className="size-[1.125rem]" />
              <Text color="danger-600" variant="medium">
                Card is blocked due to potential fraudulent activity. Please contact Center Support
                for assistance.
              </Text>
            </div>
          )}
          {isOneTime && !isPendingClose && (
            <div className="flex items-start gap-1 self-stretch">
              <img src={InfoIcon} alt="info-icon" className="size-[1.125rem]" />
              <Text variant="medium">
                This One-Time Virtual Card will close after a single transaction.
              </Text>
            </div>
          )}
          {isPendingClose && isOneTime && (
            <div className="flex items-center gap-1 self-stretch">
              <img src={AlertIcon} alt="alert-icon" className="size-[1.125rem]" />
              <Text variant="medium">
                This One-Time Virtual Card has been used and will close after the transaction
                settles.
              </Text>
            </div>
          )}
          {isPendingClose && !isOneTime && closeEvent && (
            <div className="flex items-start gap-1 self-stretch">
              <img src={AlertIcon} alt="alert-icon" className="my-0.5 size-[1.125rem]" />
              <Text variant="medium">
                Card was not able to close on&nbsp;
                {dayjs(closeEvent.effectiveDate).format("MMM D, YYYY")} and is pending closure. The
                card cannot be used and will close once the latest transaction settles.
              </Text>
            </div>
          )}
        </div>
      </div>
    </Section>
  );
};

export default CardInfoSection;
