import {
  DELETE_DWOLLA_FUNDING_SOURCE,
  REMOVE_DWOLLA_FUNDING_SOURCE_FROM_ORG,
  UPDATE_DIRECT_REIMBURSEMENT_ORG_POLICY,
  UPDATE_NOTIFICATIONS_EMAILS,
} from "../../../services/graphql/mutations";
import {
  GET_DWOLLA_CUSTOMER,
  GET_DWOLLA_FUNDING_SOURCES,
  GET_NOTIFICATIONS_EMAILS,
  GET_ORG_DWOLLA_CUSTOMER_INFO,
  GET_USER_DWOLLA_CUSTOMER_INFO,
  GET_USERS,
  GET_USERS_FOR_DROPDOWN,
} from "../../../services/graphql/queries";

export const MOCK_ORG_ID = "be5d9d18-c782-4f59-be2d-43b7f3c6d940";
export const MOCK_DWOLLA_CUSTOMER_ID = "076a9dc4-7423-4a9d-9a45-71ecacddf9c2";
export const MOCK_DWOLLA_FUNDING_SOURCE_ID = "37424f78-2478-4aba-8155-a8fc60a3265c";

// GET_ORG_DWOLLA_CUSTOMER_INFO
export const withoutOrgDwollaCustomerMock = [
  {
    request: {
      query: GET_ORG_DWOLLA_CUSTOMER_INFO,
      variables: {
        orgID: MOCK_ORG_ID,
      },
    },
    result: {
      data: {
        orgDwollaCustomerInfo: {
          customerID: null,
          isDirectReimbursable: null,
          __typename: "DwollaCustomerID",
        },
      },
    },
  },
];

export const withOrgDwollaCustomerMock = [
  {
    request: {
      query: GET_ORG_DWOLLA_CUSTOMER_INFO,
      variables: {
        orgID: MOCK_ORG_ID,
      },
    },
    result: {
      data: {
        orgDwollaCustomerInfo: {
          customerID: MOCK_DWOLLA_CUSTOMER_ID,
          isDirectReimbursable: false,
          __typename: "DwollaCustomerID",
        },
      },
    },
  },
];

export const withOrgDwollaCustomerDirectOptionSelectedMock = [
  {
    request: {
      query: GET_ORG_DWOLLA_CUSTOMER_INFO,
      variables: {
        orgID: MOCK_ORG_ID,
      },
    },
    result: {
      data: {
        orgDwollaCustomerInfo: {
          customerID: MOCK_DWOLLA_CUSTOMER_ID,
          isDirectReimbursable: true,
          __typename: "DwollaCustomerID",
        },
      },
    },
  },
];

// GET_DWOLLA_FUNDING_SOURCES
export const withVerifiedFundingSourceMock = [
  {
    request: {
      query: GET_DWOLLA_FUNDING_SOURCES,
      variables: {
        customerID: MOCK_DWOLLA_CUSTOMER_ID,
      },
    },
    result: {
      data: {
        dwollaFundingSources: [
          {
            ID: MOCK_DWOLLA_FUNDING_SOURCE_ID,
            id: MOCK_DWOLLA_FUNDING_SOURCE_ID,
            status: "verified",
            type: "bank",
            bankName: "SANDBOX TEST BANK",
            bankAccountType: "checking",
            name: "My Checking Account",
            removed: false,
            _links: {
              initiateMicroDeposits: null,
              verifyMicroDeposits: null,
              microDeposits: null,
              failedVerificationMicroDeposits: null,
              __typename: "DwollaFundingSourceLinks",
            },
            __typename: "DwollaFundingSource",
          },
        ],
      },
    },
  },
];

export const withUnverifiedFundingSourceMock = [
  {
    request: {
      query: GET_DWOLLA_FUNDING_SOURCES,
      variables: {
        customerID: MOCK_DWOLLA_CUSTOMER_ID,
      },
    },
    result: {
      data: {
        dwollaFundingSources: [
          {
            ID: "57424f78-4478-4aba-8155-a8fc60a3265c",
            id: "57424f78-4478-4aba-8155-a8fc60a3265c",
            status: "unverified",
            type: "bank",
            bankName: "SANDBOX TEST BANK",
            bankAccountType: "checking",
            name: "My Account",
            removed: false,
            _links: {
              initiateMicroDeposits: null,
              verifyMicroDeposits: null,
              microDeposits: null,
              failedVerificationMicroDeposits: null,
              __typename: "DwollaFundingSourceLinks",
            },
            __typename: "DwollaFundingSource",
          },
        ],
      },
    },
  },
];

