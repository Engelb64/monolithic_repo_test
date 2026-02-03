import { useCallback, useMemo } from "react";

import { useFlag } from "@core/feature-flags/clients";

import type { CardType } from "../../../common/types";
import useCardName from "../../../common/useCardName";
import useIsCardNameOverflowing from "../../../common/useIsCardNameOverflowing";
import CardNameTooltip from "../../../components/CardNameTooltip";
import CopyToClipboard from "../../../components/CopyToClipboard";
import { cardStatusCodesEnums as CARD_STATUS, getExpiresAt } from "../../../utils";
import { CARD_TYPE } from "../../../utils/constants";
import {
  ActivateCardLogoStyled,
  CardDetailsStyled,
  CardInfoColumnContainer,
  CardNameText,
  CardNumberStyled,
  ExpiresDateStyled,
  PreviewContainer,
  ProvisioningPlaceholder,
  TextButtonStyled,
  TransparentSpin,
} from "../styledComponents";
import type { CardInfoColumnProps, CardNameProps } from "./types";

const CardName = ({ card, cardFormat }: CardNameProps) => {
  const { cardNameRef, isOverflowing } = useIsCardNameOverflowing();
  const name = useCardName(card, card.cardholder);

  return (
    <CardNameTooltip
      {...{
        name,
        isOverflowing,
      }}
    >
      <CardNameText {...{ cardFormat, "data-testid": "my-cards-name", ref: cardNameRef }}>
        {name}
      </CardNameText>
    </CardNameTooltip>
  );
};

const CardInfoColumn = ({
  card,
  cardSecurityInfo,
  onToggleCardSecurityInfo,
  setCardToActivate,
  setIsActivateCardWizard,
}: CardInfoColumnProps) => {
  const showVC = useFlag("release-virtual-cards");
  const cardFormat = card.cardFormat ?? CARD_TYPE.PHYSICAL;
  const cardNumber = useMemo(() => {
    if (!cardSecurityInfo) {
      return null;
    }

    return cardSecurityInfo.unmaskedCardNumber.match(/.{1,4}/g)?.join(" ");
  }, [cardSecurityInfo]);

  const expiration = useMemo(() => getExpiresAt(card.expirationYYMM), [card.expirationYYMM]);

  const toggleModal = useCallback(
    (cardToActive: CardType) => {
      setIsActivateCardWizard(true);
      setCardToActivate(cardToActive);
    },
    [setCardToActivate, setIsActivateCardWizard],
  );

  const last4 = card.last4 ? `**** ${card.last4}` : "";

  return (
    <CardInfoColumnContainer>
      <TransparentSpin {...{ spinning: card.isProvisioning }}>
        <PreviewContainer {...{ cardFormat }}>
          <CardName {...{ card, cardFormat }} />
        </PreviewContainer>
      </TransparentSpin>
      <CardDetailsStyled>
        <CardNumberStyled
          {...{
            "data-private": true,
            "data-testid": "my-cards-last4",
            $isCardProvisioning: card.isProvisioning,
          }}
        >
          {cardNumber ?? last4}
          {cardNumber && (
            <CopyToClipboard {...{ text: cardNumber, ariaLabel: "Copy card number" }} />
          )}
        </CardNumberStyled>
        {cardFormat === CARD_TYPE.VIRTUAL &&
          (card.isProvisioning ? (
            <ProvisioningPlaceholder />
          ) : (
            <ExpiresDateStyled {...{ "data-testid": "my-cards-details" }}>
              CVC {cardSecurityInfo ? cardSecurityInfo.securityCode : "***"}
            </ExpiresDateStyled>
          ))}
        {card.isProvisioning ? (
          <ProvisioningPlaceholder />
        ) : (
          <ExpiresDateStyled {...{ "data-testid": "my-cards-expires-date" }}>
            Expires {expiration}
          </ExpiresDateStyled>
        )}
        {showVC && cardFormat === CARD_TYPE.VIRTUAL && (
          <TextButtonStyled
            {...{
              type: "blue-link",
              "data-testid": "show-card-number-btn",
              onClick: onToggleCardSecurityInfo,
              disabled: card.isProvisioning,
            }}
          >
            {cardSecurityInfo ? "Hide" : "Show"} card number
          </TextButtonStyled>
        )}
        {cardFormat === CARD_TYPE.PHYSICAL && card.statusCode === CARD_STATUS.IssuedInactive && (
          <TextButtonStyled
            {...{
              type: "blue-link",
              onClick: () => toggleModal(card),
              "data-testid": "activate-card-btn",
              disabled: card.isProvisioning,
            }}
          >
            <ActivateCardLogoStyled />
            Activate card
          </TextButtonStyled>
        )}
      </CardDetailsStyled>
    </CardInfoColumnContainer>
  );
};

export default CardInfoColumn;
