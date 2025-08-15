import { useContext, useMemo, type ReactNode } from "react";
import dayjs from "dayjs";

import { RoleCode } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import { Text } from "@core/ui";
import { FormattedNumber } from "@core/ui-legacy";

import AlertIcon from "../../assets/imgs/alert_circle_fill.svg";
import InfoIcon from "../../assets/imgs/info-blue.svg";
import AuthUserContext from "../../common/contexts/AuthUserContext";
import type { CardType } from "../../common/types";
import useCardName from "../../common/useCardName";
import CardPreviewWrapper from "../../components/CardPreview/CardPreviewWrapper";
import { CardScheduledEventIcon } from "../../components/CardScheduledEventIcon";
import { getExpiresAt } from "../../utils";
import { CARD_TYPE } from "../../utils/constants";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import {
  CardOverviewContainer,
  Field,
  FieldLabel,
  FieldList,
  FieldValue,
} from "../CardDetailsPage/styles";
import type { IAuthUser } from "../UserInfoPage/types";
import ActionDropdown from "./ActionDropdown";
import { ActionsV2 } from "./ActionsV2";
import { VirtualSectionStyled as SectionStyled, StyledCard } from "./styledComponents";
import type { CardDetailsProps } from "./types";

const getCardType = ({ cardBehavior, cardFormat }: CardType) => {
  if (cardFormat === CARD_TYPE.PHYSICAL) return "Physical card";
  return cardBehavior === "singleTransaction" ? "One-time virtual card" : "Virtual card";
};

const LabelText = ({ children }: { children: ReactNode }) => {
  return (
    <Text variant="subtext" weight="bold" color="text-400">
      {children}
    </Text>
  );
};

const ValueText = ({ children }: { children: ReactNode }) => {
  return (
    <Text variant="body" color="primary-600">
      {children}
    </Text>
  );
};

const getFieldListGap = (isOneTime: boolean, hasCardManagementEnhancements?: boolean) => {
  if (!hasCardManagementEnhancements) return 1;
  return isOneTime ? 0.8 : 1.8;
};

const CardDetails = ({ card, onActionClick }: CardDetailsProps) => {
  const authUser = useContext<IAuthUser>(AuthUserContext);
  const isUserFM = useIsUserEntitledTo({ roles: [RoleCode.FM] });
  const isUserTA = useIsUserEntitledTo({ roles: [RoleCode.travelArranger] });
  const isUserTM = useIsUserEntitledTo({ roles: [RoleCode.TM] });

  const hasAdminLockAbility = isUserFM || isUserTA || isUserTM;
  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");
  const hasScheduledCardClosure = useFlag("release-scheduled-card-closure");
  const hasScheduledCardLimits = useFlag("release-scheduled-card-limits");
  const hasScheduledCardLock = useFlag("release-scheduled-card-lock");

  const hasScheduledCardEventsFlag =
    hasScheduledCardClosure || hasScheduledCardLimits || hasScheduledCardLock;

  const cardName = useCardName(card, card.cardholder);

  const isOneTime = card.cardBehavior === "singleTransaction";

  const LabelComponent = hasCardManagementEnhancements ? LabelText : FieldLabel;
  const TextComponent = hasCardManagementEnhancements ? ValueText : FieldValue;

  const closeEvent = useMemo(
    () => card.scheduledEvents?.find((event) => event.type === "close"),
    [card.scheduledEvents],
  );

  return (
    <SectionStyled>
      <StyledCard>
        <CardOverviewContainer>
          <CardPreviewWrapper {...{ card, fullName: cardName }} />
          <FieldList gapRem={getFieldListGap(isOneTime, hasCardManagementEnhancements)}>
            <Field>
              <LabelComponent>Card number</LabelComponent>
              <TextComponent>
                {getCardType(card)}
                {card.last4 && ` (...${card.last4})`}
              </TextComponent>
            </Field>
            {card.expirationYYMM && (
              <Field>
                <LabelComponent>Expires</LabelComponent>
                <TextComponent>{getExpiresAt(card.expirationYYMM)}</TextComponent>
              </Field>
            )}
            <Field>
              <LabelComponent>Limit</LabelComponent>
              <div className="flex items-center gap-1">
                <TextComponent>
                  <FormattedNumber
                    {...{
                      value: card.limit,
                      decimalPrecision: 0,
                      currencyCode: authUser.organization.currencyCode,
                    }}
                  />
                  {!isOneTime && !hasScheduledCardEventsFlag && " monthly"}
                </TextComponent>
                {card.scheduledEvents?.map((event) => (
                  <CardScheduledEventIcon event={event} key={event.type} />
                ))}
              </div>
            </Field>
            {hasCardManagementEnhancements && isOneTime && (
              <Field className="absolute bottom-0 w-max">
                {card.isPendingClose ? (
                  <div className="flex items-center gap-1 self-stretch">
                    <img src={AlertIcon} alt="alert-icon" className="size-[1.125rem]" />
                    <Text variant="medium">
                      This One-Time Virtual Card has been used and will close after the transaction
                      settles.
                    </Text>
                  </div>
                ) : (
                  <div className="flex items-start gap-1 self-stretch">
                    <img src={InfoIcon} alt="info-icon" className="size-[1.125rem]" />
                    <Text variant="medium">
                      This One-Time Virtual Card will close after a single transaction.
                    </Text>
                  </div>
                )}
              </Field>
            )}
            {hasScheduledCardLock && !isOneTime && card.isPendingClose && closeEvent && (
              <Field className="absolute bottom-0 w-max">
                <div className="flex items-start gap-1 self-stretch">
                  <img src={AlertIcon} alt="alert-icon" className="my-0.5 size-[1.125rem]" />
                  <Text variant="medium">
                    {`Card was not able to close on ${dayjs(closeEvent.effectiveDate).format(
                      "MMM D, YYYY",
                    )} and is pending closure. The card cannot be used and will close once the latest transaction settles.`}
                  </Text>
                </div>
              </Field>
            )}
          </FieldList>
          {hasCardManagementEnhancements ? (
            <ActionsV2
              card={card}
              handleActionClick={onActionClick}
              isUserFM={isUserFM}
              hasAdminLockAbility={hasAdminLockAbility}
            />
          ) : (
            <ActionDropdown card={card} handleActionClick={onActionClick} isUserFM={isUserFM} />
          )}
        </CardOverviewContainer>
      </StyledCard>
    </SectionStyled>
  );
};

export default CardDetails;
