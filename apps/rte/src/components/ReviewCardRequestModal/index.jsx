import { isNil } from "lodash";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";

import { Form, Spin } from "@core/ui-legacy";

import CloseIcon from "../../assets/imgs/close-icon.svg?react";
import { ExpirationBanner } from "../../features/cards-expiration/banners/ExpirationBanner";
import { GET_CARD_REQUEST } from "../../services/graphql/queries";
import { CARD_REQUEST_STATUS } from "../../utils/constants";
import CardRequestPreviewWrapper from "../CardPreview/CardRequestPreviewWrapper";
import Footer from "./Footer";
import LimitField from "./LimitField";
import {
  CardDetailsHeader,
  CardInfoContainer,
  Field,
  FieldContainer,
  FieldLabel,
  FieldValue,
  StyledDivider,
  StyledForm,
  StyledModal,
} from "./styles";

const setShippingMethodToText = (shippingMethod) => {
  switch (shippingMethod) {
    case "standard":
      return "Standard";
    case "priority":
      return "Priority";
    default:
      return "Unknown";
  }
};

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

const ReviewCardRequestModal = ({
  cardRequestID,
  onCancel,
  onOk,
  refetchQueries,
  form,
  onCompleted,
}) => {
  const visible = !isNil(cardRequestID);
  const { data, loading: cardRequestLoading } = useQuery(GET_CARD_REQUEST, {
    variables: {
      cardRequestID,
    },
    skip: !visible,
  });

  const cardRequest = data?.cardRequest;
  const shippingAddress = cardRequest?.shippingAddress;

  const handleCancel = cardRequest?.status === CARD_REQUEST_STATUS.IN_REVIEW ? onCancel : onOk;

  return (
    <StyledModal
      {...{
        visible,
        closable: true,
        closeIcon: <CloseIcon />,
        width: 702,
        title: "Card request",
        onCancel: handleCancel,
        onOk,
        destroyOnClose: true,
        footer: (
          <Footer
            {...{
              cardRequest,
              form,
              cardRequestLoading,
              onClose: onOk,
              refetchQueries,
              onCompleted,
            }}
          />
        ),
      }}
    >
      <div>
        <div className="mb-6">
          <ExpirationBanner field={{ name: "physical" }} />
        </div>
        <StyledForm>
          <Spin {...{ spinning: cardRequestLoading }}>
            <CardInfoContainer>
              {cardRequest && <CardRequestPreviewWrapper {...{ cardRequest }} />}
              <FieldContainer>
                <Field>
                  <FieldLabel>Employee requesting</FieldLabel>
                  <FieldValue>{cardRequest?.requestor?.name}</FieldValue>
                </Field>
                <Field>
                  <FieldLabel>Guest Traveler</FieldLabel>
                  <FieldValue>{cardRequest?.requestedFor?.name}</FieldValue>
                </Field>
              </FieldContainer>
            </CardInfoContainer>
            <StyledDivider />
            <CardDetailsHeader>Card details</CardDetailsHeader>
            <FieldContainer>
              {cardRequest && <LimitField {...{ cardRequest, form }} />}
              {cardRequest?.shippingAddress && cardRequest?.shippingMethod && (
                <>
                  <Field>
                    <FieldLabel>Shipping address</FieldLabel>
                    <FieldValue>{setShippingAddressToAddressText(shippingAddress)}</FieldValue>
                    <FieldValue>{setShippingAddressToSecondLine(shippingAddress)}</FieldValue>
                  </Field>
                  <Field>
                    <FieldLabel>Shipping method</FieldLabel>
                    <FieldValue>{setShippingMethodToText(cardRequest?.shippingMethod)}</FieldValue>
                  </Field>
                </>
              )}
            </FieldContainer>
          </Spin>
        </StyledForm>
      </div>
    </StyledModal>
  );
};

ReviewCardRequestModal.propTypes = {
  cardRequestID: PropTypes.string,
  onCancel: PropTypes.func.isRequired,
  onOk: PropTypes.func.isRequired,
  refetchQueries: PropTypes.array,
  form: PropTypes.object.isRequired,
  onCompleted: PropTypes.func,
};

export default Form.create()(ReviewCardRequestModal);
