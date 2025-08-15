import { MockedProvider } from "@apollo/react-testing";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, waitFor, within } from "@testing-library/react";
import { createMemoryHistory } from "history";
import { clone, orderBy } from "lodash";
import { MemoryRouter } from "react-router-dom";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import UsersPage from "..";
import { cache as mockCache } from "../../../App";
import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { GET_DEFAULT_CARD_LIMIT } from "../../../components/CardModals/CardModal";
import {
  GET_CARD_IDS,
  GET_CARD_REQUEST_IDS,
} from "../../../components/DeactivationUserModal/queries";
import { UPDATE_DEFAULT_APPROVER_RULES } from "../../../components/UserModals/SetDefaultApproverModal";
import { DEACTIVATE_USER } from "../../../services/graphql/mutations";
import { GET_USER_FULLNAMES_WITH_ROLES, GET_USERS } from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";
import API from "../../../services/rest/api";
import { sleep } from "../../../utils";
import { constructRoute, USER_EDIT, USER_INFO, USERS } from "../../../utils/routes";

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
  toggles: [],
};

jest.mock("../../../services/rest/api");

API.uploadUsersFile = async () => {
  await sleep(1000);
  return {
    fileID: "mocked-file-id",
    filename: "mocked-file-name",
  };
};

const buckaroo = {
  ID: "5c4144e1d95b0a76768b8e59",
  firstName: "Buckaroo",
  lastName: "Banzai",
  fullName: "Buckaroo Banzai",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.SP, RoleCode.FM],
  emailAddress: "buckbanz@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "buckbanz@mockorg.domain",
  archived: false,
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [
    {
      ID: "f48ea45e-e409-4c08-a7e6-5a733dfc7bd4",
      cadence: null,
      cardReferenceID: null,
      cardProgramInstanceID: null,
      displayLabel: "Debit (…5544)",
      limit: 500000,
      last4: "5544",
      reissued: null,
      firstName: "Buckaroo",
      lastName: "Banzi",
      balance: 0,
      expirationYYMM: "1221",
      scheduledEvents: [],
      cardBehavior: "standard",
      cardFormat: "physical",
      cardholderID: "5c4144e1d95b0a76768b8e59",
      isProvisioning: false,
      isActive: false,
      isAdminLocked: false,
      isPendingClose: false,
      cardholder: {
        firstName: "Buckaroo",
        lastName: "Banzai",
        __typename: "Cardholder",
      },
      statusCode: "IssuedInactive",
      statusLabel: "Awaiting activation",
      typeLabel: "Debit",
      cardInfo: {
        ID: "f48ea45e-e409-4c08-a7e6-5a733dfc7bd4",
        activeState: true,
        isLocked: false,
        isClosed: false,
        isRequested: true,
        canUnlock: true,
        __typename: "CardInfo",
      },
      defaultCostCenterID: null,
      templateID: null,
      __typename: "Card",
    },
  ],
  defaultCostCenter: {
    ID: "3c74b70f-d628-4498-b8b7-8b112a433c0d",
    name: "Unicorn",
    __typename: "CostCenter",
  },
  defaultApprover: null, // No approver rule set
  defaultApproverSchedule: [],
  loginRestricted: false,
  __typename: "User",
};

const carmen = {
  ID: "5bd20e8ebab6306950eadf86",
  firstName: "Carmen",
  lastName: "Electra",
  fullName: "Carmen Electra",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.SP],
  emailAddress: "carmencita@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "carmencita@mockorg.domain",
  archived: false,
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [
    {
      ID: "7604d315-7a40-4b21-87a7-91bf2d627998",
      cadence: null,
      cardReferenceID: null,
      cardProgramInstanceID: null,
      displayLabel: "Debit (…7231)",
      limit: 500,
      last4: "7231",
      reissued: null,
      firstName: "Carmen",
      lastName: "Electra",
      balance: 0,
      expirationYYMM: "1221",
      scheduledEvents: [],
      cardBehavior: "standard",
      cardFormat: "physical",
      cardholderID: "5bd20e8ebab6306950eadf86",
      isProvisioning: false,
      isActive: false,
      isAdminLocked: false,
      isPendingClose: false,
      cardholder: {
        firstName: "Carmen",
        lastName: "Electra",
        __typename: "Cardholder",
      },
      statusCode: "IssuedInactive",
      statusLabel: "Awaiting activation",
      typeLabel: "Debit",
      cardInfo: {
        ID: "7604d315-7a40-4b21-87a7-91bf2d627998",
        activeState: true,
        isLocked: false,
        isClosed: false,
        isRequested: true,
        canUnlock: true,
        __typename: "CardInfo",
      },
      defaultCostCenterID: null,
      templateID: null,
      __typename: "Card",
    },
  ],
  defaultCostCenter: {
    ID: "3c74b70f-d628-4498-b8b7-8b112a433c0d",
    name: "Unicorn",
    __typename: "CostCenter",
  },
  defaultApprover: {
    ID: "5c4144e1d95b0a76768b8e59",
    name: "Buckaroo Banzai (approver)",
    ruleID: "1",
    __typename: "Approver",
  },
  defaultApproverSchedule: [],
  loginRestricted: false,
  __typename: "User",
};

const austin = {
  ID: "1969",
  firstName: "Austin D.",
  lastName: "Powers",
  fullName: "Austin D. Powers",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.EA, RoleCode.SP],
  emailAddress: "austin@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "austin@mockorg.domain",
  archived: false,
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [],
  defaultCostCenter: null,
  defaultApprover: {
    ID: "34",
    name: "Ms. Thirty Four",
    ruleID: "3",
    __typename: "Approver",
  },
  defaultApproverSchedule: [],
  loginRestricted: false,
  __typename: "User",
};

const boris = {
  ID: "1989",
  firstName: "Boris",
  lastName: "Smith",
  fullName: "Boris Smith",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  archived: false,
  roles: [RoleCode.EA, RoleCode.SP],
  emailAddress: "boris@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "boris@mockorg.domain",
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [],
  defaultCostCenter: null,
  defaultApprover: {
    ID: "34",
    name: "Ms. Thirty Four",
    ruleID: "3",
    __typename: "Approver",
  },
  defaultApproverSchedule: [],
  loginRestricted: false,
  __typename: "User",
};