export const withIncompleteFundingSourceMock = [
  {
    request: {
      query: GET_DWOLLA_FUNDING_SOURCES,
      variables: {
        customerID: MOCK_DWOLLA_CUSTOMER_ID,
      },
    },
    result: {
      data: {
        dwollaFundingSources: [
          {
            ID: "57424f78-4478-4aba-8155-a8fc60a3265c",
            id: "57424f78-4478-4aba-8155-a8fc60a3265c",
            status: "unverified",
            type: "bank",
            bankName: "SANDBOX TEST BANK",
            bankAccountType: "checking",
            name: "Micro-deposits",
            removed: false,
            _links: {
              initiateMicroDeposits: {
                href: "https://api-sandbox.dwolla.com/funding-sources/57424f78-4478-4aba-8155-a8fc60a3265c/micro-deposits",
                type: "application/vnd.dwolla.v1.hal+json",
                resourceType: "micro-deposits",
                __typename: "DwollaLink",
              },
              verifyMicroDeposits: null,
              microDeposits: null,
              failedVerificationMicroDeposits: null,
              __typename: "DwollaFundingSourceLinks",
            },
            __typename: "DwollaFundingSource",
          },
          {
            ID: "9848cdbd-104e-4e89-a2d7-1703d7daf705",
            id: "9848cdbd-104e-4e89-a2d7-1703d7daf705",
            status: "verified",
            type: "balance",
            bankName: null,
            bankAccountType: null,
            name: "Balance",
            removed: false,
            _links: {
              initiateMicroDeposits: null,
              verifyMicroDeposits: null,
              microDeposits: null,
              failedVerificationMicroDeposits: null,
              __typename: "DwollaFundingSourceLinks",
            },
            __typename: "DwollaFundingSource",
          },
        ],
      },
    },
  },
];

export const withInFlightFundingSourceMock = [
  {
    request: {
      query: GET_DWOLLA_FUNDING_SOURCES,
      variables: {
        customerID: MOCK_DWOLLA_CUSTOMER_ID,
      },
    },
    result: {
      data: {
        dwollaFundingSources: [
          {
            ID: "2eb9d9bc-d118-47fc-94fd-2a1cd11576d2",
            id: "2eb9d9bc-d118-47fc-94fd-2a1cd11576d2",
            status: "unverified",
            type: "bank",
            bankName: "SANDBOX TEST BANK",
            bankAccountType: "checking",
            name: "Micro-deposits",
            removed: false,
            _links: {
              initiateMicroDeposits: null,
              microDeposits: {
                href: "https://api-sandbox.dwolla.com/funding-sources/2eb9d9bc-d118-47fc-94fd-2a1cd11576d2/micro-deposits",
                type: "application/vnd.dwolla.v1.hal+json",
                resourceType: "micro-deposits",
                __typename: "DwollaLink",
              },
              verifyMicroDeposits: null,
              failedVerificationMicroDeposits: null,
              __typename: "DwollaFundingSourceLinks",
            },
            __typename: "DwollaFundingSource",
          },
        ],
      },
    },
  },
];

export const withPendingFundingSourceMock = [
  {
    request: {
      query: GET_DWOLLA_FUNDING_SOURCES,
      variables: {
        customerID: MOCK_DWOLLA_CUSTOMER_ID,
      },
    },
    result: {
      data: {
        dwollaFundingSources: [
          {
            ID: "2eb9d9bc-d118-47fc-94fd-2a1cd11576d2",
            id: "2eb9d9bc-d118-47fc-94fd-2a1cd11576d2",
            status: "unverified",
            type: "bank",
            bankName: "SANDBOX TEST BANK",
            bankAccountType: "checking",
            name: "Micro-deposits",
            removed: false,
            _links: {
              initiateMicroDeposits: null,
              microDeposits: {
                href: "https://api-sandbox.dwolla.com/funding-sources/2eb9d9bc-d118-47fc-94fd-2a1cd11576d2/micro-deposits",
                type: "application/vnd.dwolla.v1.hal+json",
                resourceType: "micro-deposits",
                __typename: "DwollaLink",
              },
              verifyMicroDeposits: {
                href: "https://api-sandbox.dwolla.com/funding-sources/2eb9d9bc-d118-47fc-94fd-2a1cd11576d2/micro-deposits",
                type: "application/vnd.dwolla.v1.hal+json",
                resourceType: "micro-deposits",
                __typename: "DwollaLink",
              },
              failedVerificationMicroDeposits: null,
              __typename: "DwollaFundingSourceLinks",
            },
            __typename: "DwollaFundingSource",
          },
        ],
      },
    },
  },
];

