import { forwardRef, useImperativeHandle, useState } from "react";
import type { WrappedFormUtils } from "antd/lib/form/Form";
import type { MutationFunction, OperationVariables } from "react-apollo";
import { Tooltip } from "react-tippy";
import SimpleBar from "simplebar-react";

import { Form } from "@core/ui-legacy";

import { CARD_TYPE } from "../../../utils/constants";
import CardPreviewWrapper from "../../CardPreview/CardPreviewWrapper";
import type { CardPreview } from "../../CardPreview/types";
import type { CardApprovalRequestForm } from "../CardApprovalRequestModalV2/types";
import {
  CardPreviewWrapperReview,
  ColStyled,
  DescriptionModalStep,
  FeeBody,
  FeeInfo,
  FeeLeftBlock,
  FeeRightBlock,
  FeeTitle,
  HeadingStyled,
  PurposeDescription,
  RadioGroup,
  RadioStyled,
  ReviewCardHolderName,
  ReviewCardInfoWrapper,
  ReviewCardLabel,
  ReviewPurposeTitle,
  ShippingMethodRadio,
  TitleModalStep,
  TooltipIcon,
  TooltipMessage,
  Warning,
} from "./styles";
import { ISSUE_MODAL_STEPS } from "./utils";

import "simplebar-react/dist/simplebar.min.css";

import type { UserType } from "../../../common/types";
import { getShippingAddressForCard, shippingOptions } from "../../../utils";

const poBoxesAddress = /^(PO BOX|POBOX|P\.O\. BOX|P\.O\. BOX\.)/i;

const UpdatedFees = () => (
  <FeeInfo>
    <FeeTitle>Priority shipping fees are based on the number of packages shipped + tax.</FeeTitle>
    <FeeBody>
      <FeeLeftBlock>
        <span>Domestic package (up to 20 cards per package)</span>
        <span>International package (up to 100 cards per package)</span>
      </FeeLeftBlock>
      <FeeRightBlock>
        <span>$30.00 + tax</span>
        <span>$80.00 + tax</span>
      </FeeRightBlock>
    </FeeBody>
  </FeeInfo>
);

type ReviewCardStepProps = {
  authUser: UserType;
  description: string;
  form: WrappedFormUtils;
  formData: CardApprovalRequestForm;
  handleRequest: (createCardApprovalRequest: MutationFunction, values: OperationVariables) => void;
  withPurposeField: boolean;
  user?: UserType;
};

