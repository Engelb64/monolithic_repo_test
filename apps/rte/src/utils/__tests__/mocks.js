import { RoleCode } from "@core/access-checker";

import featureFlags from "../featureFlags";

export const fakeUser = {
  roles: [RoleCode.FM],
  organization: {
    travelPartners: [
      {
        ssoLink: "inPark",
        name: "Namio",
        partner: "spotnana",
        icon: "spotnana",
        urlPolicyiFrame: "http://sandbox",
      },
    ],
    partnerFields: {
      spotnana: {
        legalEntityID: "abc",
        orgID: "dbe",
        name: "spotnana",
        label: "The Legend of Thelma",
        ssoLink: "http://0.0.0.0",
        icon: "spotnana",
        urlPolicyiFrame: "http://sandbox",
      },
    },
  },
  toggles: [],
};

export const fakeUser2 = {
  roles: [RoleCode.FM],
  toggles: [featureFlags.TRAVELER],
};

export const fakeUserWithTravelMenuToggle = {
  roles: [RoleCode.FM, RoleCode.TM],
  toggles: [featureFlags.TRAVELER],
  organization: {
    partnerFields: {
      spotnana: {
        legalEntityID: "abc",
        orgID: "dbe",
        name: "spotnana",
        label: "The Legend of Thelma",
        ssoLink: "http://0.0.0.0",
        icon: "spotnana",
        urlPolicyiFrame: "http://sandbox",
      },
    },
  },
};

export const fakeTravelerUserWithTravelMenuToggle = {
  roles: [RoleCode.traveler],
  toggles: [featureFlags.TRAVELER],
  organization: {
    partnerFields: {
      spotnana: {
        legalEntityID: "abc",
        orgID: "dbe",
        name: "spotnana",
        label: "The Legend of Thelma",
        ssoLink: "http://0.0.0.0",
        icon: "spotnana",
        urlPolicyiFrame: "http://sandbox",
      },
    },
  },
};

export const fakeUserWithoutSpotnana = {
  roles: [RoleCode.FM],
  toggles: [featureFlags.TRAVELER],
  organization: {
    partnerFields: {},
  },
};

export const fakeEventsApproved = [
  {
    timeStamp: "2021-02-09T04:08:52.718Z",
    type: "create",
    values:
      '{"merchant":{"name":"IN CH","categoryCode":"123","ID":"4087e7e7","rawName":"IN *ASP OF CHARLOTTE   CHARLOTTE     NC"},"amount":16838,"expenseTypeID":"0e8f2e74","costCenterID":"dcee76e2","user":{"fullName":"Accounts Payable","ID":"1234"},"transactionID":"04C87KFCCG"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-09T16:50:37.677Z",
    type: "submit",
    values: '{"user":{"fullName":"Accounts Payable","ID":"1234"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-09T16:50:38.389Z",
    type: "update",
    values:
      '{"currentApprover":{"user":{"name":"Approver Name","ID":"approverId123"}},"approvers":[{"userFullName":"Approver Name","dateTime":"2021-02-09T04:08:54.393Z","userID":"approverId123","status":"pending"}],"user":{"fullName":"Expenses Service","ID":"expenses-service"},"customFields":{"floresAssociatesGL":"56825 - Repairs and Maintenance"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-10T22:04:04.352Z",
    type: "update",
    values:
      '{"approvers":[{"userFullName":"Approver Name","dateTime":"2021-02-10T22:04:04.352Z","userID":"approverId123","status":"approved"}],"user":{},"status":"approved"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-12T14:07:06.622Z",
    type: "lock",
    values: '{"user":{"fullName":"Caley DeSaussure","ID":"5f343ff803ef0a0037349de9"}}',
    __typename: "ExpenseEvent",
  },
];

