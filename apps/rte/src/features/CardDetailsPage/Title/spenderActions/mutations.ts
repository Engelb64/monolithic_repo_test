import gql from "graphql-tag";

export const UPDATE_CARD_STATUS = gql`
  mutation updateCardStatus($ID: ID!, $status: String!, $isAdminLocked: Boolean) {
    updateCardStatus(id: $ID, statusCode: $status, isAdminLocked: $isAdminLocked) {
      ID
      statusCode
    }
  }
`;

export const ISSUE_REPLACEMENT_CARD = gql`
  mutation issueReplacementCard($cardID: ID!, $userID: ID!) {
    issueReplacementCardRaw(
      input: {
        replacedCardID: $cardID
        userID: $userID
        reasonCode: "stolen"
        shippingMethod: "standard"
      }
    ) {
      cardID
    }
  }
`;