const anna = {
  ID: "641073bab1d1729bf90fbbc9",
  firstName: "Anna",
  lastName: "Mikiforova",
  fullName: "Anna Mikiforova",
  roles: [
    RoleCode.SP,
    RoleCode.EA,
    RoleCode.traveler,
    RoleCode.travelArranger,
    RoleCode.expenseDelegate,
    RoleCode.insightsViewer,
  ],
  emailAddress: "anna.m@gmail.com",
  loginID: "anna.m@gmail.com",
  archived: false,
  avatarBackgroundColor: "#D34A34",
  reimbursementPolicy: "indirect",
  billingAddress: {
    address: "Istominskaaaa",
    address2: "57",
    city: "Kharkiv",
    country: "USA",
    postalCode: "61115",
    state: "UA",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardItems: null,
  defaultApprover: {
    ID: "641073bab1d1729bf90fbbc9",
    name: "Anna Nikiforova",
    ruleID: "2e57044f-a2e6-41cd-a4e3-dc9f3bc9d8fa",
    __typename: "Approver",
  },
  defaultApproverSchedule: [],
  defaultCostCenter: {
    ID: "6b1e2e11-fd06-4ff0-9013-c5153ff71982",
    name: "Engineering 2",
    __typename: "CostCenter",
  },
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  cardOrdering: null,
  loginRestricted: false,
  __typename: "User",
};

const support = {
  ID: authUserMock.ID,
  firstName: "Center",
  lastName: "Support",
  fullName: "Center Support",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.FM, RoleCode.SP],
  emailAddress: "support@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "support@mockorg.domain",
  archived: false,
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [],
  defaultCostCenter: null,
  defaultApprover: {
    ID: null,
    name: null,
    ruleID: "2",
    __typename: "Approver",
  },
  defaultApproverSchedule: [],
  loginRestricted: false,
  __typename: "User",
};

const deactivatedUser = {
  ID: "123321",
  firstName: "Deactivated",
  lastName: "User",
  fullName: "Deactivated User",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.FM, RoleCode.SP],
  emailAddress: "duser@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "duser@mockorg.domain",
  archived: true,
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [],
  defaultCostCenter: null,
  defaultApprover: {
    ID: null,
    name: null,
    ruleID: "2",
    __typename: "Approver",
  },
  defaultApproverSchedule: [],
  loginRestricted: false,
  __typename: "User",
};

const badNameUser = {
  ID: "198987",
  firstName: "Ïnvälid",
  lastName: "User 2",
  fullName: "Ïnvälid User 2",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  archived: false,
  roles: [RoleCode.EA, RoleCode.SP],
  emailAddress: "invaliduser@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "invaliduser@mockorg.domain",
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [],
  defaultCostCenter: {
    ID: "3c74b70f-d628-4498-b8b7-8b112a433c0d",
    name: "Unicorn",
    __typename: "CostCenter",
  },
  defaultApprover: {
    ID: "34",
    name: "Ms. Thirty Four",
    ruleID: "3",
    __typename: "Approver",
  },
  defaultApproverSchedule: [],
  loginRestricted: false,
  __typename: "User",
};

const manualUndeliverableUser = {
  ...boris,
  ID: "198987123",
  firstName: "Manual",
  lastName: "Undeliverable",
  fullName: "Manual Undeliverable",
  emailStatus: "undeliverable",
  undeliverableReason: "manual",
};

const bounceUndeliverableUser = {
  ...boris,
  ID: "198987321",
  firstName: "Bounce",
  lastName: "Undeliverable",
  fullName: "Bounce Undeliverable",
  emailStatus: "undeliverable",
  undeliverableReason: "bounce",
};

const defaultUndeliverableUser = {
  ...boris,
  ID: "198987321",
  firstName: "Bounce",
  lastName: "Undeliverable",
  fullName: "Bounce Undeliverable",
  emailStatus: "undeliverable",
};

const userItems = [buckaroo, carmen, austin, support, boris, anna, defaultUndeliverableUser];

const dorothy = {
  ID: "11223344",
  firstName: "Dorothy",
  lastName: "Perkins",
  fullName: "Dorothy Perkins",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.FM, RoleCode.SP],
  emailAddress: "dperkins@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "dperkins@mockorg.domain",
  archived: false,
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [
    {
      ID: "7604d315-7a40-4b21-87a7-91bf2d621234",
      cadence: null,
      cardReferenceID: null,
      cardProgramInstanceID: "XX123|YY2Y2",
      displayLabel: "Credit (…1234)",
      limit: 500,
      last4: "1234",
      reissued: null,
      firstName: "Dorothy",
      lastName: "Perkins",
      balance: 0,
      expirationYYMM: "1221",
      scheduledEvents: [],
      cardBehavior: "standard",
      cardFormat: "physical",
      cardholderID: "11223344",
      isProvisioning: false,
      isActive: false,
      isAdminLocked: false,
      isPendingClose: false,
      cardholder: {
        firstName: "Dorothy",
        lastName: "Perkins",
        __typename: "Cardholder",
      },
      statusCode: "IssuedInactive",
      statusLabel: "Awaiting activation",
      typeLabel: "Credit",
      cardInfo: {
        ID: "7604d315-7a40-4b21-87a7-91bf2d621234",
        activeState: true,
        isLocked: false,
        isClosed: false,
        isRequested: true,
        canUnlock: true,
        __typename: "CardInfo",
      },
      defaultCostCenterID: null,
      templateID: null,
      __typename: "Card",
    },
  ],
  defaultCostCenter: {
    ID: "3c74b70f-d628-4498-b8b7-8b112a433c0d",
    name: "Unicorn",
    __typename: "CostCenter",
  },
  defaultApprover: {
    ID: "5c4144e1d95b0a76768b8e59",
    name: "Buckaroo Banzai (approver)",
    ruleID: "1",
    __typename: "Approver",
  },
  defaultApproverSchedule: [],
  loginRestricted: false,
  __typename: "User",
};