export const fakeEventsApprovedMultiple = [
  {
    timeStamp: "2021-02-19T21:44:43.438Z",
    type: "create",
    values:
      '{"merchant":{},"amount":0,"expenseTypeID":null,"costCenterID":"82a76fc4-eeea-4afb-a28c-beb0ad0ab29c","user":{"fullName":"Spender Three Nevarro","ID":"userID1234"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:44:50.441Z",
    type: "update",
    values:
      '{"amount":4242,"requiresAttention":true,"user":{"fullName":"Spender Three Nevarro","ID":"userID1234"},"status":"unsubmitted"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:44:51.357Z",
    type: "update",
    values:
      '{"merchant":{"name":"\\"Apple Store\\"","ID":"02c12272-ad8c-41b6-8d21-d15e23c05869","logoUri":null,"rawName":"\\"Apple Store\\""},"requiresAttention":true,"user":{"fullName":"Spender Three Nevarro","ID":"userID1234"},"status":"unsubmitted"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:44:54.343Z",
    type: "update",
    values:
      '{"requiresAttention":true,"purpose":"a","user":{"fullName":"Spender Three Nevarro","ID":"userID1234"},"status":"unsubmitted"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:44:55.904Z",
    type: "update",
    values:
      '{"expenseTypeID":"expenseTypeID1234","requiresAttention":true,"policyID":"policyID1234","user":{"fullName":"Spender Three Nevarro","ID":"userID1234"},"status":"unsubmitted"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:44:59.846Z",
    type: "update",
    values:
      '{"requiresAttention":true,"user":{"fullName":"Spender Three Nevarro","ID":"userID1234"},"customFields":{"NevarroProject":"DARLING INGREDIENTS INC"},"status":"unsubmitted"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:45:07.583Z",
    type: "update",
    values:
      '{"receiptAffidavit":{"receiptAffidavitAvailable":true},"requiresAttention":false,"user":{"fullName":"Spender Three Nevarro","ID":"userID1234"},"status":"readyToSubmit"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:45:09.723Z",
    type: "submit",
    values: '{"user":{"fullName":"Spender Three Nevarro","ID":"userID1234"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:46:16.426Z",
    type: "addComment",
    values: '{"user":{"fullName":"Finance Manager","ID":"userID423"},"comment":"Test"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:46:16.426Z",
    type: "sendBack",
    values:
      '{"message":"Test","type":"manager","user":{"fullName":"Finance Manager","ID":"userID423"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:46:50.123Z",
    type: "update",
    values:
      '{"expenseTypeID":"77384a49-396f-4b71-8822-abb493add5ad","requiresAttention":false,"policyID":"policyID1234","user":{"fullName":"Spender Three Nevarro","ID":"userID1234"},"status":"readyToSubmit"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:46:50.733Z",
    type: "update",
    values:
      '{"currentApprover":null,"approvers":[{"userFullName":"Finance Manager","dateTime":"2021-02-19T21:46:50.726Z","userID":"userID423","status":"conditional"},{"userFullName":"Approver One Nevarro","dateTime":"2021-02-19T21:46:50.726Z","userID":"userID543","status":"conditional"},{"userFullName":"Approver Two Nevarro","dateTime":"2021-02-19T21:46:50.726Z","userID":"userID987","status":"conditional"}],"user":{"fullName":"Expenses Service","ID":"expenses-service"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:46:52.369Z",
    type: "submit",
    values: '{"user":{"fullName":"Spender Three Nevarro","ID":"userID1234"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:46:53.107Z",
    type: "update",
    values:
      '{"currentApprover":{"user":{"name":"Finance Manager","ID":"userID423"}},"approvers":[{"userFullName":"Finance Manager","dateTime":"2021-02-19T21:46:50.726Z","userID":"userID423","status":"pending"},{"userFullName":"Approver One Nevarro","dateTime":"2021-02-19T21:46:50.726Z","userID":"userID543","status":"conditional"},{"userFullName":"Approver Two Nevarro","dateTime":"2021-02-19T21:46:50.726Z","userID":"userID987","status":"conditional"}],"user":{"fullName":"Expenses Service","ID":"expenses-service"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:48:27.063Z",
    type: "update",
    values:
      '{"approvers":[{"userFullName":"Finance Manager","dateTime":"2021-02-19T21:48:27.063Z","userID":"userID423","status":"approved"},{"userFullName":"Approver One Nevarro","dateTime":"2021-02-19T21:46:50.726Z","userID":"userID543","status":"conditional"},{"userFullName":"Approver Two Nevarro","dateTime":"2021-02-19T21:46:50.726Z","userID":"userID987","status":"conditional"}],"user":{}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:48:27.550Z",
    type: "update",
    values:
      '{"currentApprover":{"user":{"name":"Approver One Nevarro","ID":"userID543"}},"approvers":[{"userFullName":"Finance Manager","dateTime":"2021-02-19T21:48:27.063Z","userID":"userID423","status":"approved"},{"userFullName":"Approver One Nevarro","dateTime":"2021-02-19T21:46:50.726Z","userID":"userID543","status":"pending"},{"userFullName":"Approver Two Nevarro","dateTime":"2021-02-19T21:46:50.726Z","userID":"userID987","status":"conditional"}],"user":{"fullName":"Expenses Service","ID":"expenses-service"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:50:47.291Z",
    type: "update",
    values:
      '{"approvers":[{"userFullName":"Finance Manager","dateTime":"2021-02-19T21:48:27.063Z","userID":"userID423","status":"approved"},{"userFullName":"Approver One Nevarro","dateTime":"2021-02-19T21:50:47.291Z","userID":"userID543","status":"approved"},{"userFullName":"Approver Two Nevarro","dateTime":"2021-02-19T21:46:50.726Z","userID":"userID987","status":"conditional"}],"user":{}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:50:47.990Z",
    type: "update",
    values:
      '{"currentApprover":{"user":{"name":"Approver Two Nevarro","ID":"userID987"}},"approvers":[{"userFullName":"Finance Manager","dateTime":"2021-02-19T21:48:27.063Z","userID":"userID423","status":"approved"},{"userFullName":"Approver One Nevarro","dateTime":"2021-02-19T21:50:47.291Z","userID":"userID543","status":"approved"},{"userFullName":"Approver Two Nevarro","dateTime":"2021-02-19T21:46:50.726Z","userID":"userID987","status":"pending"}],"user":{"fullName":"Expenses Service","ID":"expenses-service"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:51:15.256Z",
    type: "update",
    values:
      '{"approvers":[{"userFullName":"Finance Manager","dateTime":"2021-02-19T21:48:27.063Z","userID":"userID423","status":"approved"},{"userFullName":"Approver One Nevarro","dateTime":"2021-02-19T21:50:47.291Z","userID":"userID543","status":"approved"},{"userFullName":"Approver Two Nevarro","dateTime":"2021-02-19T21:51:15.256Z","userID":"userID987","status":"approved"}],"user":{},"status":"approved"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:51:15.952Z",
    type: "update",
    values:
      '{"currentApprover":null,"user":{"fullName":"Expenses Service","ID":"expenses-service"}}',
    __typename: "ExpenseEvent",
  },
];

