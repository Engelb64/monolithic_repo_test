import gql from "graphql-tag";

import { ADDRESS_FRAGMENT, CARD_FRAGMENT } from "../../services/graphql/fragments";

export const UPDATE_USER = gql`
  mutation updateUser($id: ID!, $input: UpdateUserInput!) {
    updateUser(id: $id, input: $input) {
      ID
      billingAddress {
        ...AddressFragment
      }
      costCenters {
        ID
        name
      }
      defaultApprover {
        ID
        name
        ruleID
      }
      defaultApprover @client {
        ID
        name
        ruleID
      }
      defaultCostCenter {
        ID
        name
      }
      delegateOf {
        ID
        firstName
        lastName
        #fullName @client
      }
      travelArrangerOf {
        ID
        firstName
        lastName
      }
      travelArrangerOfInfo {
        scope
        userType
        costCenters {
          ID
          name
        }
        users {
          ID
          firstName
          lastName
        }
      }
      firstName
      lastName
      fullName
      employeeID
      roles
      flags
      emailStatus
      undeliverableReason
      insightsViewerOf {
        costCenters {
          ID
          name
        }
      }
      cardItems {
        ...CardFragment
      }
    }
  }
  ${CARD_FRAGMENT}
  ${ADDRESS_FRAGMENT}
`;
