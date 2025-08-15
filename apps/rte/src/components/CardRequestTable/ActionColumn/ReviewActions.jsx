import { useCallback } from "react";
import PropTypes from "prop-types";
import { useApolloClient, useMutation } from "react-apollo";

import { Button } from "@core/ui-legacy";

import { APPROVE_CARD_REQUEST, DENY_CARD_REQUEST } from "../../../services/graphql/mutations";
import { GET_CARD_REQUESTS } from "../../../services/graphql/queries";
import { CARD_REQUEST_STATUS } from "../../../utils/constants";
import CardRequestStatus from "../ActionColumnV2/CardRequestStatus";
import { FixedWidth, ProcessedMessage, ReviewActionsContainer } from "./styles";

const getProcessedMessage = (status) => {
  const prefix = "Card Request";
  if (status === CARD_REQUEST_STATUS.APPROVED) {
    return `${prefix} Approved`;
  }

  if (status === CARD_REQUEST_STATUS.DENIED) {
    return `${prefix} Denied`;
  }

  return `${prefix} has unknown status`;
};

export const removeStaleProcessedRequests = (client, newProcessedCardRequest) => {
  const { cardRequests } = client.readQuery({
    query: GET_CARD_REQUESTS,
    variables: {
      statuses: [CARD_REQUEST_STATUS.IN_REVIEW],
    },
  });

  const filteredCardRequests = cardRequests.filter(
    (cardRequest) => !cardRequest.processedAt || cardRequest.ID === newProcessedCardRequest.ID,
  );

  client.writeQuery({
    query: GET_CARD_REQUESTS,
    variables: {
      statuses: [CARD_REQUEST_STATUS.IN_REVIEW],
    },
    data: {
      cardRequests: filteredCardRequests,
    },
  });
};

const ReviewActions = ({ cardRequest, virtualMultiCardsEnabled, mode }) => {
  const client = useApolloClient();

  const [approve, { loading: approveInProgress }] = useMutation(APPROVE_CARD_REQUEST, {
    variables: {
      cardRequestID: cardRequest.ID,
    },
    onCompleted: ({ approveCardRequest }) =>
      removeStaleProcessedRequests(client, approveCardRequest),
  });

  const [deny, { loading: denyInProgress }] = useMutation(DENY_CARD_REQUEST, {
    variables: {
      cardRequestID: cardRequest.ID,
    },
    onCompleted: ({ denyCardRequest }) => removeStaleProcessedRequests(client, denyCardRequest),
  });

  const handlePropagation = useCallback((e) => e.stopPropagation(), []);

  if (virtualMultiCardsEnabled && cardRequest.processedAt) {
    return <CardRequestStatus {...{ cardRequest, mode }} />;
  }

  if (cardRequest.processedAt) {
    return (
      <ProcessedMessage {...{ status: cardRequest.status }}>
        {getProcessedMessage(cardRequest.status)}
      </ProcessedMessage>
    );
  }

  const buttons = [
    <Button
      {...{
        key: "deny",
        type: "deny",
        onClick: deny,
        loading: denyInProgress,
        disabled: approveInProgress,
      }}
    >
      Deny
    </Button>,
    <Button
      {...{
        key: "primary",
        type: "primary",
        onClick: approve,
        loading: approveInProgress,
        disabled: denyInProgress,
      }}
    >
      Approve
    </Button>,
  ];

  return (
    <ReviewActionsContainer {...{ onClick: handlePropagation }}>
      <FixedWidth>{virtualMultiCardsEnabled ? buttons : buttons.reverse()}</FixedWidth>
    </ReviewActionsContainer>
  );
};

ReviewActions.propTypes = {
  cardRequest: PropTypes.object,
  virtualMultiCardsEnabled: PropTypes.bool,
  mode: PropTypes.string,
};

export default ReviewActions;