export const fakeEventsApprovedThenDenied = [
  {
    timeStamp: "2021-02-19T21:44:43.438Z",
    type: "create",
    values:
      '{"merchant":{},"amount":0,"expenseTypeID":null,"costCenterID":"82a76fc4-eeea-4afb-a28c-beb0ad0ab29c","user":{"fullName":"Spender Three Nevarro","ID":"userID1234"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:45:09.723Z",
    type: "submit",
    values: '{"user":{"fullName":"Spender Three Nevarro","ID":"userID1234"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:46:16.426Z",
    type: "addComment",
    values: '{"user":{"fullName":"Finance Manager","ID":"userID423"},"comment":"Test"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:46:16.426Z",
    type: "sendBack",
    values:
      '{"message":"Test","type":"manager","user":{"fullName":"Finance Manager","ID":"userID423"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-19T21:46:52.369Z",
    type: "submit",
    values: '{"user":{"fullName":"Spender Three Nevarro","ID":"userID1234"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:06:50.427Z",
    type: "addComment",
    values: '{"user":{"fullName":"Finance Manager","ID":"userID423"},"comment":"test"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:06:50.427Z",
    type: "sendBack",
    values:
      '{"message":"test","type":"manager","user":{"fullName":"Finance Manager","ID":"userID423"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:07:05.356Z",
    type: "submit",
    values: '{"user":{"fullName":"Spender Three Nevarro","ID":"userID1234"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:07:25.860Z",
    type: "reject",
    values: '{"user":{"fullName":"Finance Manager","ID":"userID423"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:07:26.819Z",
    type: "addComment",
    values: '{"user":{"fullName":"Finance Manager","ID":"userID423"},"comment":"Sorry"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:09:33.843Z",
    type: "approve",
    values: '{"user":{"fullName":"Finance Manager","ID":"userID423"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:10:24.016Z",
    type: "addComment",
    values: '{"user":{"fullName":"Finance Manager","ID":"userID423"},"comment":"sorry not sorry"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:10:24.016Z",
    type: "sendBack",
    values:
      '{"message":"sorry not sorry","type":"manager","user":{"fullName":"Finance Manager","ID":"userID423"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:10:33.835Z",
    type: "submit",
    values: '{"user":{"fullName":"Spender Three Nevarro","ID":"userID1234"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:16:35.065Z",
    type: "approve",
    values: '{"user":{"fullName":"Finance Manager","ID":"userID423"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:16:36.007Z",
    type: "update",
    values:
      '{"currentApprover":null,"user":{"fullName":"Expenses Service","ID":"expenses-service"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:19:55.757Z",
    type: "addComment",
    values: '{"user":{"fullName":"Finance Manager","ID":"userID423"},"comment":"Sorry again"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:19:55.757Z",
    type: "sendBack",
    values:
      '{"message":"Sorry again","type":"manager","user":{"fullName":"Finance Manager","ID":"userID423"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:19:56.224Z",
    type: "update",
    values:
      '{"approvers":[{"userFullName":"Finance Manager","dateTime":"2021-02-22T18:19:56.218Z","userID":"userID423","status":"conditional"},{"userFullName":"Approver One Nevarro","dateTime":"2021-02-22T18:19:56.218Z","userID":"userID543","status":"conditional"},{"userFullName":"Approver Two Nevarro","dateTime":"2021-02-22T18:19:56.218Z","userID":"userID987","status":"conditional"}],"user":{"fullName":"Expenses Service","ID":"expenses-service"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:20:06.626Z",
    type: "submit",
    values: '{"user":{"fullName":"Spender Three Nevarro","ID":"userID1234"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:20:07.278Z",
    type: "update",
    values:
      '{"currentApprover":{"user":{"name":"Finance Manager","ID":"userID423"}},"approvers":[{"userFullName":"Finance Manager","dateTime":"2021-02-22T18:19:56.218Z","userID":"userID423","status":"pending"},{"userFullName":"Approver One Nevarro","dateTime":"2021-02-22T18:19:56.218Z","userID":"userID543","status":"conditional"},{"userFullName":"Approver Two Nevarro","dateTime":"2021-02-22T18:19:56.218Z","userID":"userID987","status":"conditional"}],"user":{"fullName":"Expenses Service","ID":"expenses-service"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:20:17.763Z",
    type: "update",
    values:
      '{"approvers":[{"userFullName":"Finance Manager","dateTime":"2021-02-22T18:20:17.763Z","userID":"userID423","status":"approved"},{"userFullName":"Approver One Nevarro","dateTime":"2021-02-22T18:19:56.218Z","userID":"userID543","status":"conditional"},{"userFullName":"Approver Two Nevarro","dateTime":"2021-02-22T18:19:56.218Z","userID":"userID987","status":"conditional"}],"user":{}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:20:18.317Z",
    type: "update",
    values:
      '{"currentApprover":{"user":{"name":"Approver One Nevarro","ID":"userID543"}},"approvers":[{"userFullName":"Finance Manager","dateTime":"2021-02-22T18:20:17.763Z","userID":"userID423","status":"approved"},{"userFullName":"Approver One Nevarro","dateTime":"2021-02-22T18:19:56.218Z","userID":"userID543","status":"pending"},{"userFullName":"Approver Two Nevarro","dateTime":"2021-02-22T18:19:56.218Z","userID":"userID987","status":"conditional"}],"user":{"fullName":"Expenses Service","ID":"expenses-service"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:21:04.884Z",
    type: "reject",
    values: '{"user":{"fullName":"Approver One Nevarro","ID":"userID543"}}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:21:05.707Z",
    type: "addComment",
    values:
      '{"user":{"fullName":"Approver One Nevarro","ID":"userID543"},"comment":"Just because"}',
    __typename: "ExpenseEvent",
  },
  {
    timeStamp: "2021-02-22T18:21:06.483Z",
    type: "update",
    values:
      '{"currentApprover":null,"user":{"fullName":"Expenses Service","ID":"expenses-service"}}',
    __typename: "ExpenseEvent",
  },
];