export const withBlockedFundingSourceMock = [
  {
    request: {
      query: GET_DWOLLA_FUNDING_SOURCES,
      variables: {
        customerID: MOCK_DWOLLA_CUSTOMER_ID,
      },
    },
    result: {
      data: {
        dwollaFundingSources: [
          {
            ID: "2eb9d9bc-d118-47fc-94fd-2a1cd11576d2",
            id: "2eb9d9bc-d118-47fc-94fd-2a1cd11576d2",
            status: "unverified",
            type: "bank",
            bankName: "SANDBOX TEST BANK",
            bankAccountType: "checking",
            name: "Micro-deposits",
            removed: false,
            _links: {
              initiateMicroDeposits: null,
              verifyMicroDeposits: null,
              microDeposits: null,
              failedVerificationMicroDeposits: {
                href: "https://api-sandbox.dwolla.com/funding-sources/2eb9d9bc-d118-47fc-94fd-2a1cd11576d2/micro-deposits",
                type: "application/vnd.dwolla.v1.hal+json",
                resourceType: "micro-deposits",
                __typename: "DwollaLink",
              },
              __typename: "DwollaFundingSourceLinks",
            },
            __typename: "DwollaFundingSource",
          },
        ],
      },
    },
  },
];

export const withoutFundingSourcesMock = [
  {
    request: {
      query: GET_DWOLLA_FUNDING_SOURCES,
      variables: {
        customerID: MOCK_DWOLLA_CUSTOMER_ID,
      },
    },
    result: {
      data: {
        dwollaFundingSources: [],
      },
    },
  },
];

// DELETE_DWOLLA_FUNDING_SOURCE
export const deleteFundingSourceMock = [
  {
    request: {
      query: DELETE_DWOLLA_FUNDING_SOURCE,
      variables: {
        fundingSourceID: MOCK_DWOLLA_FUNDING_SOURCE_ID,
      },
    },
    result: {
      data: {
        deleteDwollaFundingSource: {
          response: "200",
          __typename: "SuccessResponse",
        },
      },
    },
  },
];

// GET_USER_DWOLLA_CUSTOMER_INFO
export const withoutUserDwollaCustomerMock = [
  {
    request: {
      query: GET_USER_DWOLLA_CUSTOMER_INFO,
      variables: {
        userID: "5ce46eed6b24680e065a0be2",
      },
    },
    result: {
      data: {
        userDwollaCustomerInfo: {
          customerID: null,
          fundingSources: [],
          __typename: "DwollaCustomerUserInfo",
        },
      },
    },
  },
];

export const withUserDwollaCustomerMock = [
  {
    request: {
      query: GET_USER_DWOLLA_CUSTOMER_INFO,
      variables: {
        userID: "5ce46eed6b24680e065a0be2",
      },
    },
    result: {
      data: {
        userDwollaCustomerInfo: {
          customerID: MOCK_DWOLLA_CUSTOMER_ID,
          fundingSources: [],
          __typename: "DwollaCustomerUserInfo",
        },
      },
    },
  },
];

// GET_DWOLLA_CUSTOMER
export const withVerifiedBusinessDwollaCustomerMock = [
  {
    request: {
      query: GET_DWOLLA_CUSTOMER,
      variables: {
        customerID: MOCK_DWOLLA_CUSTOMER_ID,
      },
    },
    result: {
      data: {
        dwollaCustomer: {
          firstName: "Admin",
          lastName: "User",
          email: "admin103abc.business@example",
          type: "business",
          status: "verified",
          businessType: "soleProprietorship",
          _links: {
            __typename: "DwollaCustomerLinks",
            beneficialOwners: {
              href: "href",
              type: "type",
              resourceType: "resourceType",
              __typename: "DwollaLink",
            },
            certifyBeneficialOwnership: {
              href: "href",
              type: "type",
              resourceType: "resourceType",
              __typename: "DwollaLink",
            },
          },
          __typename: "DwollaCustomer",
        },
      },
    },
  },
];

