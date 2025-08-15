import { MockedProvider } from "@apollo/react-testing";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, wait, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import Index from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { UPDATE_NOTIFICATIONS_EMAILS } from "../../../services/graphql/mutations";
import {
  GET_DWOLLA_CUSTOMER,
  GET_NOTIFICATIONS_EMAILS,
  GET_ORG_DWOLLA_CUSTOMER_INFO,
  GET_USERS_FOR_DROPDOWN,
} from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import featureFlags from "../../../utils/featureFlags";
import {
  DASHBOARD_LAYOUT_ID,
  DayOfWeekEnum,
  FrequencyEnum,
  NOTIFICATION_APR_REMINDERS_CBX,
  NOTIFICATION_APR_REMINDERS_DAYSOFWEEK,
  NOTIFICATION_APR_REMINDERS_FREQUENCY_LASTWEEK,
  NOTIFICATION_APR_REMINDERS_RECIPIENTS,
  NOTIFICATION_DECLINES_CBX,
  NOTIFICATION_DECLINES_RECIPIENTS,
  NOTIFICATION_LOWCARD_RECIPIENTS,
  NOTIFICATION_LOWCARD_THRESHOLD,
  NOTIFICATION_LOWFUNDS_CBX,
  NOTIFICATION_LOWFUNDS_RECIPIENTS,
  NOTIFICATION_LOWFUNDS_THRESHOLD,
  NOTIFICATION_SUB_REMINDERS_CBX,
  NOTIFICATION_SUB_REMINDERS_DAYSOFWEEK,
  NOTIFICATION_SUB_REMINDERS_FREQUENCY_WEEKLY,
  NOTIFICATION_SUB_REMINDERS_RECIPIENTS,
  NOTIFICATION_TYPES,
} from "../constants";

jest.setTimeout(10000);
const authUserMock = {
  ID: "5ce46eed6b24680e065a0be2",
  roles: [RoleCode.FM],
  organization: {
    ID: "123",
    currencyCode: "USD",
    cardPrograms: [
      {
        ID: "XX123|YY2Y2",
        name: "Comdata Credit",
        active: true,
        issueCards: true,
        __typename: "CardProgram",
      },
    ],
    shippingAddress: {
      address1: "855 106th Ave NE",
      city: "BELLEVUE",
      country: "USA",
      postalCode: "98004",
      state: "WA",
    },
  },
  toggles: [featureFlags.REIMBURSEMENTS],
};

const authUserMockWithoutToggle = {
  ID: "5ce46eed6b24680e065a0be2",
  organization: {
    ID: "123",
    currencyCode: "USD",
    cardPrograms: [
      {
        ID: "XX123|YY2Y2",
        name: "Comdata Credit",
        active: true,
        issueCards: true,
        __typename: "CardProgram",
      },
    ],
    shippingAddress: {
      address1: "855 106th Ave NE",
      city: "BELLEVUE",
      country: "USA",
      postalCode: "98004",
      state: "WA",
    },
  },
  toggles: [featureFlags.REIMBURSEMENTS],
};

const mockFirstUser = {
  ID: "mockFirst",
  fullName: "FOne LOne",
  emailAddress: "FOne@example.com",
  __typename: "SimpleUser",
};
const mockSecondUser = {
  ID: "mockSecond",
  fullName: "FTwo LTwo",
  emailAddress: "FTwo@example.com",
  __typename: "SimpleUser",
};
const mockThirdUser = {
  ID: "mockThird",
  fullName: "FThree LThree",
  emailAddress: "FThree@example.com",
  __typename: "SimpleUser",
};
const mockFourthUser = {
  ID: "mockFourth",
  fullName: "FFour LFour",
  emailAddress: "FFour@example.com",
  __typename: "SimpleUser",
};