export const mockedCurrencyField = {
  fields: {
    forex: {
      originatingCurrency: {
        name: "CAD",
        amountRaw: 32320,
      },
    },
  },
};

export const mockCardsScene1 = [
  {
    ID: "82034cf888b5",
    displayLabel: "Credit (…6686)",
    limit: 800,
    last4: "6686",
    cardProgramInstanceID: "X-888|IIIII",
    reissued: null,
    statusCode: "Closed",
    statusLabel: "Closed",
    typeLabel: "Credit",
    cardInfo: {
      ID: "82034cf888b5",
      activeState: false,
      isLocked: false,
      isClosed: true,
      isRequested: false,
      canUnlock: true,
      __typename: "CardInfo",
    },
    __typename: "Card",
  },
  {
    ID: "bf8f08222027",
    displayLabel: "Credit (…6521)",
    limit: 2300,
    last4: "6521",
    cardProgramInstanceID: "X-888|IIIII",
    reissued: null,
    statusCode: "Lost",
    statusLabel: "Lost",
    typeLabel: "Credit",
    cardInfo: {
      ID: "f8f08222027",
      activeState: false,
      isLocked: true,
      isClosed: false,
      isRequested: false,
      canUnlock: false,
      __typename: "CardInfo",
    },
    __typename: "Card",
  },
  {
    ID: "23431cd54503",
    displayLabel: "Credit (…6148)",
    limit: 100,
    last4: "6148",
    cardProgramInstanceID: "X-888|IIIII",
    reissued: {
      reasonCode: "lost",
      __typename: "Reissued",
    },
    statusCode: "Stolen",
    statusLabel: "Stolen",
    typeLabel: "Credit",
    cardInfo: {
      ID: "23431cd54503",
      activeState: false,
      isLocked: true,
      isClosed: false,
      isRequested: false,
      canUnlock: false,
      __typename: "CardInfo",
    },
    __typename: "Card",
  },
  // primary card
  {
    ID: "d586a25a885b",
    displayLabel: "Credit (…1354)",
    limit: 100,
    last4: "1354",
    cardProgramInstanceID: "X-888|IIIII",
    reissued: null,
    statusCode: "IssuedInactive",
    statusLabel: "Awaiting activation",
    typeLabel: "Credit",
    cardInfo: {
      ID: "d586a25a885b",
      activeState: true,
      isLocked: false,
      isClosed: false,
      isRequested: true,
      canUnlock: true,
      __typename: "CardInfo",
    },
    __typename: "Card",
  },
];

