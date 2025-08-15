import { useEffect, useState } from "react";
import type { WrappedFormUtils } from "antd/lib/form/Form";
import type { PureQueryOptions } from "apollo-client";
import { isNil } from "lodash";
import { useQuery, type RefetchQueriesFunction } from "react-apollo";

import { Form } from "@core/ui-legacy";

import CloseIcon from "../../assets/imgs/close-icon.svg?react";
import { ExpirationBanner } from "../../features/cards-expiration/banners";
import { GET_CARD_REQUEST } from "../../services/graphql/queries";
import { CARD_REQUEST_STATUS } from "../../utils/constants";
import { TooltipIcon, TooltipMessage } from "../CardModals/IssueNewCardComponents/styles";
import CardRequestPreviewWrapper from "../CardPreview/CardRequestPreviewWrapper";
import CardTypeField from "./CardTypeField";
import CustomCardNameField from "./CustomCardNameField";
import Footer from "./Footer";
import LimitField from "./LimitField";
import PurposeField from "./PurposeField";
import { GET_CARDHOLDER_NAME } from "./queries";
import ShippingMethodField from "./ShippingMethodField";
import {
  AddressTooltip,
  CardInfoContainer,
  Field,
  FieldContainer,
  FieldLabel,
  FieldValue,
  StyledForm,
  StyledModal,
  StyledSpin,
} from "./styles";

const setShippingAddressToAddressText = (shippingAddress) => {
  if (isNil(shippingAddress)) {
    return "Unknown";
  }

  const { address, address1, address2 } = shippingAddress;

  return [address, address1, address2].filter((x) => !isNil(x)).join(", ");
};

const setShippingAddressToSecondLine = (shippingAddress) => {
  if (isNil(shippingAddress)) {
    return "Unknown";
  }

  const { city, state, postalCode } = shippingAddress;

  return `${city}, ${state} ${postalCode}`;
};

type ReviewCardRequestModalProps = {
  cardRequestID: string;
  form: WrappedFormUtils;
  isModalVisible: boolean;
  onCancel: () => void;
  onOk: () => void;
  refetchQueries: (string | PureQueryOptions)[] | RefetchQueriesFunction;
  onRequestCompleted?: () => void;
};

const ReviewCardRequestModalV2 = ({
  cardRequestID,
  onCancel,
  onOk,
  refetchQueries,
  form,
  isModalVisible,
  onRequestCompleted,
}: ReviewCardRequestModalProps) => {
  const { data, loading: cardRequestLoading } = useQuery(GET_CARD_REQUEST, {
    variables: {
      cardRequestID,
    },
    skip: isNil(cardRequestID),
  });
  const [cardRequest, setCardRequest] = useState(data?.cardRequest);

  const { data: cardholderData, loading: cardholderLoading } = useQuery(GET_CARDHOLDER_NAME, {
    variables: {
      cardholderID: cardRequest?.requestedFor.ID,
    },
    skip: isNil(cardRequest),
  });

  useEffect(() => {
    const updatedCardRequest = data?.cardRequest ? { ...data.cardRequest } : null;

    if (updatedCardRequest) {
      const cardFormat = form.getFieldValue("cardFormat");
      if (cardFormat) updatedCardRequest.cardFormat = cardFormat;
      setCardRequest(updatedCardRequest);
    }
  }, [form, data]);

  const shippingAddress = cardRequest?.shippingAddress;

  const handleClose = () => {
    setCardRequest(null);
    form.resetFields();

    const removeAddressTooltips = () => {
      document.querySelectorAll(".tippy-popper").forEach((e) => {
        e.remove();
      });
    };

    removeAddressTooltips();

    if (
      cardRequestLoading ||
      cardholderLoading ||
      cardRequest?.status === CARD_REQUEST_STATUS.IN_REVIEW
    ) {
      onCancel();
    } else {
      onOk();
    }
  };

  const handleOk = () => {
    form.resetFields();
    setCardRequest(null);
    onOk();
  };

  const requestCompletedHandler = () => {
    form.resetFields();
    setCardRequest(null);
    if (onRequestCompleted) onRequestCompleted();
  };

  return (
    <StyledModal
      {...{
        visible: isModalVisible,
        closable: true,
        closeIcon: <CloseIcon />,
        width: 702,
        title: "Card request",
        onCancel: handleClose,
        onOk: handleOk,
        destroyOnClose: true,
        footer: (
          <Footer
            {...{
              cardRequest,
              form,
              loading: cardRequestLoading || cardholderLoading,
              onClose: handleClose,
              refetchQueries,
              onRequestCompleted: requestCompletedHandler,
            }}
          />
        ),
      }}
    >
      <StyledSpin {...{ spinning: cardRequestLoading || cardholderLoading }}>
        {cardRequest && cardholderData && (
          <div>
            <div className="mb-6">
              <ExpirationBanner field={{ name: form.getFieldValue("cardFormat") }} />
            </div>
            <StyledForm>
              <CardInfoContainer>
                <CardRequestPreviewWrapper {...{ cardRequest, showAmountDecimals: false }} />
                <FieldContainer>
                  <Field>
                    <FieldLabel>Cardholder</FieldLabel>
                    <FieldValue {...{ virtualMultiCardsEnabled: true }}>
                      {cardRequest.requestedFor.name}
                    </FieldValue>
                  </Field>
                  <Field>
                    <FieldLabel>Requested by</FieldLabel>
                    <FieldValue {...{ virtualMultiCardsEnabled: true }}>
                      {cardRequest.requestor?.name}
                    </FieldValue>
                  </Field>
                </FieldContainer>
              </CardInfoContainer>
              <FieldContainer>
                <CardTypeField {...{ cardRequest, form }} />
                <LimitField {...{ cardRequest, form }} />
                <CustomCardNameField {...{ cardRequest, form, cardholder: cardholderData.user }} />
                {cardRequest.purpose && <PurposeField {...{ purpose: cardRequest.purpose }} />}
                {form.getFieldValue("cardFormat") === "physical" && (
                  <>
                    <Field>
                      <FieldLabel>
                        Address
                        <AddressTooltip
                          {...{
                            html: (
                              <TooltipMessage>
                                The card will be sent to the user’s address in their profile.
                              </TooltipMessage>
                            ),
                            position: "top",
                            trigger: "mouseenter",
                          }}
                        >
                          <TooltipIcon />
                        </AddressTooltip>
                      </FieldLabel>
                      <FieldValue>{setShippingAddressToAddressText(shippingAddress)}</FieldValue>
                      <FieldValue>{setShippingAddressToSecondLine(shippingAddress)}</FieldValue>
                    </Field>
                    <ShippingMethodField {...{ ...{ cardRequest, form } }} />
                  </>
                )}
              </FieldContainer>{" "}
            </StyledForm>
          </div>
        )}
      </StyledSpin>
    </StyledModal>
  );
};

export default Form.create<ReviewCardRequestModalProps>()(ReviewCardRequestModalV2);
