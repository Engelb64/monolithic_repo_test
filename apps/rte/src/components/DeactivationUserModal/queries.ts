import gql from "graphql-tag";

import { cardStatusCodesEnums as CARD_STATUS } from "../../utils";

export const GET_CARD_IDS = gql`
    query cards(
        $userID: String
    ) {
        cards(
            limit: -1
            status: "${CARD_STATUS.Open},${CARD_STATUS.Inactive},${CARD_STATUS.IssuedInactive},${CARD_STATUS.FraudBlocked}"
            includeguestcards: true
            userids: $userID
        ) {
            items {
                ID
            }
        }
    }
`;

export const GET_OPEN_CARD_IDS = gql`
    query cards(
        $userID: String
    ) {
        cards(
            limit: -1
            status: "${CARD_STATUS.Open},${CARD_STATUS.IssuedInactive}"
            includeguestcards: true
            userids: $userID
        ) {
            items {
                ID
            }
        }
    }
`;

export const GET_CARD_REQUEST_IDS = gql`
  query cardRequests($userID: ID) {
    cardRequestSearch(input: { requestedForIDs: [$userID], statuses: [inReview] }) {
      ID
    }
  }
`;