export const withVerifiedBusinessWithBeneficialOwnersDwollaCustomerMock = [
  {
    request: {
      query: GET_DWOLLA_CUSTOMER,
      variables: {
        customerID: MOCK_DWOLLA_CUSTOMER_ID,
      },
    },
    result: {
      data: {
        dwollaCustomer: {
          firstName: "Admin",
          lastName: "User",
          email: "admin103abc.business@example",
          type: "business",
          status: "verified",
          businessType: "corporation",
          __typename: "DwollaCustomer",
          _links: {
            __typename: "DwollaCustomerLinks",
            beneficialOwners: {
              href: "href",
              type: "type",
              resourceType: "resourceType",
              __typename: "DwollaLink",
            },
            certifyBeneficialOwnership: {
              href: "href",
              type: "type",
              resourceType: "resourceType",
              __typename: "DwollaLink",
            },
          },
        },
      },
    },
  },
];

export const withUnverifiedBusinessDwollaCustomerMock = [
  {
    request: {
      query: GET_DWOLLA_CUSTOMER,
      variables: {
        customerID: MOCK_DWOLLA_CUSTOMER_ID,
      },
    },
    result: {
      data: {
        dwollaCustomer: {
          firstName: "Admin",
          lastName: "User",
          email: "admin103abc.business@example",
          type: "business",
          status: "unverified",
          businessType: "soleProprietorship",
          __typename: "DwollaCustomer",
          _links: {
            __typename: "DwollaCustomerLinks",
            beneficialOwners: {
              href: "href",
              type: "type",
              resourceType: "resourceType",
              __typename: "DwollaLink",
            },
            certifyBeneficialOwnership: {
              href: "href",
              type: "type",
              resourceType: "resourceType",
              __typename: "DwollaLink",
            },
          },
        },
      },
    },
  },
];

export const withSuspendedStatusCustomerMock = [
  {
    request: {
      query: GET_DWOLLA_CUSTOMER,
      variables: {
        customerID: MOCK_DWOLLA_CUSTOMER_ID,
      },
    },
    result: {
      data: {
        dwollaCustomer: {
          firstName: "Test",
          lastName: "One",
          email: "adfasf@alshkdfasf.com",
          type: "business",
          status: "suspended",
          __typename: "DwollaCustomer",
        },
      },
    },
  },
];

export const withDocumentStatusCustomerMock = [
  {
    request: {
      query: GET_DWOLLA_CUSTOMER,
      variables: {
        customerID: MOCK_DWOLLA_CUSTOMER_ID,
      },
    },
    result: {
      data: {
        dwollaCustomer: {
          firstName: "Test",
          lastName: "Two",
          email: "adfasf@alshkdfasf.com",
          type: "business",
          status: "document",
          __typename: "DwollaCustomer",
          _links: {
            __typename: "DwollaCustomerLinks",
            verifyWithDocument: null,
            verifyBusinessWithDocument: null,
            uploadDbaDocument: null,
            verifyControllerAndBusinessWithDocument: null,
          },
        },
      },
    },
  },
];

// GET_USERS
export const withGetUsersMock = [
  {
    request: {
      query: GET_USERS,
      variables: {
        limit: -1,
        archived: false,
      },
      fetchPolicy: "no-cache",
      notifyOnNetworkStatusChange: true,
    },
    result: {
      data: {
        users: {
          items: [
            { ID: "mockFirst", fullName: "Jerry Maguire" },
            { ID: "mockSecond", fullName: "Rod Tidwell" },
            { ID: "mockThird", fullName: "Dorothy Boyd" },
          ],
          pagination: {
            totalItems: 3,
            __typename: "Pagination",
          },
          __typename: "Users",
        },
      },
    },
  },
];

