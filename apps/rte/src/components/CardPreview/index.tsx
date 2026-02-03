import { useContext, useMemo } from "react";
import { identity } from "lodash";

import { useFlag } from "@core/feature-flags/clients";
import { convertToDollars } from "@core/ui-legacy/utils";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import useIsCardNameOverflowing from "../../common/useIsCardNameOverflowing";
import { userHasFeatures } from "../../common/userHasFeatures";
import type { IAuthUser } from "../../features/UserInfoPage/types";
import { CARD_TYPE } from "../../utils/constants";
import featureFlags from "../../utils/featureFlags";
import CardNameTooltip from "../CardNameTooltip";
import { CardPreview as Card } from "../CardPreviewV2";
import CopyToClipboard from "../CopyToClipboard";
import {
  Amount,
  AmountContainer,
  AmountDescription,
  CardDetails,
  CardDetailsItem,
  CardDetailsLabel,
  CardName,
  CardNumberWrapper,
  CardType,
  Content,
  GroupCardNumberContainer,
  Header,
  PreviewContainer,
  SpinStyled,
  Status,
} from "./styles";
import type { CardNameWrapperProps, CardPreviewProps, FormatCardNumberProps } from "./types";

const FormatCardNumber = ({ cardNumber }: FormatCardNumberProps) => {
  const formattedNumber = cardNumber.match(/.{1,4}/g);

  return (
    <CardNumberWrapper>
      <GroupCardNumberContainer>
        {formattedNumber?.map((group) => <div key={group}>{group}</div>)}
      </GroupCardNumberContainer>
      <CopyToClipboard {...{ text: cardNumber, ariaLabel: "Copy card number" }} />
    </CardNumberWrapper>
  );
};

const CardNameWrapper = ({ name, hasVirtualMultiCardsFlag }: CardNameWrapperProps) => {
  const { cardNameRef, isOverflowing } = useIsCardNameOverflowing();

  return (
    <CardNameTooltip {...{ name, isOverflowing }}>
      <CardName
        {...{
          hasVirtualMultiCardsFlag,
          ref: cardNameRef,
          "data-testid": "card-name",
        }}
      >
        {name}
      </CardName>
    </CardNameTooltip>
  );
};

const CardPreview = ({
  name,
  statusText,
  statusColor,
  amountDescription,
  amount,
  cardType,
  securityInfo,
  showStatus = true,
  showAmountDecimals = true,
  loading = false,
  last4,
  cardBehavior,
  statuses,
  isAdminLocked,
  isPendingClose,
}: CardPreviewProps) => {
  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");

  const { toggles } = useContext<IAuthUser>(AuthUserContext);

  const hasVirtualMultiCardsFlag = useMemo(
    () => userHasFeatures(toggles, [featureFlags.VIRTUAL_MULTI_CARD]),
    [toggles],
  );

  const isVirtualCardAvailable = cardType === CARD_TYPE.VIRTUAL && hasVirtualMultiCardsFlag;

  if (hasCardManagementEnhancements) {
    return (
      <Card
        isPendingClose={isPendingClose}
        isVirtual={cardType === "virtual"}
        name={name}
        amount={amount}
        amountDescription={amountDescription}
        cardLast4={last4}
        cardBehavior={cardBehavior}
        securityInfo={securityInfo}
        statuses={statuses}
        isAdminLocked={isAdminLocked}
      />
    );
  }

  return (
    <SpinStyled {...{ spinning: hasVirtualMultiCardsFlag && loading }}>
      <PreviewContainer isVirtual={isVirtualCardAvailable}>
        <Content isVirtual={isVirtualCardAvailable}>
          <Header>
            <CardNameWrapper
              {...{
                name,
                hasVirtualMultiCardsFlag,
              }}
            />
            {showStatus && <Status {...{ color: statusColor }}>{statusText}</Status>}
            {hasVirtualMultiCardsFlag && (
              <CardType
                {...{
                  isVirtual: isVirtualCardAvailable,
                  "data-testid": "card-type",
                }}
              >
                {cardType ?? CARD_TYPE.PHYSICAL} card
              </CardType>
            )}
          </Header>
          {securityInfo ? (
            <span data-private>
              <div>
                <FormatCardNumber
                  {...{
                    cardNumber: securityInfo.unmaskedCardNumber,
                  }}
                />
              </div>
              <CardDetails>
                <CardDetailsItem>
                  <CardDetailsLabel isVirtual={isVirtualCardAvailable} aria-hidden="true">
                    VALID THRU
                  </CardDetailsLabel>
                  <span aria-label={`Valid through ${securityInfo.cardExpiration}`}>
                    {securityInfo.cardExpiration}
                  </span>
                </CardDetailsItem>
                <CardDetailsItem>
                  <CardDetailsLabel isVirtual={isVirtualCardAvailable} aria-hidden="true">
                    CVC
                  </CardDetailsLabel>
                  <span aria-label={`CVC ${securityInfo.securityCode}`}>
                    {securityInfo.securityCode}
                  </span>
                </CardDetailsItem>
              </CardDetails>
            </span>
          ) : (
            <AmountContainer>
              <Amount
                {...{
                  value: convertToDollars(amount),
                  transform: identity,
                  decimalPrecision: showAmountDecimals ? 2 : 0,
                  "data-testid": "card-amount",
                }}
              />
              <AmountDescription {...{ isVirtual: isVirtualCardAvailable }}>
                {amountDescription}
              </AmountDescription>
            </AmountContainer>
          )}
        </Content>
      </PreviewContainer>
    </SpinStyled>
  );
};

export default CardPreview;