export const mockCardsScene2 = [
  {
    ID: "f65642fb-f691-49c6-b018-ff0e79817bc9",
    displayLabel: "Credit (…4908)",
    limit: 500,
    last4: "4908",
    cardProgramInstanceID: "T-978|CLRNM",
    reissued: null,
    statusCode: "Closed",
    statusLabel: "Closed",
    typeLabel: "Credit",
    cardInfo: {
      ID: "f65642fb-f691-49c6-b018-ff0e79817bc9",
      activeState: false,
      isLocked: false,
      isClosed: true,
      isRequested: false,
      canUnlock: true,
      __typename: "CardInfo",
      hasReissued: false,
      reissuedReason: null,
    },
    __typename: "Card",
  },
  {
    ID: "b2a379c234be",
    displayLabel: "Credit (…1417)",
    limit: 1000,
    last4: "1417",
    cardProgramInstanceID: "X-888|IIIII",
    reissued: {
      // before TRAV-412, `lost` did not disqualify a card
      reasonCode: "lost",
      __typename: "Reissued",
    },
    statusCode: "IssuedInactive",
    statusLabel: "Awaiting activation",
    typeLabel: "Credit",
    cardInfo: {
      ID: "b2a379c234be",
      activeState: true,
      isLocked: false,
      isClosed: false,
      isRequested: true,
      canUnlock: true,
      __typename: "CardInfo",
    },
    __typename: "Card",
  },
  // should be the primary card
  {
    ID: "b1878588e61d",
    displayLabel: "Credit (…3951)",
    limit: 1000,
    last4: "3951",
    cardProgramInstanceID: "X-888|IIIII",
    reissued: null,
    statusCode: "IssuedInactive",
    statusLabel: "Awaiting activation",
    typeLabel: "Credit",
    cardInfo: {
      ID: "b1878588e61d",
      activeState: true,
      isLocked: false,
      isClosed: false,
      isRequested: true,
      canUnlock: true,
      __typename: "CardInfo",
    },
    __typename: "Card",
  },
];

export const mockCardsScene3 = [
  {
    ID: "b2a379c234be",
    displayLabel: "Credit (…9752)",
    limit: 1000,
    last4: "9752",
    cardProgramInstanceID: "X-888|IIIII",
    reissued: {
      // before TRAV-412, `lost` did not disqualify a card
      reasonCode: "lost",
      __typename: "Reissued",
    },
    statusCode: "Inactive",
    statusLabel: "Locked",
    typeLabel: "Credit",
    cardInfo: {
      ID: "b2a379c234be",
      activeState: true,
      isLocked: true,
      isClosed: false,
      isRequested: false,
      canUnlock: true,
      __typename: "CardInfo",
    },
    __typename: "Card",
  },
  // should be the primary card
  {
    ID: "b1878588e61d",
    displayLabel: "Credit (…3951)",
    limit: 1000,
    last4: "3951",
    cardProgramInstanceID: "X-888|IIIII",
    reissued: null,
    statusCode: "IssuedInactive",
    statusLabel: "Awaiting activation",
    typeLabel: "Credit",
    cardInfo: {
      ID: "b1878588e61d",
      activeState: true,
      isLocked: false,
      isClosed: false,
      isRequested: true,
      canUnlock: true,
      __typename: "CardInfo",
    },
    __typename: "Card",
  },
];