const mocksRequests = [
  {
    request: {
      query: GET_USERS_FOR_DROPDOWN,
      notifyOnNetworkStatusChange: true,
      variables: {
        limit: 25,
        archived: false,
      },
    },
    result: {
      data: {
        simpleUsers: {
          items: [mockFirstUser, mockSecondUser],
          pagination: {
            totalItems: 2,
            next: "",
            previousOffset: null,
            offset: "",
            pages: 1,
            __typename: "Pagination",
          },
          __typename: "SimpleUsers",
        },
      },
    },
  },
  {
    request: {
      query: GET_ORG_DWOLLA_CUSTOMER_INFO,
      variables: {
        orgID: 1,
      },
      fetchPolicy: "no-cache",
      notifyOnNetworkStatusChange: true,
    },
    result: {
      data: {
        orgDwollaCustomerInfo: {
          customerID: "80eec0b9-403a-4cc4-8b64-b1e30a5d2b35",
          fundingSources: [],
          isDirectReimbursable: false,
          __typename: "DwollaCustomerOrgInfo",
        },
      },
    },
  },
  {
    request: {
      query: GET_DWOLLA_CUSTOMER,
      variables: {
        customerID: 1,
      },
      fetchPolicy: "no-cache",
      notifyOnNetworkStatusChange: true,
    },
    result: {
      data: {
        dwollaCustomer: {
          firstName: "User",
          lastName: "User",
          email: "fm-nevarro+centerbiz@getcenter.com",
          type: "business",
          status: "verified",
          businessType: "llc",
          _links: {
            beneficialOwners: {
              href: "https://api-sandbox.dwolla.com/customers/80eec0b9-403a-4cc4-8b64-b1e30a5d2b35/beneficial-owners",
              type: "application/vnd.dwolla.v1.hal+json",
              resourceType: "beneficial-owner",
              __typename: "DwollaLink",
            },
            certifyBeneficialOwnership: null,
            verifyWithDocument: null,
            verifyBusinessWithDocument: null,
            uploadDbaDocument: null,
            verifyControllerAndBusinessWithDocument: null,
            __typename: "DwollaCustomerLinks",
          },
          __typename: "DwollaCustomer",
        },
      },
    },
  },
  {
    request: {
      query: GET_NOTIFICATIONS_EMAILS,
      variables: {
        withFullName: true,
      },
      fetchPolicy: "cache-and-network",
    },
    result: {
      data: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            recipients: [mockFirstUser.ID, mockSecondUser.ID],
            recipientsWithFullName: [
              {
                ID: mockFirstUser.ID,
                fullName: mockFirstUser.fullName,
                __typename: "User",
              },
              {
                ID: mockSecondUser.ID,
                fullName: mockSecondUser.fullName,
                __typename: "User",
              },
            ],
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: [0],
              frequency: "weekly",
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.REIMBURSEMENTS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: null,
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
  {
    request: {
      query: UPDATE_NOTIFICATIONS_EMAILS,
      variables: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: true,
            meta: {
              threshold: 0.3,
            },
            recipients: [mockSecondUser.ID],
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: 0.3,
            },
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            isEnabled: false,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: {
              daysOfWeek: [0],
              frequency: "weekly",
            },
          },
          {
            type: NOTIFICATION_TYPES.REIMBURSEMENTS,
            isEnabled: false,
            recipients: [],
            meta: null,
          },
        ],
      },
    },
    result: {
      data: {
        updateNotificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: true,
            recipients: [mockSecondUser.ID],
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "UpdateNotificationsEmails",
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            isEnabled: false,
            recipients: [],
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "UpdateNotificationsEmails",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "UpdateNotificationsEmails",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: [0],
              frequency: "weekly",
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
  {
    request: {
      query: GET_NOTIFICATIONS_EMAILS,
      variables: {
        withFullName: true,
      },
      fetchPolicy: "cache-and-network",
    },
    result: {
      data: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: true,
            recipients: [mockSecondUser.ID],
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "UpdateNotificationsEmails",
            recipientsWithFullName: [
              {
                ID: mockSecondUser.ID,
                fullName: mockSecondUser.fullName,
                __typename: "User",
              },
            ],
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: [0],
              frequency: "weekly",
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
];

const mocksRequests2 = [
  {
    request: {
      query: GET_USERS_FOR_DROPDOWN,
      notifyOnNetworkStatusChange: true,
      variables: {
        limit: 25,
        archived: false,
      },
    },
    result: {
      data: {
        simpleUsers: {
          items: [mockThirdUser, mockFourthUser],
          pagination: {
            totalItems: 2,
            next: "",
            previousOffset: null,
            offset: "",
            pages: 1,
            __typename: "Pagination",
          },
          __typename: "SimpleUsers",
        },
      },
    },
  },
  {
    request: {
      query: GET_NOTIFICATIONS_EMAILS,
      variables: {
        withFullName: true,
      },
      fetchPolicy: "cache-and-network",
    },
    result: {
      data: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            recipients: [mockThirdUser.ID],
            recipientsWithFullName: [
              {
                ID: mockThirdUser.ID,
                fullName: mockThirdUser.fullName,
                __typename: "User",
              },
            ],
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [mockThirdUser.ID, mockFourthUser.ID],
            recipientsWithFullName: [
              {
                ID: mockThirdUser.ID,
                fullName: mockThirdUser.fullName,
                __typename: "User",
              },
              {
                ID: mockFourthUser.ID,
                fullName: mockFourthUser.fullName,
                __typename: "User",
              },
            ],
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.REIMBURSEMENTS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: null,
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
  {
    request: {
      query: UPDATE_NOTIFICATIONS_EMAILS,
      variables: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
            },
            recipients: [mockThirdUser.ID],
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [mockThirdUser.ID],
            isEnabled: true,
            meta: {
              threshold: 0.3,
            },
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            isEnabled: false,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.REIMBURSEMENTS,
            isEnabled: false,
            recipients: [],
            meta: null,
          },
        ],
      },
    },
    result: {
      data: {
        updateNotificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            recipients: [mockThirdUser.ID],
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [mockThirdUser.ID],
            isEnabled: true,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
  {
    request: {
      query: GET_NOTIFICATIONS_EMAILS,
      variables: {
        withFullName: true,
      },
      fetchPolicy: "cache-and-network",
    },
    result: {
      data: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            recipients: [mockThirdUser.ID],
            recipientsWithFullName: [
              {
                ID: mockThirdUser.ID,
                fullName: mockThirdUser.fullName,
                __typename: "User",
              },
            ],
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [mockThirdUser.ID],
            recipientsWithFullName: [
              {
                ID: mockThirdUser.ID,
                fullName: mockThirdUser.fullName,
                __typename: "User",
              },
            ],
            isEnabled: true,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
  {
    request: {
      query: UPDATE_NOTIFICATIONS_EMAILS,
      variables: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
            },
            recipients: [mockThirdUser.ID],
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [mockThirdUser.ID, mockFourthUser.ID],
            isEnabled: true,
            meta: {
              threshold: 2300,
            },
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            isEnabled: false,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.REIMBURSEMENTS,
            isEnabled: false,
            recipients: [],
            meta: null,
          },
        ],
      },
    },
    result: {
      data: {
        updateNotificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            recipients: [mockThirdUser.ID],
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [mockThirdUser.ID, mockFourthUser.ID],
            isEnabled: true,
            meta: {
              threshold: 2300,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
  {
    request: {
      query: GET_NOTIFICATIONS_EMAILS,
      variables: {
        withFullName: true,
      },
      fetchPolicy: "cache-and-network",
    },
    result: {
      data: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            recipients: [mockThirdUser.ID],
            recipientsWithFullName: [
              {
                ID: mockThirdUser.ID,
                fullName: mockThirdUser.fullName,
                __typename: "User",
              },
            ],
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [mockThirdUser.ID, mockFourthUser.ID],
            recipientsWithFullName: [
              {
                ID: mockThirdUser.ID,
                fullName: mockThirdUser.fullName,
                __typename: "User",
              },
              {
                ID: mockFourthUser.ID,
                fullName: mockFourthUser.fullName,
                __typename: "User",
              },
            ],
            isEnabled: true,
            meta: {
              threshold: 2300,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: null,
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: null,
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: null,
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.REIMBURSEMENTS,
            isEnabled: false,
            recipients: [],
            recipientsWithFullName: [],
            meta: null,
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
  {
    request: {
      query: UPDATE_NOTIFICATIONS_EMAILS,
      variables: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
            },
            recipients: [mockThirdUser.ID],
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [mockThirdUser.ID, mockFourthUser.ID],
            isEnabled: false,
            meta: {
              threshold: 0.3,
            },
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            isEnabled: false,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [mockFourthUser.ID],
            isEnabled: true,
            meta: {
              daysOfWeek: [0],
              frequency: FrequencyEnum.weekly,
            },
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.REIMBURSEMENTS,
            isEnabled: false,
            recipients: [],
            meta: null,
          },
        ],
      },
    },
    result: {
      data: {
        updateNotificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            recipients: [mockThirdUser.ID],
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [mockThirdUser.ID, mockFourthUser.ID],
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [mockFourthUser.ID],
            isEnabled: true,
            meta: {
              threshold: null,
              daysOfWeek: [0],
              frequency: FrequencyEnum.weekly,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
  {
    request: {
      query: GET_NOTIFICATIONS_EMAILS,
      variables: {
        withFullName: true,
      },
      fetchPolicy: "cache-and-network",
    },
    result: {
      data: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            recipients: [mockThirdUser.ID],
            recipientsWithFullName: [
              {
                ID: mockThirdUser.ID,
                fullName: mockThirdUser.fullName,
                __typename: "User",
              },
            ],
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [mockThirdUser.ID, mockFourthUser.ID],
            recipientsWithFullName: [
              {
                ID: mockThirdUser.ID,
                fullName: mockThirdUser.fullName,
                __typename: "User",
              },
              {
                ID: mockFourthUser.ID,
                fullName: mockFourthUser.fullName,
                __typename: "User",
              },
            ],
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: null,
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [mockFourthUser.ID],
            recipientsWithFullName: [
              {
                ID: mockFourthUser.ID,
                fullName: mockFourthUser.fullName,
                __typename: "User",
              },
            ],
            isEnabled: true,
            meta: {
              threshold: null,
              daysOfWeek: [0],
              frequency: FrequencyEnum.weekly,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: null,
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.REIMBURSEMENTS,
            isEnabled: false,
            recipients: [],
            recipientsWithFullName: [],
            meta: null,
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
  {
    request: {
      query: UPDATE_NOTIFICATIONS_EMAILS,
      variables: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
            },
            recipients: [mockThirdUser.ID],
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [mockThirdUser.ID, mockFourthUser.ID],
            isEnabled: false,
            meta: {
              threshold: 0.3,
            },
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            isEnabled: false,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [mockThirdUser.ID],
            isEnabled: true,
            meta: {
              daysOfWeek: [0, 1, 2],
              frequency: FrequencyEnum.lastWeekOfTheMonth,
            },
          },
          {
            type: NOTIFICATION_TYPES.REIMBURSEMENTS,
            isEnabled: false,
            recipients: [],
            meta: null,
          },
        ],
      },
    },
    result: {
      data: {
        updateNotificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            recipients: [mockThirdUser.ID],
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [mockThirdUser.ID, mockFourthUser.ID],
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [mockThirdUser.ID],
            isEnabled: true,
            meta: {
              threshold: null,
              daysOfWeek: [0, 1, 2],
              frequency: FrequencyEnum.lastWeekOfTheMonth,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
  {
    request: {
      query: GET_NOTIFICATIONS_EMAILS,
      variables: {
        withFullName: true,
      },
      fetchPolicy: "cache-and-network",
    },
    result: {
      data: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            recipients: [mockThirdUser.ID],
            recipientsWithFullName: [
              {
                ID: mockThirdUser.ID,
                fullName: mockThirdUser.fullName,
                __typename: "User",
              },
            ],
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [mockThirdUser.ID, mockFourthUser.ID],
            recipientsWithFullName: [
              {
                ID: mockThirdUser.ID,
                fullName: mockThirdUser.fullName,
                __typename: "User",
              },
              {
                ID: mockFourthUser.ID,
                fullName: mockFourthUser.fullName,
                __typename: "User",
              },
            ],
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: null,
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [mockThirdUser.ID],
            recipientsWithFullName: [
              {
                ID: mockThirdUser.ID,
                fullName: mockThirdUser.fullName,
                __typename: "User",
              },
            ],
            isEnabled: true,
            meta: {
              threshold: null,
              daysOfWeek: [0, 1, 2],
              frequency: FrequencyEnum.lastWeekOfTheMonth,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
];

const mocksRequests3 = [
  {
    request: {
      query: GET_USERS_FOR_DROPDOWN,
      notifyOnNetworkStatusChange: true,
      variables: {
        limit: 25,
        archived: false,
      },
    },
    result: {
      data: {
        simpleUsers: {
          items: [mockFirstUser, mockSecondUser],
          pagination: {
            totalItems: 2,
            next: "",
            previousOffset: null,
            offset: "",
            pages: 1,
            __typename: "Pagination",
          },
          __typename: "SimpleUsers",
        },
      },
    },
  },
  {
    request: {
      query: GET_NOTIFICATIONS_EMAILS,
      variables: {
        withFullName: true,
      },
      fetchPolicy: "cache-and-network",
    },
    result: {
      data: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            recipients: [],
            recipientsWithFullName: [],
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.REIMBURSEMENTS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
  {
    request: {
      query: UPDATE_NOTIFICATIONS_EMAILS,
      variables: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
            },
            recipients: [],
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: 0.3,
            },
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [mockFirstUser.ID],
            isEnabled: true,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: null,
          },
          {
            type: NOTIFICATION_TYPES.REIMBURSEMENTS,
            isEnabled: false,
            recipients: [],
            meta: null,
          },
        ],
      },
    },
    result: {
      data: {
        updateNotificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            recipients: [],
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "UpdateNotificationsEmails",
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            isEnabled: false,
            recipients: [],
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "UpdateNotificationsEmails",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [mockFirstUser.ID],
            isEnabled: true,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "UpdateNotificationsEmails",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
  {
    request: {
      query: GET_NOTIFICATIONS_EMAILS,
      variables: {
        withFullName: true,
      },
      fetchPolicy: "cache-and-network",
    },
    result: {
      data: {
        notificationsEmails: [
          {
            type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            recipients: [],
            recipientsWithFullName: [],
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: 0.3,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.CARD_DECLINES,
            recipients: [mockFirstUser.ID],
            recipientsWithFullName: [
              {
                ID: mockFirstUser.ID,
                fullName: mockFirstUser.fullName,
                __typename: "User",
              },
            ],
            isEnabled: true,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
          {
            type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
            recipients: [],
            recipientsWithFullName: [],
            isEnabled: false,
            meta: {
              threshold: null,
              daysOfWeek: null,
              frequency: null,
              __typename: "MetaProp",
            },
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
  },
];

jest.mock("../../../services/rest/api");

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <MemoryRouter>
    <QueryClientProvider client={new QueryClient()}>
      <MockedProvider
        cache={mockCache}
        resolvers={localResolvers.resolvers}
        mocks={mocks}
        addTypename
      >
        <AuthUserContext.Provider value={authUser}>
          <div id={DASHBOARD_LAYOUT_ID}>
            <Notifier />
            <Index {...rest} />
          </div>
        </AuthUserContext.Provider>
      </MockedProvider>
    </QueryClientProvider>
  </MemoryRouter>
);

describe("NotificationsPage component", () => {
  afterEach(async () => {
    mockCache.reset();
    jest.clearAllMocks();
    Notifier.remove();
  });

  it("should render without crashing", () => {
    const { getByText } = render(<TestComponent mocks={mocksRequests} />);
    expect(getByText("Notifications")).toBeInTheDocument();
  });

  it("should render correct body title", async () => {
    const { getByText } = render(<TestComponent mocks={mocksRequests} />);
    await waitFor(() => {
      expect(getByText("Low Card Balance")).toBeInTheDocument();
    });
  });

  it("should render correct checkbox title", async () => {
    const { findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const lowCardBalanceCheckbox = await findByTestId("notification-lowcard-cbx");

    expect(lowCardBalanceCheckbox).toBeInTheDocument();
  });

  it("should render disabled buttons", async () => {
    const { findByTestId } = render(<TestComponent mocks={mocksRequests} />);
    const cancelBtn = await findByTestId("notification-cancel-btn");
    const saveBtn = await findByTestId("notification-save-btn");
    const lowCardBalanceCheckbox = await findByTestId("notification-lowcard-cbx");

    expect(lowCardBalanceCheckbox).toBeInTheDocument();
    expect(cancelBtn).toBeDisabled();
    expect(saveBtn).toBeDisabled();
  });

  it("should render active buttons", async () => {
    const { findByTestId } = render(<TestComponent mocks={mocksRequests} />);
    const cancelBtn = await findByTestId("notification-cancel-btn");
    const saveBtn = await findByTestId("notification-save-btn");
    const lowCardBalanceCheckbox = await findByTestId("notification-lowcard-cbx");

    fireEvent.click(lowCardBalanceCheckbox);
    expect(lowCardBalanceCheckbox).toBeChecked();
    expect(cancelBtn).toBeEnabled();
    expect(saveBtn).toBeEnabled();

    fireEvent.click(lowCardBalanceCheckbox);
    expect(lowCardBalanceCheckbox).not.toBeChecked();
    expect(cancelBtn).toBeEnabled();
    expect(saveBtn).toBeEnabled();
  });

  it("should show modal after click cancel and discard button", async () => {
    const { getByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);
    const saveBtn = await findByTestId("notification-save-btn");
    const cancelBtn = await findByTestId("notification-cancel-btn");
    const lowCardBalanceCheckbox = await findByTestId("notification-lowcard-cbx");

    fireEvent.click(lowCardBalanceCheckbox);
    expect(lowCardBalanceCheckbox).toBeChecked();
    expect(cancelBtn).toBeEnabled();
    expect(saveBtn).toBeEnabled();

    fireEvent.click(cancelBtn);

    const modal = getByText("The changes to the notifications pages will not be saved.");

    const discardBtn = getByText("Discard changes");
    expect(modal).toBeInTheDocument();

    fireEvent.click(discardBtn);

    expect(saveBtn).toBeDisabled();
    expect(cancelBtn).toBeDisabled();
  });

  it("should show modal after click cancel and cancel modal button", async () => {
    const { getByText, findByTestId } = render(<TestComponent mocks={mocksRequests} />);
    const saveBtn = await findByTestId("notification-save-btn");
    const cancelBtn = await findByTestId("notification-cancel-btn");
    const lowCardBalanceCheckbox = await findByTestId("notification-lowcard-cbx");

    fireEvent.click(lowCardBalanceCheckbox);
    expect(lowCardBalanceCheckbox).toBeChecked();
    expect(cancelBtn).toBeEnabled();
    expect(saveBtn).toBeEnabled();

    fireEvent.click(cancelBtn);

    const modal = getByText("The changes to the notifications pages will not be saved.");

    const cancelModal = await findByTestId("cancel-modal");
    expect(modal).toBeInTheDocument();

    fireEvent.click(cancelModal);

    expect(saveBtn).toBeEnabled();
    expect(cancelBtn).toBeEnabled();
  });

  it("should send success after click save", async () => {
    const { findByTestId, getByRole, getByText } = render(<TestComponent mocks={mocksRequests} />);
    const saveBtn = await findByTestId("notification-save-btn");
    const cancelBtn = await findByTestId("notification-cancel-btn");
    const lowCardBalanceCheckbox = await findByTestId("notification-lowcard-cbx");
    fireEvent.click(lowCardBalanceCheckbox);
    const select = await findByTestId(NOTIFICATION_LOWCARD_RECIPIENTS);
    fireEvent.click(select);
    const dropdown = getByRole("listbox");
    const { getByText: getByTextDD } = within(dropdown);
    const item = getByTextDD(mockFirstUser.fullName);
    fireEvent.click(item);
    fireEvent.click(saveBtn);

    await waitFor(() => {
      const notifier = getByText("Your changes to the notifications settings have been saved.");

      expect(notifier).toBeInTheDocument();
      expect(cancelBtn).toBeDisabled();
      expect(saveBtn).toBeDisabled();
    });
  });

  it("should send error after click save", async () => {
    const request = [...mocksRequests];

    request[2] = {
      request: {
        query: UPDATE_NOTIFICATIONS_EMAILS,
        variables: {
          notificationsEmails: [
            {
              type: NOTIFICATION_TYPES.LOW_CARD_BALANCE,
              isEnabled: true,
              recipients: [mockFirstUser.ID],
              meta: {
                threshold: 0.3,
              },
            },
            {
              type: NOTIFICATION_TYPES.LOW_PROGRAM_FUNDS,
              isEnabled: false,
              recipients: [],
              meta: {
                threshold: 0.3,
              },
            },
            {
              type: NOTIFICATION_TYPES.CARD_DECLINES,
              isEnabled: false,
              recipients: [],
              meta: null,
            },
            {
              type: NOTIFICATION_TYPES.SUBMITTAL_REMINDERS,
              isEnabled: false,
              recipients: [],
              meta: null,
            },
            {
              type: NOTIFICATION_TYPES.APPROVAL_REMINDERS,
              isEnabled: false,
              recipients: [],
              meta: {
                daysOfWeek: [0],
                frequency: "weekly",
              },
            },
            {
              type: NOTIFICATION_TYPES.REIMBURSEMENTS,
              isEnabled: false,
              recipients: [],
              meta: null,
            },
          ],
        },
      },
      error: new Error("Error"),
    };

    const { getByText, findByTestId, getByRole } = render(<TestComponent mocks={request} />);
    const saveBtn = await findByTestId("notification-save-btn");
    const cancelBtn = await findByTestId("notification-cancel-btn");
    const lowCardBalanceCheckbox = await findByTestId("notification-lowcard-cbx");
    fireEvent.click(lowCardBalanceCheckbox);
    const select = await findByTestId(NOTIFICATION_LOWCARD_RECIPIENTS);
    fireEvent.click(select);
    const dropdown = getByRole("listbox");
    const { getByText: getByTextDD } = within(dropdown);
    const item = getByTextDD(mockSecondUser.fullName);
    fireEvent.click(item);
    fireEvent.click(saveBtn);
    await waitFor(() => {
      const notifier = getByText("Your changes to the notifications settings have not been saved.");

      expect(notifier).toBeInTheDocument();
      expect(cancelBtn).toBeEnabled();
      expect(saveBtn).toBeEnabled();
    });
  });

  it("should show low balance threshold dropdown", async () => {
    const { getByRole, findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const lowCardBalanceCheckbox = await findByTestId("notification-lowcard-cbx");

    fireEvent.click(lowCardBalanceCheckbox);
    expect(lowCardBalanceCheckbox).toBeChecked();

    await wait();

    const select = await findByTestId(NOTIFICATION_LOWCARD_THRESHOLD);
    fireEvent.click(select);
    const dropdown = getByRole("listbox");
    const { getByText, queryByText } = within(dropdown);
    expect(getByText("10%")).toBeInTheDocument();
    expect(getByText("50%")).toBeInTheDocument();
    expect(getByText("90%")).toBeInTheDocument();
    expect(queryByText("100%")).toBeInTheDocument();
    expect(queryByText("0%")).not.toBeInTheDocument();
    expect(queryByText("110%")).not.toBeInTheDocument();
  });

  it("should show recipients dropdown", async () => {
    const { getByRole, findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const lowCardBalanceCheckbox = await findByTestId("notification-lowcard-cbx");

    fireEvent.click(lowCardBalanceCheckbox);
    expect(lowCardBalanceCheckbox).toBeChecked();

    await wait();

    const select = await findByTestId(NOTIFICATION_LOWCARD_RECIPIENTS);
    fireEvent.click(select);
    const dropdown = getByRole("listbox");
    const { getByText } = within(dropdown);

    expect(getByText(mockFirstUser.fullName)).toBeInTheDocument();
    expect(getByText(mockSecondUser.fullName)).toBeInTheDocument();
  });

  it("low Program Funds - should send success after click save", async () => {
    const { findByTestId, getByRole, getByText } = render(<TestComponent mocks={mocksRequests2} />);
    const saveBtn = await findByTestId("notification-save-btn");
    const cancelBtn = await findByTestId("notification-cancel-btn");
    const lowProgramFundsCheckbox = await findByTestId(NOTIFICATION_LOWFUNDS_CBX);
    fireEvent.click(lowProgramFundsCheckbox);
    const select = await findByTestId(NOTIFICATION_LOWFUNDS_RECIPIENTS);
    fireEvent.click(select);

    const dropdown = getByRole("listbox");
    const { getByText: getByTextDD } = within(dropdown);
    const item = getByTextDD(mockFourthUser.fullName);
    fireEvent.click(item);
    fireEvent.click(saveBtn);

    await waitFor(() => {
      const notifier = getByText("Your changes to the notifications settings have been saved.");

      expect(notifier).toBeInTheDocument();
      expect(cancelBtn).toBeDisabled();
      expect(saveBtn).toBeDisabled();
    });
  });

  it("low Program Funds - should show low balance threshold dropdown", async () => {
    const { findByTestId, getByText } = render(<TestComponent mocks={mocksRequests2} />);

    const lowProgramFundsCheckbox = await findByTestId(NOTIFICATION_LOWFUNDS_CBX);

    fireEvent.click(lowProgramFundsCheckbox);
    expect(lowProgramFundsCheckbox).toBeChecked();

    await wait();

    const input = await findByTestId(NOTIFICATION_LOWFUNDS_THRESHOLD);
    fireEvent.change(input, { target: { value: "23" } });
    const saveBtn = await findByTestId("notification-save-btn");
    fireEvent.click(saveBtn);

    await waitFor(() => {
      const notifier = getByText("Your changes to the notifications settings have been saved.");

      expect(notifier).toBeInTheDocument();
      expect(saveBtn).toBeDisabled();
    });
  });

  it("card Declines block should be present", async () => {
    const { findByTestId } = render(<TestComponent mocks={mocksRequests} />);

    const cardDeclinesCheckbox = await findByTestId(NOTIFICATION_DECLINES_CBX);

    expect(cardDeclinesCheckbox).toBeInTheDocument();
  });

  it("card Declines - should send success after click save", async () => {
    const { findByTestId, getByRole, getByText } = render(<TestComponent mocks={mocksRequests3} />);
    const saveBtn = await findByTestId("notification-save-btn");
    const cancelBtn = await findByTestId("notification-cancel-btn");
    const cardDeclinesCheckbox = await findByTestId(NOTIFICATION_DECLINES_CBX);
    fireEvent.click(cardDeclinesCheckbox);
    const select = await findByTestId(NOTIFICATION_DECLINES_RECIPIENTS);
    fireEvent.click(select);

    const dropdown = getByRole("listbox");
    const { getByText: getByTextDD } = within(dropdown);
    const item = getByTextDD(mockFirstUser.fullName);
    fireEvent.click(item);
    fireEvent.click(saveBtn);
    await waitFor(() => {
      const notifier = getByText("Your changes to the notifications settings have been saved.");

      expect(notifier).toBeInTheDocument();
      expect(cancelBtn).toBeDisabled();
      expect(saveBtn).toBeDisabled();
    });
  });

  it("reminders - should send success after click save", async () => {
    const { findByTestId, getByRole, getByText } = render(<TestComponent mocks={mocksRequests2} />);
    const saveBtn = await findByTestId("notification-save-btn");
    const cancelBtn = await findByTestId("notification-cancel-btn");
    const subRemindersCheckbox = await findByTestId(NOTIFICATION_SUB_REMINDERS_CBX);
    fireEvent.click(subRemindersCheckbox);

    const subRemindersFrequency = await findByTestId(NOTIFICATION_SUB_REMINDERS_FREQUENCY_WEEKLY);
    fireEvent.click(subRemindersFrequency);

    const select = await findByTestId(NOTIFICATION_SUB_REMINDERS_RECIPIENTS);
    fireEvent.click(select);
    const dropdown = getByRole("listbox");
    const { getByText: getByTextDD } = within(dropdown);
    const item = getByTextDD(mockFourthUser.fullName);
    fireEvent.click(item);

    const selectDays = await findByTestId(NOTIFICATION_SUB_REMINDERS_DAYSOFWEEK);
    fireEvent.click(selectDays);
    const itemDays = getByText(DayOfWeekEnum[0]);
    fireEvent.click(itemDays);

    fireEvent.click(saveBtn);
    await waitFor(() => {
      const notifier = getByText("Your changes to the notifications settings have been saved.");

      expect(notifier).toBeInTheDocument();
      expect(cancelBtn).toBeDisabled();
      expect(saveBtn).toBeDisabled();
    });
  });

  it("reminders Approval - should send success after click save", async () => {
    const { findByTestId, getByRole, getByText } = render(<TestComponent mocks={mocksRequests2} />);
    await wait();
    const saveBtn = await findByTestId("notification-save-btn");
    const cancelBtn = await findByTestId("notification-cancel-btn");
    const aprRemindersCheckbox = await findByTestId(NOTIFICATION_APR_REMINDERS_CBX);
    fireEvent.click(aprRemindersCheckbox);

    const aprRemindersFrequency = await findByTestId(NOTIFICATION_APR_REMINDERS_FREQUENCY_LASTWEEK);
    fireEvent.click(aprRemindersFrequency);

    const select = await findByTestId(NOTIFICATION_APR_REMINDERS_RECIPIENTS);
    fireEvent.click(select);
    await wait();
    const dropdown = getByRole("listbox");
    const { getByText: getByTextDD } = within(dropdown);
    const item = getByTextDD(mockThirdUser.fullName);
    fireEvent.click(item);
    await wait();
    const selectDays = await findByTestId(NOTIFICATION_APR_REMINDERS_DAYSOFWEEK);
    fireEvent.click(selectDays);
    let itemDays = getByText(DayOfWeekEnum[0]);
    await wait();
    fireEvent.click(itemDays);
    itemDays = getByText(DayOfWeekEnum[1]);
    await wait();
    fireEvent.click(itemDays);
    itemDays = getByText(DayOfWeekEnum[2]);
    await wait();
    fireEvent.click(itemDays);
    await wait();
    fireEvent.click(saveBtn);
    await waitFor(() => {
      const notifier = getByText("Your changes to the notifications settings have been saved.");

      expect(notifier).toBeInTheDocument();
      expect(cancelBtn).toBeDisabled();
      expect(saveBtn).toBeDisabled();
    });
  });

  it("reimbursements - should be in the document", async () => {
    const { getByText } = render(<TestComponent mocks={mocksRequests} />);
    await wait();
    expect(
      getByText("Notify recipients when events related to Reimbursements occur."),
    ).toBeInTheDocument();
  });

  it("reimbursements - should behave according to dwolla state", async () => {
    const { getByLabelText } = render(<TestComponent mocks={mocksRequests} />);
    await wait();
    expect(getByLabelText("Reimbursements")).toBeDisabled();
  });
});