const ReviewCardStep = forwardRef(
  (
    {
      authUser,
      form,
      formData,
      handleRequest,
      description,
      withPurposeField,
      user,
    }: ReviewCardStepProps,
    ref,
  ) => {
    const {
      organization: { shippingAddress },
    } = authUser;
    const billingAddress = user?.billingAddress ?? formData.billingAddress;

    const shippingAddressForCard = getShippingAddressForCard(shippingAddress, null, billingAddress);

    const [feeStructure, setFeeStructure] = useState(false);

    const { address, address2 } = shippingAddressForCard;

    const card: CardPreview = {
      limit: formData.limit! * 100,
      limitDescriptionCard: "LIMIT",
      cardFormat: formData?.cardType!,
      isProvisioning: false,
    };
    if (formData?.cardType === CARD_TYPE.VIRTUAL) {
      card.statusCode = "Open";
    }
    const handleUpdateStep = (issueCard) => {
      const values = {
        cardLimit: formData?.limit,
        shippingMethod: form.getFieldValue("shippingMethod"),
        cardFormat: formData?.cardType,
        firstName: formData?.customFirstName,
        lastName: formData?.customLastName,
        userID: formData?.userID,
        purpose: formData?.purpose,
      };
      handleRequest(issueCard, values);
    };
    useImperativeHandle(ref, () => ({
      handleUpdateStep,
    }));

    const isNotValidAddress = () =>
      !!poBoxesAddress.test((address || "").trim()) ||
      !!poBoxesAddress.test((address2 || "").trim());

    const renderShippingMethod = () => (
      <>
        <RadioStyled onClick={() => setFeeStructure(false)} value={shippingOptions.STANDARD}>
          Standard Shipping (3-4 business days)
          <span className="right">Free</span>
        </RadioStyled>
        <RadioStyled
          onClick={() => setFeeStructure(true)}
          value={shippingOptions.PRIORITY}
          disabled={isNotValidAddress()}
          data-testid="priority-shipping"
        >
          Priority Shipping (1-2 business days)
          <span className="right">Variable</span>
        </RadioStyled>
        {isNotValidAddress() ? (
          <Warning>Priority shipping is not available for PO Boxes</Warning>
        ) : null}
        {feeStructure && <UpdatedFees />}
      </>
    );
    const tooltipTitle = () => (
      <TooltipMessage>The card will be sent to the user’s address in their profile.</TooltipMessage>
    );
    const customizedCardName = () => {
      if (formData?.customFirstName && formData?.customLastName) {
        return `${formData?.customFirstName} ${formData?.customLastName}`;
      }
      return formData?.cardHolderFullName!;
    };

    const isVirtualCardType = formData?.cardType === CARD_TYPE.VIRTUAL;

    return (
      <SimpleBar style={{ maxHeight: isVirtualCardType ? 358 : 463 }}>
        <TitleModalStep>{ISSUE_MODAL_STEPS.REVIEW}</TitleModalStep>
        <DescriptionModalStep isReviewStep>
          {description ||
            `Please review the card details before issuing. The user will be
          notified by email once issued.`}
          <CardPreviewWrapperReview>
            {/* //TODO update cardType prop to set virtual card or physical */}
            <CardPreviewWrapper
              {...{
                card,
                fullName: customizedCardName(),
                showAmountDecimals: false,
                showStatus: false,
                amountDescription: "LIMIT",
              }}
            />
            <div>
              <ReviewCardInfoWrapper>
                <ReviewCardLabel>Cardholder</ReviewCardLabel>
                <ReviewCardHolderName data-testid="review-card-cardHolder">
                  {formData?.cardHolderFullName}
                </ReviewCardHolderName>
              </ReviewCardInfoWrapper>
              {formData?.cardType === CARD_TYPE.PHYSICAL && (
                <ReviewCardInfoWrapper>
                  <ReviewCardLabel>
                    Address
                    <Tooltip html={tooltipTitle()} position="top" trigger="mouseenter">
                      <TooltipIcon role="img" aria-label="Help" />
                    </Tooltip>
                  </ReviewCardLabel>
                  <div>{address}</div>
                  <div>{address2}</div>
                  <div>
                    {[
                      shippingAddressForCard.city,
                      shippingAddressForCard.country,
                      shippingAddressForCard.postalCode,
                    ].join(", ")}
                  </div>
                </ReviewCardInfoWrapper>
              )}
            </div>
          </CardPreviewWrapperReview>

          {withPurposeField && formData?.purpose && (
            <ColStyled>
              <ReviewPurposeTitle as="h6">Purpose</ReviewPurposeTitle>
              <PurposeDescription isVirtualCardType={isVirtualCardType}>
                {formData.purpose}
              </PurposeDescription>
            </ColStyled>
          )}

          {formData?.cardType === CARD_TYPE.PHYSICAL && (
            <ColStyled>
              <HeadingStyled as="h6">Choose a shipping method</HeadingStyled>
              <ShippingMethodRadio>
                <Form.Field
                  as={RadioGroup}
                  options={{
                    id: "shippingMethod",
                    initialValue: shippingOptions.STANDARD,
                  }}
                  item={{
                    form,
                    label: "",
                  }}
                  element={{
                    children: renderShippingMethod(),
                  }}
                />
              </ShippingMethodRadio>
            </ColStyled>
          )}
        </DescriptionModalStep>
      </SimpleBar>
    );
  },
);

export default ReviewCardStep;
