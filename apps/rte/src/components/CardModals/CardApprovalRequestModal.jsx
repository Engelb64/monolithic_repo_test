import gql from "graphql-tag";
import PropTypes from "prop-types";

import { convertToPennies } from "@core/ui-legacy/utils";

import { CREATE_CARD_APPROVAL_REQUEST } from "../../services/graphql/mutations";
import { getCardProgram, getShippingAddressForCard } from "../../utils";
import CardModal from "./CardModal";

export const GET_USER_CARD_ORDERING = gql`
  query user($id: ID!) {
    user(id: $id) {
      ID
      cardOrdering {
        status
        cardApprovalRequestID
      }
    }
  }
`;

const CardApprovalRequestModal = ({ user, authUser, onOk, history, onCancel }) => {
  const {
    organization: { cardPrograms, shippingAddress },
  } = authUser;

  const selectedCardProgram = cardPrograms && getCardProgram(cardPrograms);
  const shippingAddressForCard = getShippingAddressForCard(
    shippingAddress,
    selectedCardProgram,
    user.billingAddress,
  );
  const mutation = CREATE_CARD_APPROVAL_REQUEST;
  const query = {
    query: GET_USER_CARD_ORDERING,
    variables: {
      id: user.ID,
    },
  };

  const okText = "Request new card";
  const title = "Request card for";
  const redirectLinkComponent = () => history.push(`/admin/users/${user.ID}/edit`);

  const handleCreateCardApprovalRequest = (createCardApprovalRequest, values) => {
    const { address, city, state, postalCode } = shippingAddressForCard;
    const input = {
      requestor: authUser.ID,
      cardInfo: {
        userID: user.ID,
        limit: convertToPennies(values.cardLimit),
        shippingMethod: values.shippingMethod,
        cardProgramInstanceID: selectedCardProgram.ID,
        address: {
          address,
          city,
          state,
          postalCode,
          country: "USA",
        },
      },
    };
    createCardApprovalRequest({ variables: { input } });
  };

  return (
    <CardModal
      {...{
        user,
        onOk,
        onCancel,
        redirectLinkComponent,
        handleRequest: handleCreateCardApprovalRequest,
        mutation,
        query,
        okText,
        title,
        isCardRequest: true,
        shippingAddress: shippingAddressForCard,
        selectedCardProgram,
      }}
    />
  );
};

CardApprovalRequestModal.propTypes = {
  user: PropTypes.object.isRequired,
  authUser: PropTypes.object,
  onOk: PropTypes.func,
  onCancel: PropTypes.func,
  history: PropTypes.object,
};

export default CardApprovalRequestModal;
