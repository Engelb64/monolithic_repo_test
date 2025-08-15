import { useContext } from "react";
import { useParams } from "react-router-dom";

import { CardBehavior } from "@core/cards-sdk";
import { useFlag } from "@core/feature-flags/clients";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import { useCardScheduleReminders } from "../../common/useCardScheduleReminders";
import { CardScheduleReminders } from "../../components/CardScheduleReminders";
import ComponentError from "../../components/ComponentError";
import { SPAddressVerificationBanner, VCAutoRenewalBanner } from "../cards-expiration/banners";
import type { IAuthUser } from "../UserInfoPage/types";
import CardDetailsSection from "./CardDetailsSection";
import CardholderDetailsSection from "./CardholderDetailsSection";
import CardOverviewSection from "./CardOverviewSection";
import useData from "./hooks/useData";
import usePageMode from "./hooks/usePageMode";
import CardDetailsSectionV2 from "./SectionsV2/CardDetailsSection";
import CardholderDetailsSectionV2 from "./SectionsV2/CardholderDetailsSection";
import CardInfoSectionV2 from "./SectionsV2/CardInfoSection";
import CardLimitsSection from "./SectionsV2/CardLimitsSection";
import { LockedCardInfoBanner } from "./SectionsV2/components/LockedCardInfoBanner";
import MerchantCategoriesSection from "./SectionsV2/MerchantCategoriesSection";
import { Container, SectionContainer, SpinStyled } from "./styles";
import Title from "./Title";

const CardDetailsPage = () => {
  const authUser = useContext<IAuthUser>(AuthUserContext);
  const { id } = useParams<{ id: string }>();
  const mode = usePageMode();
  const { card, cardholder, loading, error, refetchCard } = useData(id);
  const { reminders, open } = useCardScheduleReminders(card);

  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");
  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");

  if (error) {
    return <ComponentError {...{ size: "large" }} />;
  }

  return (
    <SpinStyled {...{ spinning: loading }}>
      {card && cardholder && (
        <Container>
          <Title {...{ card, cardholder, mode, refetchCard }} />
          <SectionContainer>
            {card.cardFormat === "virtual" && (
              <VCAutoRenewalBanner expirationYYMM={card.expirationYYMM} last4={card.last4} />
            )}
            {open && <CardScheduleReminders reminders={reminders} />}
            {authUser.ID === cardholder?.ID && <SPAddressVerificationBanner />}
            {hasCardManagementEnhancements ? (
              <>
                {mode === "spender" && card?.isAdminLocked && <LockedCardInfoBanner />}
                <CardInfoSectionV2 card={card} cardholder={cardholder} mode={mode} />
                {mode === "spender" &&
                  hasAdvancedCardControls &&
                  card.cardBehavior === CardBehavior.customCycle && (
                    <CardLimitsSection card={card} />
                  )}
                <CardDetailsSectionV2
                  card={card}
                  mode={mode}
                  cardholder={cardholder}
                  refetchCard={refetchCard}
                />
                {mode === "admin" &&
                  hasAdvancedCardControls &&
                  card.cardBehavior === CardBehavior.customCycle && (
                    <CardLimitsSection card={card} />
                  )}
                {hasAdvancedCardControls && card.template && (
                  <MerchantCategoriesSection card={card} />
                )}
                <CardholderDetailsSectionV2 cardholder={cardholder} mode={mode} />
              </>
            ) : (
              <>
                <CardOverviewSection card={card} cardholder={cardholder} mode={mode} />
                <CardDetailsSection card={card} />
                <CardholderDetailsSection cardholder={cardholder} mode={mode} />
              </>
            )}
          </SectionContainer>
        </Container>
      )}
    </SpinStyled>
  );
};

export default CardDetailsPage;