const dorothyPOBox = {
  ID: "1122334455",
  firstName: "Dorothy",
  lastName: "Pobox",
  fullName: "Dorothy Pobox",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.FM, RoleCode.SP],
  emailAddress: "dpobox@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "dpobox@mockorg.domain",
  archived: false,
  billingAddress: {
    address: "PO box #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [
    {
      ID: "7604d315-7a40-4b21-87a7-91bf2d624321",
      cadence: null,
      cardReferenceID: null,
      cardProgramInstanceID: "XX123|YY2Y2",
      displayLabel: "Credit (…4321)",
      limit: 500,
      last4: "4321",
      reissued: null,
      firstName: "Dorothy",
      lastName: "Pobox",
      balance: 0,
      expirationYYMM: "1221",
      scheduledEvents: [],
      cardBehavior: "standard",
      cardFormat: "physical",
      cardholderID: "1122334455",
      isProvisioning: false,
      isActive: false,
      isAdminLocked: false,
      isPendingClose: false,
      cardholder: {
        firstName: "Dorothy",
        lastName: "Pobox",
        __typename: "Cardholder",
      },
      statusCode: "IssuedInactive",
      statusLabel: "Awaiting activation",
      typeLabel: "Credit",
      cardInfo: {
        ID: "7604d315-7a40-4b21-87a7-91bf2d624321",
        activeState: true,
        isLocked: false,
        isClosed: false,
        isRequested: true,
        canUnlock: true,
        __typename: "CardInfo",
      },
      defaultCostCenterID: null,
      templateID: null,
      __typename: "Card",
    },
  ],
  defaultCostCenter: {
    ID: "3c74b70f-d628-4498-b8b7-8b112a433c0d",
    name: "Unicorn",
    __typename: "CostCenter",
  },
  defaultApprover: {
    ID: "5c4144e1d95b0a76768b8e59",
    name: "Buckaroo Banzai (approver)",
    ruleID: "1",
    __typename: "Approver",
  },
  defaultApproverSchedule: [],
  loginRestricted: false,
  __typename: "User",
};

const victoria = {
  ID: "1977",
  firstName: "Victoria",
  lastName: "Secret",
  fullName: "Victoria Secret",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.EA, RoleCode.SP],
  emailAddress: "svictoria@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "svictoria@mockorg.domain",
  archived: false,
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [],
  defaultCostCenter: null,
  defaultApprover: {
    ID: "34",
    name: "Ms. Thirty Four",
    ruleID: "3",
    __typename: "Approver",
  },
  defaultApproverSchedule: [],
  loginRestricted: false,
  __typename: "User",
};

const guest = {
  ID: "1960",
  firstName: "Guest D.",
  lastName: "Powers",
  fullName: "Guest D. Powers",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.guestTraveler, RoleCode.SP],
  emailAddress: "guest@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "guest@mockorg.domain",
  archived: false,
  billingAddress: {
    address: "833 106th Ave NE, #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [],
  defaultCostCenter: {
    ID: "3c74b70f-d628-4498-b8b7-8b112a433c0c",
    name: "C test",
    __typename: "CostCenter",
  },
  defaultApprover: {
    ID: "34",
    name: "Ms. Thirty Four",
    ruleID: "3",
    __typename: "Approver",
  },
  defaultApproverSchedule: [],
  loginRestricted: true,
  __typename: "User",
};

const victoriaPOBox = {
  ID: "197722",
  firstName: "Victoria",
  lastName: "Pobox",
  fullName: "Victoria Pobox",
  avatarBackgroundColor: null,
  reimbursementPolicy: "indirect",
  roles: [RoleCode.EA, RoleCode.SP],
  emailAddress: "vpobox@mockorg.domain",
  emailStatus: "deliverable",
  undeliverableReason: "manual",
  loginID: "vpobox@mockorg.domain",
  archived: false,
  billingAddress: {
    address: "PO box #200",
    address2: "",
    city: "kharkiv",
    country: "USA",
    postalCode: "11111",
    state: "kl",
    isVerified: null,
    isChanged: null,
    timestamp: null,
    __typename: "Address",
  },
  cardOrdering: {
    status: "none",
    cardApprovalRequestID: null,
    __typename: "CardOrderingInfo",
  },
  cardItems: [],
  defaultCostCenter: null,
  defaultApprover: {
    ID: "34",
    name: "Ms. Thirty Four",
    ruleID: "3",
    __typename: "Approver",
  },
  defaultApproverSchedule: [],
  loginRestricted: false,
  __typename: "User",
};

// const userItems = [buckaroo, carmen, austin, support, boris];
const usersMock = {
  items: userItems,
  pagination: {
    next: "https://www.centercard.com/123",
    previousOffset: null,
    offset: "5bac1b42582c163ac48570b3",
    pages: 1,
    totalItems: userItems.length,
    __typename: "Pagination",
  },
  __typename: "Users",
};

let searchPrefix;
const getSearchUsersSuccessMock = [
  {
    request: {
      query: GET_USERS,
      variables: {
        limit: 50,
        archived: false,
        prefix: searchPrefix,
        sortby: "fullName",
        order: "ascend",
        showcarditems: true,
        usertype: "",
      },
    },
    result: {
      data: {
        users: {
          items: [buckaroo],
          pagination: {
            next: "https://www.centercard.com/123",
            previousOffset: null,
            offset: "5bac1b42582c163ac48570b3",
            pages: 1,
            totalItems: 1,
            __typename: "Pagination",
          },
          __typename: "Users",
        },
      },
    },
  },
];

const getUsersSuccessMock = [
  {
    request: {
      query: GET_USERS,
      variables: {
        limit: 50,
        archived: false,
        sortby: "fullName",
        order: "ascend",
        showcarditems: true,
        usertype: "",
      },
    },
    result: {
      data: {
        users: usersMock,
      },
    },
  },
];

const getUndeliverableUser = (user) => [
  {
    request: {
      query: GET_USERS,
      variables: {
        limit: 50,
        archived: false,
        sortby: "fullName",
        order: "ascend",
        showcarditems: true,
        usertype: "",
      },
    },
    result: {
      data: {
        users: {
          items: [user],
          pagination: {
            next: "https://www.centercard.com/123",
            previousOffset: null,
            offset: "5bac1b42582c163ac48570b3",
            pages: 1,
            totalItems: userItems.length,
            __typename: "Pagination",
          },
          __typename: "Users",
        },
      },
    },
  },
];

