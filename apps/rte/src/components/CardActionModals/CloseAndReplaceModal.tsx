import { useMemo, useState } from "react";
import gql from "graphql-tag";
import { useMutation, useQuery } from "react-apollo";
import { Tooltip } from "react-tippy";
import styled from "styled-components";

import { Form, Radio } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import TooltipIconSvg from "../../assets/imgs/tooltip.svg?react";
import { AlertStyled, ModalStyled } from "../../features/CardsPage/styledComponents";
import type { ReplaceCardModalProps } from "../../features/CardsPage/types";
import { ADDRESS_FRAGMENT } from "../../services/graphql/fragments";
import { shippingOptions } from "../../utils";
import { CARD_TYPE } from "../../utils/constants";
import CardInfoSection from "./CardInfoFragment";
import { ShippingMethodFragment } from "./ShippingMethodFragment";

const GET_USER = gql`
  query user($id: ID!, $orgId: ID) {
    user(id: $id, orgId: $orgId) {
      ID
      billingAddress {
        ...AddressFragment
      }
    }
  }
  ${ADDRESS_FRAGMENT}
`;

const ISSUE_REPLACEMENT_CARD = gql`
  mutation issueReplacementCard($input: IssueReplacementCardInput!) {
    issueReplacementCardRaw(input: $input) {
      cardID
    }
  }
`;

const ShippingMethodTitle = styled.p`
  font-size: 0.75rem;
  font-weight: 500;
  margin-bottom: 0.5rem !important;
  margin-top: 1.5rem !important;
`;

const ColStyled = styled.div`
  #shippingMethod {
    width: 100%;
  }
`;

export const TooltipIcon = styled(TooltipIconSvg)`
  cursor: pointer;
`;

export const TooltipMessage = styled.div`
  background: ${Colors.white};
  padding: 0.5rem 1rem;
  font-size: 0.75rem;
  border-radius: 0.25rem;
`;

export const AddressTitle = styled.div`
  font-size: 0.75rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 0 0.25rem;
  margin-bottom: 0.25rem;
`;

const CloseAndReplaceCardModal = ({ cards, form, onOk, ...otherProps }: ReplaceCardModalProps) => {
  const [shippingMethod, setShippingMethod] = useState("standard");
  const userName = useMemo(
    () => `${cards[0]?.cardholder?.firstName} ${cards[0]?.cardholder?.lastName}`,
    [cards],
  );
  const isVirtualCard = cards[0]?.cardFormat === CARD_TYPE.VIRTUAL;
  const title = isVirtualCard
    ? "The current card will be closed and the user will receive a new card."
    : "The current card will be closed and the user will receive a new card. The new card will be sent to:";

  const { data: cardholder, loading: loadingCardholder } = useQuery(GET_USER, {
    variables: {
      id: cards[0]?.cardholderID,
      orgId: cards[0]?.orgID,
    },
    fetchPolicy: "cache-and-network",
  });
  const billingAddress = cardholder?.user?.billingAddress;

  const [issueReplacementCard, { loading, error }] = useMutation(ISSUE_REPLACEMENT_CARD, {
    onCompleted: ({ issueReplacementCardRaw: { cardID: newCardID } }) => {
      const successNotification = {
        message: `Replacement card issued`,
        description: `${userName}’s new CenterCard is on its way.`,
      };
      if (onOk) {
        onOk({ ...successNotification, refetchData: true, newCardID });
      }
    },
  });

  const handleConfirmReplaceCard = async () => {
    const card = cards[0]!;
    const input = {
      replacedCardID: card.ID,
      reasonCode: "lost",
      userID: card.cardholderID,
      shippingMethod: isVirtualCard ? null : shippingMethod,
    };
    issueReplacementCard({
      variables: { input },
    });
  };

  return (
    <ModalStyled
      {...{
        visible: true,
        okText: "Replace",
        title: "Close & replace card",
        onOk: () => handleConfirmReplaceCard(),
        okButtonProps: { type: "primary", loading },
        cancelButtonProps: { type: "cancel" },
        width: "42rem",
        ...otherProps,
      }}
    >
      <>
        {error && (
          <AlertStyled
            {...{
              message: "Oops! Something went wrong. Please try again.",
              type: "error",
              showIcon: true,
            }}
          />
        )}
        <p>{title}</p>
        <CardInfoSection {...{ card: cards[0]!, userName }} />
        {cardholder && !loadingCardholder && !isVirtualCard && (
          <>
            <AddressTitle>
              Address
              <Tooltip
                html={
                  <TooltipMessage>
                    The card will be sent to the user’s address in their profile.
                  </TooltipMessage>
                }
                position="top"
                trigger="mouseenter"
              >
                <TooltipIcon role="img" aria-label="Help" />
              </Tooltip>
            </AddressTitle>
            <>
              {[billingAddress.address, billingAddress.address2 || ""].filter(Boolean).join(", ")}
              <div>{`${billingAddress.city}, ${billingAddress.state} ${billingAddress.postalCode}`}</div>
            </>
            <ColStyled>
              <ShippingMethodTitle as="h6">Choose a shipping method</ShippingMethodTitle>
              <Form.Field
                as={Radio.Group}
                options={{
                  id: "shippingMethod",
                  initialValue: shippingOptions.STANDARD,
                }}
                item={{
                  form,
                }}
                element={{
                  children: <ShippingMethodFragment {...{ billingAddress, setShippingMethod }} />,
                }}
              />
            </ColStyled>
          </>
        )}
      </>
    </ModalStyled>
  );
};

export default Form.create<ReplaceCardModalProps>()(CloseAndReplaceCardModal);
