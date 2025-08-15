import gql from "graphql-tag";

export const GET_CARDHOLDER_NAME = gql`
  query cardholderName($cardholderID: ID!) {
    user(id: $cardholderID) {
      ID
      firstName
      lastName
    }
  }
`;