const getUsersWithInvalidNameMock = [
  {
    request: {
      query: GET_USERS,
      variables: {
        limit: 50,
        archived: false,
        sortby: "fullName",
        order: "ascend",
        showcarditems: true,
        usertype: "",
      },
    },
    result: {
      data: {
        users: {
          items: [badNameUser],
          pagination: {
            next: null,
            previousOffset: null,
            offset: "5bac1b42582c163ac48570b3",
            pages: 1,
            totalItems: 1,
            __typename: "Pagination",
          },
          __typename: "Users",
        },
      },
    },
  },
  {
    request: {
      query: GET_DEFAULT_CARD_LIMIT,
      variables: { id: "XX123|YY2Y2" },
    },
    result: {
      data: {
        defaultCardLimit: {
          ID: "XX123|YY2Y2",
          limit: 500000,
          __typename: "CardLimit",
        },
      },
    },
  },
];

const getActiveUsersSuccessMock = [
  {
    request: {
      query: GET_USER_FULLNAMES_WITH_ROLES,
      variables: {},
    },
    result: {
      data: {
        users: usersMock,
      },
    },
  },
];

const allUserList = [deactivatedUser, ...userItems];

const getAllUsersSuccessMock = [
  {
    request: {
      query: GET_USERS,
      variables: {
        limit: 50,
        archived: true,
        sortby: "fullName",
        order: "ascend",
        showcarditems: true,
        usertype: "",
      },
    },
    result: {
      data: {
        users: {
          ...usersMock,
          items: allUserList,
        },
      },
    },
  },
];

const getUsersEmptySuccessMock = [
  {
    request: {
      query: GET_USERS,
    },
    result: {
      data: {
        users: [],
      },
    },
  },
];

const getUsersErrorMock = [
  {
    request: {
      query: GET_USERS,
    },
    error: new Error("aw shucks"),
  },
];
const targetUserForDeactivate = boris;

const getUserDeactivatedSuccessMock = [
  {
    request: {
      query: DEACTIVATE_USER,
      variables: { id: targetUserForDeactivate.ID },
    },
    result: {
      data: {
        deactivateUser: {
          ID: targetUserForDeactivate.ID,
          archived: true,
          __typename: "User",
        },
      },
    },
  },
  {
    request: {
      query: GET_USERS,
      variables: {
        limit: 50,
        archived: false,
        sortby: "fullName",
        order: "ascend",
        showcarditems: true,
        usertype: "",
      },
    },
    result: {
      data: {
        users: {
          ...usersMock,
          items: [buckaroo, carmen, support],
        },
      },
    },
  },
];

const getCardsMock = [
  {
    request: {
      query: GET_CARD_IDS,
      variables: { userID: targetUserForDeactivate.ID },
    },
    result: {
      data: {
        cards: {
          items: [],
          __typename: "Cards",
        },
      },
    },
  },
];

const getCardRequestsMock = [
  {
    request: {
      query: GET_CARD_REQUEST_IDS,
      variables: { userID: targetUserForDeactivate.ID },
    },
    result: {
      data: {
        cardRequestSearch: [],
      },
    },
  },
];

const setDefaultApproverSuccessMock = [
  {
    request: {
      query: UPDATE_DEFAULT_APPROVER_RULES,
      variables: {
        input: [
          {
            approverID: austin.ID,
            approverName: austin.fullName,
            ruleID: carmen.defaultApprover.ruleID,
            userID: carmen.ID,
          },
        ],
      },
    },
    result: {
      data: {
        updateDefaultApprover: [
          {
            ID: austin.ID,
            name: `${austin.fullName} (approver)`,
            ruleID: carmen.defaultApprover.ruleID,
            __typename: "Approver",
          },
        ],
      },
    },
  },
];

const setDefaultApproverPartialSuccessMock = [
  {
    request: {
      query: UPDATE_DEFAULT_APPROVER_RULES,
      variables: {
        input: [
          {
            approverID: austin.ID,
            approverName: austin.fullName,
            ruleID: carmen.defaultApprover.ruleID,
            userID: carmen.ID,
          },
        ],
      },
    },
    result: {
      data: {
        updateDefaultApprover: [null],
      },
    },
  },
];

const setDefaultApproverWithNewRule = [
  {
    request: {
      query: UPDATE_DEFAULT_APPROVER_RULES,
      variables: {
        input: [
          {
            approverID: austin.ID,
            approverName: austin.fullName,
            ruleID: carmen.defaultApprover.ruleID,
            userID: carmen.ID,
          },
          {
            approverID: austin.ID,
            approverName: austin.fullName,
            ruleID: null,
            userID: buckaroo.ID,
          },
        ],
      },
    },
    result: {
      data: {
        updateDefaultApprover: [
          {
            ID: austin.ID,
            name: austin.fullName,
            ruleID: carmen.defaultApprover.ruleID,
            __typename: "Approver",
          },
          {
            ID: austin.ID,
            name: austin.fullName,
            ruleID: null,
            __typename: "Approver",
          },
        ],
      },
    },
  },
];

const getUsersWithLockedShipmentMock = [
  {
    request: {
      query: GET_USERS,
      variables: {
        limit: 50,
        archived: false,
        sortby: "fullName",
        order: "ascend",
        showcarditems: true,
        usertype: "",
      },
    },
    result: {
      data: {
        users: {
          items: [dorothy, dorothyPOBox, victoria, victoriaPOBox],
          pagination: {
            next: "https://www.centercard.com/123",
            previousOffset: null,
            offset: "5bac1b42582c163ac48570b3",
            pages: 1,
            totalItems: 1,
            __typename: "Pagination",
          },
          __typename: "Users",
        },
      },
    },
  },
  {
    request: {
      query: GET_DEFAULT_CARD_LIMIT,
      variables: { id: "XX123|YY2Y2" },
    },
    result: {
      data: {
        defaultCardLimit: {
          ID: "XX123|YY2Y2",
          limit: 500000,
          __typename: "CardLimit",
        },
      },
    },
  },
];

