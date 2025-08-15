import { useMemo } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";

import { useFlag } from "@core/feature-flags/clients";
import { convertToPennies } from "@core/ui-legacy/utils";

import { userHasFeatures } from "../../common/userHasFeatures";
import { CARD_FRAGMENT } from "../../services/graphql/fragments";
import { cardBehaviorEnum, getCardProgram, getShippingAddressForCard } from "../../utils";
import { CARD_TYPE } from "../../utils/constants";
import featureFlags from "../../utils/featureFlags";
import { CardIssue } from "../CardIssue";
import CardModal from "./CardModal";
import CardModalV2 from "./CardModalV2";

export const ISSUE_CARD = gql`
  mutation issueCard($input: IssueCardInput!) {
    issueCard(input: $input) {
      ...CardFragment
    }
  }
  ${CARD_FRAGMENT}
`;

export const GET_USER_CARD_ITEMS = gql`
  query user($id: ID!, $showcarditems: Boolean = false) {
    user(id: $id, showcarditems: $showcarditems) {
      ID
      cardOrdering {
        status
        cardApprovalRequestID
      }
      cardItems {
        ...CardFragment
      }
    }
  }
  ${CARD_FRAGMENT}
`;

const IssueCardModal = ({
  user,
  authUser,
  onOk,
  history,
  onCancel,
  queryOptional,
  isCardholderEditable,
  queryVariables = {},
}) => {
  const {
    organization: { cardPrograms, shippingAddress },
  } = authUser;
  const selectedCardProgram = cardPrograms && getCardProgram(cardPrograms);
  const shippingAddressForCard = getShippingAddressForCard(
    shippingAddress,
    selectedCardProgram,
    user.billingAddress,
  );
  const mutation = ISSUE_CARD;
  const hasVirtualMultiCardsFlag = useMemo(
    () => userHasFeatures(authUser.toggles, [featureFlags.VIRTUAL_MULTI_CARD]),
    [authUser.toggles],
  );

  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");

  const query = {
    query: GET_USER_CARD_ITEMS,
    variables: {
      id: user.ID,
      ...queryVariables,
    },
  };
  const okText = "Issue Card";
  const title = "Issue card to";
  const redirectLinkComponent = () => history.push(`/admin/users/${user.ID}/edit`);

  const handleIssueCard = async (issueCard, values) => {
    const { address, city, state, postalCode } = shippingAddressForCard;
    const input = {
      userID: user.ID || values?.userID,
      limit: convertToPennies(values.cardLimit),
      cardProgramInstanceID: selectedCardProgram.ID,
      cardFormat: values.cardFormat,
      cardBehavior: values.cardBehavior ?? cardBehaviorEnum.STANDARD,
      firstName: values.firstName,
      lastName: values.lastName,
      address: {
        address: null,
      },
    };

    if (values.cadence) {
      input.cadence = values.cadence;
    }

    if (values.templateID) {
      input.templateID = values.templateID;
    }

    if (!values.cardFormat || values.cardFormat === CARD_TYPE.PHYSICAL) {
      input.address = {
        address,
        city,
        state,
        postalCode,
        country: "USA",
      };
      input.shippingMethod = values.shippingMethod;
    }

    if (values.isAdminLocked) {
      input.isAdminLocked = values.isAdminLocked;
    }

    await issueCard({
      variables: { input },
    });
  };

  if (hasCardManagementEnhancements) {
    return (
      <CardIssue
        open
        onClose={onCancel}
        user={user}
        authUser={authUser}
        onOk={onOk}
        isCardholderEditable={isCardholderEditable}
        query={user?.ID ? query : queryOptional}
        mutation={mutation}
        handleRequest={handleIssueCard}
      />
    );
  }

  return hasVirtualMultiCardsFlag ? (
    <CardModalV2
      {...{
        user,
        authUser,
        onOk,
        onCancel,
        redirectLinkComponent,
        handleRequest: handleIssueCard,
        mutation,
        query: user?.ID ? query : queryOptional,
        title,
        isCardholderEditable,
      }}
    />
  ) : (
    <CardModal
      {...{
        user,
        authUser,
        onOk,
        onCancel,
        redirectLinkComponent,
        handleRequest: handleIssueCard,
        mutation,
        query,
        okText,
        title,
        selectedCardProgram,
        shippingAddress: shippingAddressForCard,
      }}
    />
  );
};

IssueCardModal.propTypes = {
  user: PropTypes.object.isRequired,
  authUser: PropTypes.object,
  onOk: PropTypes.func,
  onCancel: PropTypes.func,
  history: PropTypes.object,
  queryOptional: PropTypes.object,
  isCardholderEditable: PropTypes.bool,
  queryVariables: PropTypes.object,
};

export default IssueCardModal;
