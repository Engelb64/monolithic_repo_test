import { useCallback, useMemo } from "react";

import { useFlag } from "@core/feature-flags/clients";
import { Button, Text, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@core/ui";
import { Spin } from "@core/ui-legacy";

import type { CardType } from "../../../../common/types";
import useCardName from "../../../../common/useCardName";
import useIsCardNameOverflowing from "../../../../common/useIsCardNameOverflowing";
import CardNameTooltip from "../../../../components/CardNameTooltip";
import { CopyToClipboard } from "../../../../components/CardPreviewV2/CopyToClipboard";
import { CardThumbnail } from "../../../../components/CardThumbnail";
import {
  cardStatusCodesEnums as CARD_STATUS,
  cardBehaviorEnum,
  getExpiresAt,
} from "../../../../utils";
import { CARD_TYPE } from "../../../../utils/constants";
import { Cell } from "../components/Cell";
import { ProvisioningPlaceholder } from "../components/ProvisioningPlaceholder";

export type CardInfoColumnProps = {
  card: CardType;
  isLoading: boolean;
  onToggleCardSecurityInfo: () => void;
  setCardToActivate: (card: CardType) => void;
  setIsActivateCardWizard: (value: boolean) => void;
  cardSecurityInfo?: {
    securityCode: string;
    unmaskedCardNumber: string;
  };
};

export type CardNameProps = {
  card: CardType;
};

const CardName = ({ card }: CardNameProps) => {
  const { cardNameRef, isOverflowing } = useIsCardNameOverflowing();
  const name = useCardName(card, card.cardholder);

  return (
    <CardNameTooltip name={name} isOverflowing={isOverflowing}>
      <Text ref={cardNameRef} variant="body" weight="bold" color="text-500" ellipsis>
        {name}
      </Text>
    </CardNameTooltip>
  );
};

export const CardInfoColumn = ({
  card,
  cardSecurityInfo,
  onToggleCardSecurityInfo,
  setCardToActivate,
  setIsActivateCardWizard,
  isLoading,
}: CardInfoColumnProps) => {
  const { expirationYYMM, statusCode, isProvisioning, isPendingClose } = card;
  const showVC = useFlag("release-virtual-cards");
  const cardFormat = card.cardFormat ?? CARD_TYPE.PHYSICAL;
  const cardBehavior = card.cardBehavior ?? cardBehaviorEnum.STANDARD;
  const cardNumber = cardSecurityInfo?.unmaskedCardNumber ?? null;

  const expiration = useMemo(() => getExpiresAt(expirationYYMM), [expirationYYMM]);

  const toggleModal = useCallback(
    (cardToActive: CardType) => {
      setIsActivateCardWizard(true);
      setCardToActivate(cardToActive);
    },
    [setCardToActivate, setIsActivateCardWizard],
  );

  const last4 = card.last4 ? `**** ${card.last4}` : "";

  const isVirtual = cardFormat === CARD_TYPE.VIRTUAL;

  const isLocked = statusCode === CARD_STATUS.Inactive;

  return (
    <Cell>
      <Spin spinning={isLoading} blur>
        <div className="flex items-start gap-3">
          <div
            className={`flex h-14 flex-col items-start justify-center gap-2.5 ${
              isPendingClose ? "opacity-60" : ""
            }`}
          >
            <CardThumbnail isVirtual={isVirtual} cardBehavior={cardBehavior} />
          </div>
          <div className="flex flex-[1_0_0] flex-col items-center justify-center gap-3 self-stretch pr-5">
            <div className="flex flex-col items-start gap-2 self-stretch">
              <div className="max-w-80">
                <CardName card={card} />
              </div>
              <div className="flex items-center justify-start gap-2 self-stretch">
                <div
                  className={`flex bg-neutrals-100  ${
                    isVirtual ? "min-w-48 px-2" : "mr-36"
                  } items-center justify-start gap-1 rounded-e rounded-s `}
                >
                  <Text
                    className={isVirtual ? "min-w-44" : undefined}
                    variant="body"
                    data-private
                    color={isProvisioning ? "text-300" : "text-500"}
                  >
                    {cardNumber?.replace(/(\d{4})/g, "$1 ").trim() ?? last4}
                  </Text>
                  {isVirtual && (
                    <CopyToClipboard
                      className={cardNumber ? "" : "invisible"}
                      text={cardNumber ?? ""}
                      ariaLabel="Copy card number"
                    />
                  )}
                </div>
                {isProvisioning ? (
                  <ProvisioningPlaceholder />
                ) : (
                  <div className="rounded-e rounded-s bg-neutrals-100 px-2">
                    <Text variant="body" color="text-500">
                      {expiration}
                    </Text>
                  </div>
                )}
                {isVirtual &&
                  (isProvisioning ? (
                    <ProvisioningPlaceholder />
                  ) : (
                    <div className="rounded-e rounded-s bg-neutrals-100 px-2">
                      <Text variant="body" color="text-500">
                        {cardSecurityInfo ? cardSecurityInfo.securityCode : "CVC"}
                      </Text>
                    </div>
                  ))}
                {showVC && isVirtual && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          disabled={isProvisioning || isLocked || isPendingClose}
                          onClick={onToggleCardSecurityInfo}
                          variant="secondary"
                          shape="circle"
                          iconPosition="only"
                          iconName={cardSecurityInfo ? "EyeOff" : "Eye"}
                          aria-label={cardSecurityInfo ? "Hide card number" : "Show card number"}
                        />
                      </TooltipTrigger>
                      <TooltipContent>
                        {cardSecurityInfo ? "Hide card number" : "Show card number"}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
              </div>
            </div>
            {cardFormat === CARD_TYPE.PHYSICAL && statusCode === CARD_STATUS.IssuedInactive && (
              <Button
                iconPosition="left"
                iconName="CircleAlert"
                variant="secondary"
                text="Activate card"
                disabled={isProvisioning}
                onClick={() => toggleModal(card)}
              />
            )}
          </div>
        </div>
      </Spin>
    </Cell>
  );
};
