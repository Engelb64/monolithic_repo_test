import PropTypes from "prop-types";

import { RoleCode } from "@core/access-checker";
import { useFlag } from "@core/feature-flags/clients";
import { Avatar, Heading, Inline, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import OneTimeCardImage from "../../assets/imgs/credit-card-icon-one-time.svg?react";
import PhysicalCardImageV2 from "../../assets/imgs/credit-card-icon-physical.svg?react";
import VirtualCardImageV2 from "../../assets/imgs/credit-card-icon-virtual.svg?react";
import physicalCardImg from "../../assets/imgs/physical-card-img.svg";
import virtualCardImg from "../../assets/imgs/virtual-card-img.svg";
import useAuthUserHasFeatures from "../../common/useFeatureFlag";
import { cardBehaviorEnum } from "../../utils";
import { autoSendBackCheck } from "../../utils/expense";
import FeatureFlags from "../../utils/featureFlags";
import FormActions from "../ExpenseDetails/FormActions";
import FlagTags from "../FlagTags";
import Section from "../Section";
import {
  CardHeader,
  CardInfoWrapper,
  CardSubHeader,
  ItemWrapper,
  Line,
  LoadingDiv,
  LoadingText,
  SentBackTag,
  StyledRightColumn,
  Wrapper,
} from "./styledComponents";

const CardIconV2 = ({ isVirtualCard, isOneTimeVirtualCard }) => {
  const getCardIcon = () => {
    if (!isVirtualCard) return <PhysicalCardImageV2 />;
    return isOneTimeVirtualCard ? <OneTimeCardImage /> : <VirtualCardImageV2 />;
  };
  return (
    <div className="flex size-8 items-center justify-center rounded-3xl border border-solid border-neutrals-300 bg-neutrals-100">
      {getCardIcon()}
    </div>
  );
};

const CardIcon = (isVirtualCard) => {
  const imageSrc = isVirtualCard ? virtualCardImg : physicalCardImg;
  return <img src={imageSrc} alt="Card" width="32px" height="32px" />;
};

const deriveCardLabel = (isVirtualCard, isOneTimeVirtualCard) => {
  if (isVirtualCard) {
    return isOneTimeVirtualCard ? "One-time virtual card" : "Virtual card";
  }
  return "Physical card";
};

export const DefaultExpenseDetailsSectionHeader = ({
  expense,
  prioritizeRole,
  isTravelLoading,
  actions,
}) => {
  const { user, status, sentBack, bubbles, card } = expense;
  const hasSingleUse = useFlag("release-one-time-card");

  const isAutoSentBack = sentBack && autoSendBackCheck(sentBack.type, status);
  const isVirtualCard = card?.cardFormat === "virtual";
  const isOneTimeVirtualCard = card?.cardBehavior === cardBehaviorEnum.SINGLE_TRANSACTION;
  const isVirtualCardsEnabled = useAuthUserHasFeatures([FeatureFlags.VIRTUAL_MULTI_CARD]);

  const cardLabel = deriveCardLabel(isVirtualCard, isOneTimeVirtualCard);

  return (
    <>
      <Section>
        <Inline
          left={
            <>
              <Heading as="h4">Expense Details</Heading>
              <Wrapper $hasSingleUse={hasSingleUse}>
                <ItemWrapper>
                  <Avatar
                    name={user?.fullName}
                    label={user?.fullName}
                    userID={user?.ID}
                    userColor={user?.avatarBackgroundColor}
                    header="Employee"
                    styleAvatar={{
                      color: Colors.white,
                      fontSize: "0.875rem",
                    }}
                    styleHeader={{
                      fontSize: "0.75rem",
                      fontWeight: "350",
                    }}
                    styleLabel={{
                      fontSize: "1rem",
                      fontWeight: "600",
                    }}
                  />
                </ItemWrapper>
                {card && isVirtualCardsEnabled && (
                  <ItemWrapper data-testid="expense-card-info">
                    {hasSingleUse ? (
                      <CardIconV2
                        isOneTimeVirtualCard={isOneTimeVirtualCard}
                        isVirtualCard={isVirtualCard}
                      />
                    ) : (
                      <CardIcon isVirtualCard={isVirtualCard} />
                    )}
                    <CardInfoWrapper>
                      <CardHeader>{`${cardLabel}${
                        card.last4 ? ` (...${card.last4})` : ""
                      }`}</CardHeader>
                      <CardSubHeader>{`${card.fullName ?? user?.fullName ?? ""}`}</CardSubHeader>
                    </CardInfoWrapper>
                  </ItemWrapper>
                )}
              </Wrapper>
            </>
          }
          right={
            <StyledRightColumn>
              {actions?.length > 0 && (
                <FormActions
                  {...{
                    actions,
                    obj: expense,
                    showIcons: true,
                    refetchQueries: ["expense"],
                    successMessage: "Booking data updated successfully",
                  }}
                />
              )}
              {isTravelLoading && (
                <LoadingDiv>
                  <Spin size="small" spinning loadingOutlined blur />
                  <LoadingText>Loading trip details...</LoadingText>
                </LoadingDiv>
              )}
              <FlagTags flags={bubbles} placement="bottom" multipleFlag />
              {isAutoSentBack && prioritizeRole === RoleCode.SP && (
                <SentBackTag>Sent Back</SentBackTag>
              )}
            </StyledRightColumn>
          }
        />
      </Section>
      <Line />
    </>
  );
};

DefaultExpenseDetailsSectionHeader.propTypes = {
  expense: PropTypes.object.isRequired,
  prioritizeRole: PropTypes.string,
  isTravelLoading: PropTypes.bool,
  actions: PropTypes.arrayOf(PropTypes.object),
};
