import gql from "graphql-tag";

import { CARD_SCHEDULED_EVENTS_FRAGMENT } from "../../services/graphql/fragments";

export const GET_CARD = gql`
  query card($ID: ID!) {
    card(ID: $ID) {
      ID
      orgID
      cardholderID
      defaultCostCenterID
      last4
      limit
      balance
      firstName
      lastName
      billingCycle
      cadence
      cardBehavior
      cardControls {
        amount
        amountBalance
        amountHold
        amountUsed
        dailyAmountLimit
        dailyAmountLimitBalance
        dailyAmountLimitHold
        dailyAmountLimitUsed
        transactionAmountLimit
      }
      cardFormat
      statusCode
      expirationYYMM
      isProvisioning
      isActive
      isAdminLocked
      isPendingClose
      mccControls {
        ID
        amount
        amountBalance
        amountHold
        amountUsed
        dailyAmountLimit
        dailyAmountLimitBalance
        dailyAmountLimitHold
        dailyAmountLimitUsed
        transactionAmountLimit
      }
      mccGroupControls {
        ID
        amount
        amountBalance
        amountHold
        amountUsed
        dailyAmountLimit
        dailyAmountLimitBalance
        dailyAmountLimitHold
        dailyAmountLimitUsed
        transactionAmountLimit
      }
      template {
        ID
        createdAt
        modifiedAt
        orgID
        cardBehavior
        isDefault
        name
        cadence
        cardLimit
        dailyLimit
        description
        transactionLimit
        rules {
          enabled
          limit {
            mccGroups {
              ID
              code
            }
            mccs
            cardLimit
            controlType
            dailyLimit
            transactionLimit
          }
          restrict {
            mccGroups {
              ID
              code
            }
            mccs
            controlType
          }
        }
      }
      templateName
      templateID
      scheduledEvents {
        ...CardScheduledEventFragment
      }
    }
  }
  ${CARD_SCHEDULED_EVENTS_FRAGMENT}
`;

export const GET_CARDHOLDER = gql`
  query cardholder($ID: ID!, $orgID: ID!) {
    user(id: $ID, orgId: $orgID) {
      ID
      firstName
      lastName
      fullName
      phone
      fraudEnrolled
      roles
      defaultCostCenter {
        ID
        name
      }
      billingAddress {
        address
        address1
        address2
        city
        country
        postalCode
        state
      }
    }
  }
`;
