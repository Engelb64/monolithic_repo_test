import gql from "graphql-tag";

import { ADDRESS_FRAGMENT } from "../../../services/graphql/fragments";

export const GET_CARDHOLDERS = gql`
  query cardholders {
    users(limit: -1, archived: false) {
      items {
        ID
        fullName
        firstName
        lastName
        roles
        loginRestricted
        billingAddress {
          ...AddressFragment
        }
      }
    }
  }
  ${ADDRESS_FRAGMENT}
`;