const TestComponent = ({ mocks, authUser = authUserMock, ...rest }) => (
  <MemoryRouter initialEntries={[USERS]}>
    <QueryClientProvider client={new QueryClient()}>
      <MockedProvider
        cache={mockCache}
        resolvers={localResolvers.resolvers}
        mocks={mocks}
        addTypename
      >
        <AuthUserContext.Provider value={authUser}>
          <UsersPage {...rest} />
        </AuthUserContext.Provider>
      </MockedProvider>
    </QueryClientProvider>
    <Notifier />
  </MemoryRouter>
);

describe("UsersPage component", () => {
  afterEach(() => {
    mockCache.reset();
    jest.clearAllMocks();
  });

  it("should render without crashing", () => {
    const { getByText } = render(<TestComponent mocks={getUsersSuccessMock} />);
    expect(getByText("Users")).toBeInTheDocument(); //
  });

  it("should render list of users", async () => {
    const { findAllByTestId } = render(<TestComponent mocks={getUsersSuccessMock} />);
    const links = await findAllByTestId("user-link");
    expect(links.length).toBe(usersMock.items.length);
  });

  it("should render loading", async () => {
    const { getAllByTestId } = render(<TestComponent mocks={getUsersSuccessMock} />);
    const [spin] = getAllByTestId("loading-spin");
    expect(spin).toHaveClass("ant-spin-nested-loading");
  });

  it("should render error", async () => {
    const { findByAltText } = render(<TestComponent mocks={getUsersErrorMock} />);
    expect(await findByAltText(/error emoji/i)).toBeInTheDocument();
  });

  it("should display empty table", () => {
    const { getByText } = render(<TestComponent mocks={getUsersEmptySuccessMock} />);
    expect(getByText("No users yet")).toBeInTheDocument();
  });

  it("should render default approver for users", async () => {
    const { findByText } = render(<TestComponent mocks={getUsersSuccessMock} />);
    expect(await findByText(carmen.defaultApprover.name)).toBeInTheDocument();
  });

  it("should render edit default approver option in user action menu", async () => {
    const { findByText, findByTestId } = render(<TestComponent mocks={getUsersSuccessMock} />);
    const actionBtn = await findByTestId(`invoke-actions-btn-${carmen.ID}`);
    expect(actionBtn).toBeInTheDocument();
    fireEvent.click(actionBtn);
    expect(await findByText(/Edit default approver/i)).toBeInTheDocument();
  });

  it("should render default approver modal", async () => {
    const { findByTestId, findByText } = render(<TestComponent mocks={getUsersSuccessMock} />);
    const actionBtn = await findByTestId(`invoke-actions-btn-${carmen.ID}`);
    fireEvent.click(actionBtn);
    const invokeModalBtn = await findByText(/Edit default approver/i);
    fireEvent.click(invokeModalBtn);
    expect(await findByText(`Edit default approver for ${carmen.fullName}`)).toBeInTheDocument();
  });

  it("should set default approver", async () => {
    const { findByText, findByTestId, getByLabelText, findByRole } = render(
      <TestComponent
        mocks={[
          ...getUsersSuccessMock,
          ...getActiveUsersSuccessMock,
          ...setDefaultApproverSuccessMock,
        ]}
      />,
    );
    const actionBtn = await findByTestId(`invoke-actions-btn-${carmen.ID}`);
    fireEvent.click(actionBtn);
    const invokeModalBtn = await findByText(/Edit default approver/i);
    fireEvent.click(invokeModalBtn);
    const saveBtn = await findByText("Save");
    const input = getByLabelText("Default approver");
    fireEvent.click(input);
    const userList = await findByRole("listbox");
    const selectUser = within(userList).getByTitle(austin.fullName);
    fireEvent.click(selectUser);
    fireEvent.click(saveBtn);
    expect(await findByText(/Edit default approver success/i)).toBeInTheDocument();
    const newApprover = await findByText(`${austin.fullName} (approver)`);
    expect(newApprover).toBeInTheDocument();
  });

  // TODO: fix unstable test
  // eslint-disable-next-line jest/no-disabled-tests
  it.skip("should set default approver (partial success)", async () => {
    const { findByText, findByTestId, getByLabelText, findByRole } = render(
      <TestComponent
        mocks={[
          ...getUsersSuccessMock,
          ...getActiveUsersSuccessMock,
          ...setDefaultApproverPartialSuccessMock,
        ]}
      />,
    );
    const actionBtn = await findByTestId(`invoke-actions-btn-${carmen.ID}`);
    fireEvent.click(actionBtn);
    const invokeModalBtn = await findByText(/Edit default approver/i);
    fireEvent.click(invokeModalBtn);
    const saveBtn = await findByText("Save");
    const input = getByLabelText("Default approver");
    fireEvent.click(input);
    const userList = await findByRole("listbox");
    const selectUser = userList.querySelector(`[title="${austin.fullName}"]`);
    fireEvent.click(selectUser);
    fireEvent.click(saveBtn);

    const approverError = await findByText(/Edit default approver error/i);
    expect(approverError).toBeInTheDocument();
    expect(await findByText(/1 failed/i)).toBeInTheDocument();
  });

  it("should redirect to view page when clicking on user name", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");
    const { findByText } = render(<TestComponent mocks={getUsersSuccessMock} history={history} />);
    const user = await findByText(buckaroo.fullName);
    fireEvent.click(user);
    expect(history.push).toHaveBeenCalledWith(
      constructRoute(USER_INFO, {
        id: buckaroo.ID,
      }),
    );
  });

  it("should redirect to view page when clicking on user name and allow to edit user", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { findByText } = render(
      <TestComponent mocks={getUsersWithInvalidNameMock} history={history} />,
    );
    const button = await findByText("Issue card");
    fireEvent.click(button);
    const warningText = await findByText(/Unable to issue card/i);
    expect(warningText).toBeInTheDocument();
    const editUserButton = await findByText(/Edit user/i);
    fireEvent.click(editUserButton);

    expect(history.push).toHaveBeenCalledWith(
      constructRoute(USER_EDIT, {
        id: badNameUser.ID,
      }),
    );
  });

  it("should show selected employees number and show modal", async () => {
    const { findByRole, getByText, findByText, getByTestId } = render(
      <TestComponent mocks={getUsersSuccessMock} />,
    );
    const tableEl = await findByRole("table");
    const checkboxes = within(tableEl).getAllByRole("checkbox");
    fireEvent.click(checkboxes[0]);

    expect(await findByText(`${userItems.length} employees selected`)).toBeInTheDocument();
    const invokeModalBtn = getByTestId("set-default-approver-btn");

    fireEvent.click(checkboxes[1]);
    expect(await findByText(`${userItems.length - 1} employees selected`)).toBeInTheDocument();
    expect(invokeModalBtn).toBeInTheDocument();
    fireEvent.click(invokeModalBtn);

    expect(
      await findByText(`Edit default approver for ${userItems.length - 1} employees`),
    ).toBeInTheDocument();
    expect(getByText("Save")).toBeInTheDocument();
  });

  it("should bulk add approver when no default approver rule existed before", async () => {
    const { container, getByText, getByLabelText, queryByRole } = render(
      <TestComponent
        mocks={[
          ...getUsersSuccessMock,
          ...getActiveUsersSuccessMock,
          ...setDefaultApproverWithNewRule,
        ]}
      />,
    );

    // Check the checkbox for Carmen Electra
    let carmenCheckbox;
    let carmenRow;
    await waitFor(async () => {
      carmenRow = container.querySelector(`[data-row-key="${carmen.ID}"]`);
      expect(carmenRow).toBeInTheDocument();

      carmenCheckbox = await within(carmenRow).findByRole("checkbox");
    });

    fireEvent.click(carmenCheckbox);

    await waitFor(() => {
      expect(within(carmenRow).queryByText("Austin D. Powers")).not.toBeInTheDocument();
    });

    // Check the checkbox for Buckaroo Banzai
    const buckarooRow = container.querySelector(`[data-row-key="${buckaroo.ID}"]`);
    const buckarooCheckbox = await within(buckarooRow).findByRole("checkbox");
    fireEvent.click(buckarooCheckbox);

    await waitFor(() => {
      expect(within(buckarooRow).queryByText("Austin D. Powers")).not.toBeInTheDocument();
    });

    // Click bulk edit default approver button
    const bulkEditBtn = getByText("Edit default approver");
    fireEvent.click(bulkEditBtn);

    // Open approver dropdown
    const input = getByLabelText("Default approver");
    fireEvent.click(input);

    // Select Austin Powers
    let selectUser;
    await waitFor(() => {
      const userList = queryByRole("listbox");
      selectUser = within(userList).getByText(austin.fullName);
    });
    fireEvent.click(selectUser);

    // Save new approver
    const saveBtn = getByText("Save");
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(within(carmenRow).getByText("Austin D. Powers")).toBeInTheDocument();
      expect(within(buckarooRow).getByText("Austin D. Powers")).toBeInTheDocument();
    });
  });

  it("should render Deactivate user option in user action menu", async () => {
    const { findByTestId, findByText } = render(<TestComponent mocks={getUsersSuccessMock} />);
    const actionBtn = await findByTestId(`invoke-actions-btn-${carmen.ID}`);
    expect(actionBtn).toBeInTheDocument();
    fireEvent.click(actionBtn);
    expect(await findByText(/Deactivate user/i)).toBeInTheDocument();
  });

  it("should not deactivate himself", async () => {
    const { container, findByTestId } = render(
      <TestComponent mocks={[...getUsersSuccessMock, ...getActiveUsersSuccessMock]} />,
    );
    const actionBtn = await findByTestId(`invoke-actions-btn-${authUserMock.ID}`);
    fireEvent.click(actionBtn);

    const deactivateUserBtn = container.querySelector(`#deactivate-user-${authUserMock.ID}`);
    expect(deactivateUserBtn).toHaveAttribute("aria-disabled");
  });

  it("should deactivate user successfully", async () => {
    const { container, findByTestId, findByText, queryByText } = render(
      <TestComponent
        mocks={[
          ...getUsersSuccessMock,
          ...getActiveUsersSuccessMock,
          ...getUserDeactivatedSuccessMock,
          ...getCardsMock,
          ...getCardRequestsMock,
        ]}
      />,
    );

    const modalHeading = `Deactivate ${targetUserForDeactivate.fullName}?`;
    const modalBody =
      "All cards associated with this user will be closed and the user’s account will be deactivated. We recommend you review any approval rules involving this user.";

    const openModal = async () => {
      const actionBtn = await findByTestId(`invoke-actions-btn-${targetUserForDeactivate.ID}`);
      fireEvent.click(actionBtn);

      const deactivateMenuItem = await findByText(/Deactivate user/i);

      expect(deactivateMenuItem).toBeInTheDocument();

      fireEvent.click(deactivateMenuItem);

      expect(await findByText(modalHeading)).toBeInTheDocument();
    };

    const checkClosedModal = async () => {
      await waitFor(() => {
        expect(queryByText(modalHeading)).not.toBeInTheDocument();
        expect(queryByText(modalBody)).not.toBeInTheDocument();
      });
    };

    await checkClosedModal();
    await openModal();

    // Cancel button
    const cancelButton = await findByText("Cancel");
    fireEvent.click(cancelButton);
    expect(await findByText(targetUserForDeactivate.fullName)).toBeInTheDocument();

    await checkClosedModal();
    await openModal();

    // Deactivate button
    const deactivateBtn = await findByTestId("deactivate-btn");

    fireEvent.click(deactivateBtn);

    await checkClosedModal();
    expect(await findByText("User deactivated")).toBeInTheDocument();
    expect(await findByText(`The user has been deactivated successfully.`)).toBeInTheDocument();
    expect(container.querySelector(`[data-row-key="${targetUserForDeactivate.ID}"]`)).toBeNull();
  });

  it("should notify the user on user deactivate failure", async () => {
    const deactivateUserFailureMock = [
      {
        request: {
          query: DEACTIVATE_USER,
          variables: { id: targetUserForDeactivate.ID },
        },
        error: {
          message: "GraphQL Error.",
        },
      },
    ];

    const { getByText, getByTestId } = render(
      <TestComponent
        mocks={[
          ...getUsersSuccessMock,
          ...getActiveUsersSuccessMock,
          ...deactivateUserFailureMock,
          ...getCardsMock,
          ...getCardRequestsMock,
        ]}
      />,
    );

    const modalHeading = `Deactivate ${targetUserForDeactivate.fullName}?`;
    const openModal = () => {
      const actionBtn = getByTestId(`invoke-actions-btn-${targetUserForDeactivate.ID}`);
      fireEvent.click(actionBtn);

      const deactivateMenuItem = getByText(/Deactivate user/i);

      expect(deactivateMenuItem).toBeInTheDocument();

      fireEvent.click(deactivateMenuItem);

      expect(getByText(modalHeading)).toBeInTheDocument();
    };

    await waitFor(() => {
      expect(getByText(targetUserForDeactivate.fullName)).toBeInTheDocument();
    });
    openModal();

    // Deactivate button
    const deactivateBtn = getByTestId("deactivate-btn");

    fireEvent.click(deactivateBtn);

    await waitFor(() => {
      expect(getByText(targetUserForDeactivate.fullName)).toBeInTheDocument();
      expect(getByText("User could not be deactivated")).toBeInTheDocument();
      expect(
        getByText(
          "Some cards cannot be closed at this time. Please close them manually before trying again.",
        ),
      ).toBeInTheDocument();
    });
  });

  it("should show deactivated users", async () => {
    const { findAllByRole, getAllByTestId, getByTestId } = render(
      <TestComponent mocks={[...getUsersSuccessMock, ...getAllUsersSuccessMock]} />,
    );
    let flyouts = await findAllByRole("img", { name: /actions menu/i });
    const toggle = getByTestId("toggle-showing-users");
    const spin = getAllByTestId("loading-spin");
    let links = getAllByTestId("user-link");
    expect(links.length).toBe(usersMock.items.length);
    expect(flyouts.length).toEqual(usersMock.items.length);
    expect(links.length).toEqual(usersMock.items.length);
    expect(toggle).not.toBeChecked();

    // Show deactivated expense type
    fireEvent.click(toggle);
    expect(spin[0]).toHaveClass("ant-spin-nested-loading");

    flyouts = await findAllByRole("img", { name: /actions menu/i });
    links = getAllByTestId("user-link");
    expect(toggle).toBeChecked();
    expect(flyouts.length).toEqual(userItems.length);
    expect(links.length).toEqual(allUserList.length);
  });

  it("should search and return user(s) based on string value match", async () => {
    searchPrefix = "buck";
    const { findAllByTestId, findByPlaceholderText } = render(
      <TestComponent mocks={[...getSearchUsersSuccessMock]} />,
    );
    const search = await findByPlaceholderText("Search");
    expect(search).toBeInTheDocument();

    fireEvent.change(search, { target: { value: searchPrefix } });
    const userLink = await findAllByTestId("user-link");
    expect(userLink.length).toBe(1);
  });

  it("should contain Import CSV btn, which should open the import popup with uploading logic", async () => {
    const { findByRole, findByText, findByTestId } = render(<TestComponent />);
    const importBtn = await findByRole("button", {
      name: "Import CSV",
    });
    expect(importBtn).toBeInTheDocument();
    fireEvent.click(importBtn);
    // // the first step appears
    const firstStepTitle = await findByText("Drop CSV file to upload");
    expect(firstStepTitle).toBeInTheDocument();
    const fileBtn = await findByTestId("csv-load-choose-btn");
    expect(fileBtn).toBeInTheDocument();
    const filename = "ping.csv";
    const file = new File([JSON.stringify("ping")], filename, {
      type: "application/json",
    });
    const dropzone = await findByTestId("csv-import-dropzone");
    await waitFor(() =>
      fireEvent.drop(dropzone, {
        target: { files: [file] },
      }),
    );
    expect(dropzone.files[0].name).toBe(filename);
    expect(dropzone.files.length).toEqual(1);
    // the second step appears
    expect(await findByText("Uploading")).toBeInTheDocument();
  });

  it('user with email status "undeliverable" should have exclamation-circle icon', async () => {
    const { findByText, findByRole } = render(<TestComponent mocks={getUsersSuccessMock} />);

    const user = await findByText(defaultUndeliverableUser.fullName);
    const exclamationIcon = await findByRole("alert");

    expect(user).toBeInTheDocument();
    expect(exclamationIcon).toBeInTheDocument();
  });

  it('tooltip should display correct text for "manual" undeliverableReason', async () => {
    const { findByText, findByRole } = render(
      <TestComponent mocks={getUndeliverableUser(manualUndeliverableUser)} />,
    );

    const exclamationIcon = await findByRole("alert");
    fireEvent.mouseEnter(exclamationIcon);

    expect(
      await findByText(
        /This user’s email status is undeliverable. To change the emails status to “deliverable” toggle their email status to "Emails will be sent to this user"./i,
      ),
    ).toBeInTheDocument();
  });

  it('tooltip should display correct text for "bounce" undeliverableReason', async () => {
    const { findByText, findByRole } = render(
      <TestComponent mocks={getUndeliverableUser(bounceUndeliverableUser)} />,
    );

    const exclamationIcon = await findByRole("alert");
    fireEvent.mouseEnter(exclamationIcon);

    expect(
      await findByText(
        /This user’s email address is invalid and undeliverable. Please verify that this user’s email address is correct./i,
      ),
    ).toBeInTheDocument();
  });

  it("tooltip should display correct text, when undeliverableReason is not set", async () => {
    const { findByRole, findByText } = render(
      <TestComponent mocks={getUndeliverableUser(defaultUndeliverableUser)} />,
    );

    const exclamationIcon = await findByRole("alert");
    fireEvent.mouseEnter(exclamationIcon);

    expect(
      await findByText(
        /This user’s email status is undeliverable. To change the emails status to “deliverable” toggle their email status to "Emails will be sent to this user"./i,
      ),
    ).toBeInTheDocument();
  });

  it("should contain clear filters btn and clear all filters", async () => {
    const { findByTestId, getAllByTestId } = render(
      <TestComponent mocks={[...getSearchUsersSuccessMock, ...getUsersSuccessMock]} />,
    );
    const clearBtn = await findByTestId("clear-users-filters-btn");
    expect(clearBtn).toBeInTheDocument();
    fireEvent.click(clearBtn);
    const [spin] = getAllByTestId("loading-spin");
    expect(spin).toHaveClass("ant-spin-nested-loading");
  });

  it("should open IssueReplacementCardModal with usual address", async () => {
    const { findByText, findByTestId, getByTestId } = render(
      <TestComponent mocks={getUsersWithLockedShipmentMock} />,
    );
    const actionBtn = await findByTestId(`invoke-actions-btn-${dorothy.ID}`);
    expect(actionBtn).toBeInTheDocument();
    fireEvent.click(actionBtn);
    const invokeModalBtn = await findByText("Issue replacement card");
    expect(invokeModalBtn).toBeInTheDocument();
    fireEvent.click(invokeModalBtn);
    expect(await findByText(`Issue replacement card to ${dorothy.fullName}`)).toBeInTheDocument();
    const priorityShipping = await findByText("Priority Shipping (1-2 business days)");
    expect(priorityShipping).toBeEnabled();

    const priorityShippingCheckbox = getByTestId("priority-shipping");
    fireEvent.click(priorityShippingCheckbox);

    const feeInfoText = await findByText(
      "Priority shipping fees are based on the number of packages shipped + tax.",
    );
    expect(feeInfoText).toBeEnabled();
    const feeInfoOptOne = await findByText("Domestic package (up to 20 cards per package)");
    expect(feeInfoOptOne).toBeEnabled();
    const feeInfoOptTwo = await findByText("International package (up to 100 cards per package)");
    expect(feeInfoOptTwo).toBeEnabled();

    const feeInfoTaxOne = await findByText("$30.00 + tax");
    expect(feeInfoTaxOne).toBeEnabled();
    const feeInfoTaxTwo = await findByText("$80.00 + tax");
    expect(feeInfoTaxTwo).toBeEnabled();
  });

  it("should open IssueReplacementCardModal with blocked priority shipment", async () => {
    const { findByTestId, findByText } = render(
      <TestComponent mocks={getUsersWithLockedShipmentMock} S />,
    );
    const actionBtn = await findByTestId(`invoke-actions-btn-${dorothyPOBox.ID}`);
    expect(actionBtn).toBeInTheDocument();
    fireEvent.click(actionBtn);
    const invokeModalBtn = await findByText("Issue replacement card");
    expect(invokeModalBtn).toBeInTheDocument();
    fireEvent.click(invokeModalBtn);
    expect(
      await findByText(`Issue replacement card to ${dorothyPOBox.fullName}`),
    ).toBeInTheDocument();
    const priorityShipping = await findByTestId("priority-shipping");
    expect(priorityShipping).toBeDisabled();
    const warning = await findByText("Priority shipping is not available for PO Boxes");
    expect(warning).toBeInTheDocument();
  });

  it("should open IssueCardModal with usual address", async () => {
    const { findByTestId, findByText, getByTestId } = render(
      <TestComponent mocks={getUsersWithLockedShipmentMock} />,
    );
    const invokeModalBtn = await findByTestId(`issue-card-${victoria.ID}`);
    expect(invokeModalBtn).toBeInTheDocument();
    fireEvent.click(invokeModalBtn);
    expect(await findByText(`Issue card to ${victoria.fullName}`)).toBeInTheDocument();
    const priorityShipping = await findByText("Priority Shipping (1-2 business days)");
    expect(priorityShipping).toBeEnabled();

    const priorityShippingCheckbox = getByTestId("priority-shipping");
    fireEvent.click(priorityShippingCheckbox);

    const feeInfoText = await findByText(
      "Priority shipping fees are based on the number of packages shipped + tax.",
    );
    expect(feeInfoText).toBeEnabled();
    const feeInfoOptOne = await findByText("Domestic package (up to 20 cards per package)");
    expect(feeInfoOptOne).toBeEnabled();
    const feeInfoOptTwo = await findByText("International package (up to 100 cards per package)");
    expect(feeInfoOptTwo).toBeEnabled();

    const feeInfoTaxOne = await findByText("$30.00 + tax");
    expect(feeInfoTaxOne).toBeEnabled();
    const feeInfoTaxTwo = await findByText("$80.00 + tax");
    expect(feeInfoTaxTwo).toBeEnabled();
  });

  it("should open IssueCardModal with blocked priority shipment", async () => {
    const { findByTestId, findByText } = render(
      <TestComponent mocks={getUsersWithLockedShipmentMock} />,
    );
    const invokeModalBtn = await findByTestId(`issue-card-${victoriaPOBox.ID}`);
    expect(invokeModalBtn).toBeInTheDocument();
    fireEvent.click(invokeModalBtn);
    expect(await findByText(`Issue card to ${victoriaPOBox.fullName}`)).toBeInTheDocument();
    const priorityShipping = await findByTestId("priority-shipping");
    expect(priorityShipping).toBeDisabled();
    const warning = await findByText("Priority shipping is not available for PO Boxes");
    expect(warning).toBeInTheDocument();
  });

  it("should be filtered by employee fullName", async () => {
    const sortedMock = clone(getUsersSuccessMock);
    sortedMock[0].result.data.users.items = orderBy(
      getUsersSuccessMock[0].result.data.users.items,
      [(item) => item.fullName],
      ["desc"],
    );
    const { findByText, getAllByTestId } = render(
      <TestComponent mocks={[...getUsersSuccessMock, ...sortedMock]} />,
    );
    const header = await findByText("Users");
    expect(header).toBeInTheDocument();
    fireEvent.click(header);
    const [spin] = getAllByTestId("loading-spin");
    expect(spin).toHaveClass("ant-spin-nested-loading");
    // clean up filters and sorting
    const clearButton = await findByText("Clear all filters & sorting");
    fireEvent.click(clearButton);
  });

  it("should not allow to request the card if user has no center access", async () => {
    const getUsersWithoutCenterAccess = clone(getUsersSuccessMock);
    getUsersWithoutCenterAccess[0].result.data.users.items = [guest];
    getUsersWithoutCenterAccess[0].result.data.users.pagination.totalItems = 1;

    const { findByText } = render(<TestComponent mocks={getUsersWithoutCenterAccess} />);
    const cardInfo = await findByText("No Center access");
    expect(cardInfo).toBeInTheDocument();
  });
});