export const withGetUsersForDropdownMock = [
  {
    request: {
      query: GET_USERS_FOR_DROPDOWN,
      variables: {
        limit: -1,
        archived: false,
      },
      fetchPolicy: "no-cache",
      notifyOnNetworkStatusChange: true,
    },
    result: {
      data: {
        simpleUsers: {
          items: [
            {
              ID: "mockFirst",
              fullName: "Jerry Maguire",
              emailAddress: "Jerry@example.com",
              __typename: "SimpleUser",
            },
            {
              ID: "mockSecond",
              fullName: "Rod Tidwell",
              emailAddress: "Rod@example.com",
              __typename: "SimpleUser",
            },
            {
              ID: "mockThird",
              fullName: "Dorothy Boyd",
              emailAddress: "Dorothy@example.com",
              __typename: "SimpleUser",
            },
          ],
          pagination: {
            totalItems: 3,
            __typename: "Pagination",
          },
          __typename: "SimpleUsers",
        },
      },
    },
  },
];

// GET_NOTIFICATIONS_EMAILS
export const withGetNotificationsEmails = [
  {
    request: {
      query: GET_NOTIFICATIONS_EMAILS,
    },
    result: {
      data: {
        notificationsEmails: [
          {
            type: "LOW_CARD_BALANCE",
            recipients: [],
            recipientsWithFullName: null,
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
            type: "LOW_PROGRAM_FUNDS",
            recipients: [],
            recipientsWithFullName: null,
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
            type: "CARD_DECLINES",
            recipients: [],
            recipientsWithFullName: null,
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
            type: "SUBMITTAL_REMINDERS",
            recipients: [],
            recipientsWithFullName: null,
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
            type: "APPROVAL_REMINDERS",
            recipients: [],
            recipientsWithFullName: null,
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

export const updateDirectReimbursementOrgPolicyMock = [
  {
    request: {
      query: UPDATE_DIRECT_REIMBURSEMENT_ORG_POLICY,
      variables: {
        orgID: MOCK_ORG_ID,
        isDirectReimbursable: true,
      },
    },
    result: {
      data: {
        updateDirectReimbursementOrgPolicy: {
          response: "200",
          __typename: "SuccessResponse",
        },
      },
    },
  },
  {
    request: {
      query: UPDATE_DIRECT_REIMBURSEMENT_ORG_POLICY,
      variables: {
        orgID: MOCK_ORG_ID,
        isDirectReimbursable: false,
      },
    },
    result: {
      data: {
        updateDirectReimbursementOrgPolicy: {
          response: "200",
          __typename: "SuccessResponse",
        },
      },
    },
  },
];

export const removeDwollaFundingSourceFromOrgMock = [
  {
    request: {
      query: REMOVE_DWOLLA_FUNDING_SOURCE_FROM_ORG,
      variables: {
        orgID: MOCK_ORG_ID,
        fundingSourceID: MOCK_DWOLLA_FUNDING_SOURCE_ID,
      },
    },
    result: {
      data: {
        removeDwollaFundingSourceFromOrg: {
          response: "200",
          __typename: "SuccessResponse",
        },
      },
    },
  },
];

// UPDATE_NOTIFICATIONS_EMAILS
export const updateNotificationsEmailsMock = [
  {
    request: {
      query: UPDATE_NOTIFICATIONS_EMAILS,
      variables: {
        notificationsEmails: [
          {
            type: "LOW_CARD_BALANCE",
            recipients: [],
            recipientsWithFullName: null,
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
            type: "LOW_PROGRAM_FUNDS",
            recipients: [],
            recipientsWithFullName: null,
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
            type: "CARD_DECLINES",
            recipients: [],
            recipientsWithFullName: null,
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
            type: "SUBMITTAL_REMINDERS",
            recipients: [],
            recipientsWithFullName: null,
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
            type: "APPROVAL_REMINDERS",
            recipients: [],
            recipientsWithFullName: null,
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
            type: "REIMBURSEMENTS",
            recipients: ["mockFirst"],
            isEnabled: true,
            __typename: "NotificationsEmail",
          },
        ],
      },
    },
    result: {
      data: {
        updateNotificationsEmails: [
          {
            type: "LOW_CARD_BALANCE",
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
            type: "LOW_PROGRAM_FUNDS",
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
            type: "CARD_DECLINES",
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
            type: "SUBMITTAL_REMINDERS",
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
            type: "APPROVAL_REMINDERS",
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
            type: "REIMBURSEMENTS",
            recipients: ["mockFirst"],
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
