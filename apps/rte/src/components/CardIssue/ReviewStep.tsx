import { useMemo, type Dispatch, type SetStateAction } from "react";

import { hasTemplateMerchantRules, type CardTemplate } from "@core/card-templates-sdk";
import type { TCadence } from "@core/cards-sdk";
import { useFlag } from "@core/feature-flags/clients";

import type { CardBehavior, CardFormat, CardLimitFrequency } from "../../common/types";
import type { IAuthUser } from "../../features/UserInfoPage/types";
import type { User } from "../../services/rest/users/users";
import { cardBehaviorEnum, getShippingAddressForCard } from "../../utils/cards";
import { CARD_TYPE } from "../../utils/constants";
import { CardInfoSection } from "./CardInfoSection";
import { CardsListItem } from "./CardsListItem";
import { MerchantRulesSection } from "./MerchantRulesSection";
import { ShippingMethod } from "./ShippingMethodSection";
import type { CardHolder, ScheduledEventsData } from "./types";
import { getCardHolderFullName, getCardTitle } from "./utils";

type ReviewStepProps = {
  authUser: IAuthUser;
  cardHolder: CardHolder;
  frequency: CardLimitFrequency;
  isAdminLocked: boolean;

  setShippingMethod: Dispatch<SetStateAction<string>>;
  shippingMethod: string;
  cadence?: TCadence;
  cardBehavior?: CardBehavior;
  cardFormat?: CardFormat;
  limit?: number;
  template?: CardTemplate | null;
  user?: User;
};

type Props = ReviewStepProps & ScheduledEventsData;

export const ReviewStep = ({
  authUser,
  user,
  shippingMethod,
  setShippingMethod,
  cardBehavior = cardBehaviorEnum.STANDARD,
  cardFormat,
  limit,
  isAdminLocked,
  cardHolder,
  frequency,
  temporaryLimit,
  temporaryLimitDateRange,
  autoCloseDate,
  lockStartDate,
  lockEndDate,
  cadence,
  template,
}: Props) => {
  const {
    organization: { shippingAddress },
  } = authUser;

  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");

  const { billingAddress, customFirstName, customLastName } = cardHolder;

  const shippingAddressForCard = getShippingAddressForCard(
    shippingAddress,
    null,
    user?.billingAddress ?? billingAddress,
  ) as User["billingAddress"];

  const frequencyValue =
    frequency ||
    (cardBehavior === cardBehaviorEnum.SINGLE_TRANSACTION ? "Never resets" : "Monthly");
  const isVirtual = cardFormat === CARD_TYPE.VIRTUAL;
  const description = useMemo(() => {
    if (customFirstName && customLastName) {
      return `${customFirstName} ${customLastName}`;
    }
    return getCardHolderFullName(cardHolder);
  }, [cardHolder, customFirstName, customLastName]);

  return (
    <div className="flex flex-[1_0_0] flex-col items-start gap-[1.125rem] self-stretch">
      <CardsListItem
        cardBehavior={cardBehavior}
        isVirtual={isVirtual}
        title={`${getCardTitle(cardFormat, cardBehavior)} Card`}
        description={description}
      />
      {!isVirtual && (
        <ShippingMethod
          shippingMethod={shippingMethod}
          onSelect={setShippingMethod}
          shippingAddressForCard={shippingAddressForCard}
        />
      )}
      <CardInfoSection
        limit={limit}
        frequency={frequencyValue}
        isAdminLocked={isAdminLocked}
        temporaryLimit={temporaryLimit}
        temporaryLimitDateRange={temporaryLimitDateRange}
        autoCloseDate={autoCloseDate}
        lockStartDate={lockStartDate}
        lockEndDate={lockEndDate}
        cadence={cadence}
        template={template}
      />
      {hasAdvancedCardControls && hasTemplateMerchantRules(template) && (
        <MerchantRulesSection template={template} />
      )}
    </div>
  );
};

export default ReviewStep;
