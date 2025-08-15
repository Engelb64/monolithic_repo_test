import { featureFlagsRecord } from "@core/feature-flags/clients";

import "../typedef";

import { Permissions, RoleCode } from "@core/access-checker";

import { isThemeConfigBlockListSubDomain } from "../utils";
import { isEntitled } from "../utils/entitlements";
import FeatureFlags from "../utils/featureFlags";
import { userHasFeatures } from "./userHasFeatures";

const menuData = [
  {
    id: "expense-hub-link",
    name: "Expense Hub",
    icon: null,
    path: "expensehub",
    authority: {
      roles: [RoleCode.FM],
      permissions: [Permissions.expenses.read],
    },
  },
  {
    id: "my-approvals-link",
    name: "My Approvals",
    icon: null,
    path: "myapprovals",
    customAccess: (authUser) =>
      !hasAccessToGuestTraveler(authUser) && isUserExpenseApprover(authUser),
  },
  {
    id: "my-approvals-guest-traveler-link",
    name: "My Approvals",
    icon: null,
    path: "myapprovals",
    customAccess: hasAccessToGuestTraveler,
    children: [
      {
        id: "my-approvals-cards-link",
        name: "Cards",
        icon: null,
        path: "cards",
        authority: {
          roles: [RoleCode.FM],
        },
      },
      {
        id: "my-approvals-expenses-link",
        name: "Expenses",
        icon: null,
        path: "expenses",
        authority: {
          roles: [RoleCode.FM],
        },
      },
    ],
  },
  {
    id: "insights-link",
    name: "Insights",
    icon: null,
    path: "insights",
    authority: {
      roles: [RoleCode.FM, RoleCode.insightsViewer],
    },
    disableForFeatureFlags: [featureFlagsRecord.releaseTravelInsights],
  },
  {
    id: "insights-expenses-travel-link",
    name: "Insights",
    icon: null,
    path: "insight",
    authority: {
      roles: [RoleCode.FM, RoleCode.insightsViewer],
    },
    enableForFeatureFlags: [featureFlagsRecord.releaseTravelInsights],
    children: [
      {
        id: "insights-expenses-link",
        name: "Expenses",
        icon: null,
        path: "expenses",
        authority: {
          roles: [RoleCode.FM, RoleCode.insightsViewer],
        },
      },
      {
        id: "insights-travel-link",
        name: "Travel",
        icon: null,
        path: "travel/overview",
        authority: {
          roles: [RoleCode.FM, RoleCode.insightsViewer],
        },
      },
    ],
  },
  {
    id: "mycard-link",
    name: "My Card",
    icon: null,
    path: "mycard",
    authority: {
      roles: [RoleCode.SP],
    },
    disableForFeatureFlags: [FeatureFlags.VIRTUAL_MULTI_CARD],
    children: [
      {
        id: "mycard-overview-link",
        name: "Overview",
        icon: null,
        path: "overview",
        authority: {
          roles: [RoleCode.SP],
        },
        disableForFeatureFlags: [FeatureFlags.VIRTUAL_MULTI_CARD],
      },
      {
        id: "spend-mycards-link",
        name: "Cards",
        icon: null,
        path: "cards",
        customAccess: isSpendCardsEnabled,
      },
      {
        id: "mycard-expenses-link",
        name: "Expenses",
        icon: null,
        path: "expenses",
        authority: {
          roles: [RoleCode.SP],
        },
      },
      {
        id: "mycard-trips-link",
        name: "Trips",
        icon: null,
        path: "trips",
        authority: {
          roles: [RoleCode.FM, RoleCode.TM, RoleCode.travelArranger, RoleCode.traveler],
        },
        enableForFeatureFlags: [FeatureFlags.TRIPS_HUB],
      },
    ],
  },
  {
    id: "spend-link",
    name: "Spend",
    icon: null,
    path: "spend",
    authority: {
      roles: [RoleCode.SP],
    },
    enableForFeatureFlags: [FeatureFlags.VIRTUAL_MULTI_CARD],
    children: [
      {
        id: "spend-mycards-link",
        name: "Cards",
        icon: null,
        path: "cards",
        customAccess: isSpendCardsEnabled,
      },
      {
        id: "spend-expenses-link",
        name: "Expenses",
        icon: null,
        path: "expenses",
        authority: {
          roles: [RoleCode.SP],
        },
      },
      {
        id: "spend-trips-link",
        name: "Trips",
        icon: null,
        path: "trips",
        authority: {
          roles: [RoleCode.FM, RoleCode.TM, RoleCode.travelArranger, RoleCode.traveler],
        },
        enableForFeatureFlags: [FeatureFlags.TRIPS_HUB],
      },
    ],
  },
  {
    id: "travel-link",
    name: "Travel",
    icon: null,
    path: "travel",
    customAccess: isBookTravelEnabled,
    children: [
      {
        id: "book-travel-link",
        name: "Book Travel",
        icon: null,
        path: "book-travel",
        authority: {
          roles: [RoleCode.SP, RoleCode.FM, RoleCode.travelArranger, RoleCode.traveler],
        },
      },
      {
        id: "guest-travelers-link",
        name: "Guest Travelers",
        icon: null,
        path: "guesttravelers",
        authority: {
          roles: [RoleCode.TM, RoleCode.travelArranger],
        },
        disableForFeatureFlags: [FeatureFlags.VIRTUAL_MULTI_CARD],
        enableForFeatureFlags: [FeatureFlags.TRAVEL_GUEST_TRAVELER],
      },
      {
        id: "guest-travelers-link",
        name: "Guests",
        icon: null,
        path: "guesttravelers",
        authority: {
          roles: [RoleCode.TM, RoleCode.travelArranger],
        },
        enableForFeatureFlags: [
          FeatureFlags.TRAVEL_GUEST_TRAVELER,
          FeatureFlags.VIRTUAL_MULTI_CARD,
        ],
      },
    ],
  },
  {
    id: "centeraccount-link",
    name: "Account",
    icon: null,
    path: "centeraccount",
    authority: {
      roles: [RoleCode.FM],
      permissions: [Permissions.account.read],
    },
    children: [
      {
        id: "centeraccount-summary-link",
        name: "Summary",
        icon: null,
        path: "summary",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.account.read],
        },
      },
      {
        id: "centeraccount-transactions-link",
        name: "Transactions",
        icon: null,
        path: "transactions",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.account.read],
        },
      },
      {
        id: "centeraccount-statements-link",
        name: "Statements",
        icon: null,
        path: "statements",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.account.read],
        },
      },
    ],
  },
  {
    id: "administration-link",
    name: "Admin",
    icon: null,
    path: "admin",
    children: [
      {
        id: "administration-users-link",
        name: "Users",
        icon: null,
        path: "users",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.users.read],
        },
      },
      {
        id: "administration-costcenters-link",
        name: "Cost Centers",
        icon: null,
        path: "costcenters",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.costcenters.read],
        },
      },
      {
        id: "administration-expensetypes-link",
        name: "Expense Types",
        icon: null,
        path: "expensetypes",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.expensetypes.read],
        },
      },
      {
        id: "administration-generalledger-link",
        name: "GL Accounts",
        icon: null,
        path: "glaccounts",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.generalledger.read],
        },
      },
      {
        id: "administration-expenseforms-link",
        name: "Expense Forms",
        icon: null,
        path: "expenseforms",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.forms.read],
        },
      },
      {
        id: "administration-expensefields-link",
        name: "Expense Fields",
        icon: null,
        path: "expensefields",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.fields.read],
        },
      },
      {
        id: "administration-integrations-link",
        name: "Integrations",
        icon: null,
        path: "integrations",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.integrations.admin],
        },
      },
      {
        id: "hris",
        name: "HR Connect",
        icon: null,
        path: "hrconnect",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.hrc.admin],
        },
        enableForFeatureFlags: [featureFlagsRecord.releaseHrConnect],
      },
      {
        id: "administration-rules-customapproval-link",
        name: "Approval Rules",
        icon: null,
        path: "rules/customapprovals",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.rules.read],
        },
      },
      {
        id: "administration-sftp-link",
        name: "SFTP",
        icon: null,
        path: "sftp",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.sftp.admin],
        },
      },
      {
        id: "administration-reimbursements-link",
        name: "Reimbursements",
        icon: null,
        path: "reimbursements",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.reimbursements.read],
        },
        enableForFeatureFlags: [FeatureFlags.REIMBURSEMENTS],
        children: [
          {
            id: "administration-reimbursements-policy-link",
            name: "Policy",
            icon: null,
            path: "policy",
            authority: {
              roles: [RoleCode.FM],
              permissions: [Permissions.reimbursements.read],
            },
          },
          {
            id: "administration-reimbursements-transfers-link",
            name: "Transfers",
            icon: null,
            path: "transfers",
            authority: {
              roles: [RoleCode.FM],
              permissions: [Permissions.reimbursements.read],
            },
          },
        ],
      },
      {
        id: "administration-notifications-link",
        name: "Notifications",
        icon: null,
        path: "notifications",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.notifications.read],
        },
      },
      {
        id: "administration-travel-link",
        name: "Travel",
        path: "travel",
        icon: null,
        authority: {
          roles: [RoleCode.FM, RoleCode.TM],
          permissions: [Permissions.travel.read],
        },
        isSideBar: true,
        children: [
          {
            id: "administration-travel-details-link",
            name: "Travel Details",
            icon: null,
            path: "traveldetails",
            authority: {
              roles: [RoleCode.FM, RoleCode.TM],
              permissions: [Permissions.travel.read],
            },
            enableForFeatureFlags: [FeatureFlags.TRAVEL_DETAILS],
          },
          {
            id: "administration-travel-policy-link",
            name: "Travel Policy",
            icon: null,
            path: "travelpolicy",
            authority: {
              roles: [RoleCode.TM],
            },
            enableForFeatureFlags: [FeatureFlags.TRAVEL_POLICY],
          },
          {
            id: "administration-traveler-profiles-link",
            name: "Traveler Profiles",
            icon: null,
            path: "travelerprofiles",
            authority: {
              roles: [RoleCode.TM],
            },
            enableForFeatureFlags: [FeatureFlags.TRAVELER_PROFILES],
          },
          {
            id: "administration-triptypes-link",
            name: "Trip Types",
            icon: null,
            path: "triptypes",
            authority: {
              roles: [RoleCode.TM],
            },
            enableForFeatureFlags: [FeatureFlags.DEPRECATED],
          },
        ],
      },
      {
        id: "administration-export-configuration-link",
        name: "Export Configuration",
        icon: null,
        path: "exportconfiguration",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.exports.read],
        },
        enableForFeatureFlags: [FeatureFlags.EXPORT_CONFIGURATION],
      },
      {
        id: "administration-login-sso-link",
        name: "Login/SSO",
        icon: null,
        path: "loginsso",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.sso.admin],
        },
      },
      {
        id: "cards-link",
        name: "Cards",
        icon: null,
        path: "cards",
        disableForFeatureFlags: [featureFlagsRecord.releaseAdvancedCardControls],
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.cards.read],
        },
      },
      {
        id: "cards-link-advanced",
        name: "Cards",
        icon: null,
        path: "",
        enableForFeatureFlags: [featureFlagsRecord.releaseAdvancedCardControls],
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.cards.read],
        },
        children: [
          {
            id: "administration-cards-link",
            name: "Cards",
            icon: null,
            path: "cards",
            authority: {
              roles: [RoleCode.FM],
              permissions: [Permissions.cards.read],
            },
          },
          {
            id: "administration-card-templates-link",
            name: "Card Templates",
            icon: null,
            path: "cardtemplates",
            authority: {
              roles: [RoleCode.FM],
              permissions: [Permissions.cards.edit],
            },
          },
        ],
      },
      ...(isThemeConfigBlockListSubDomain()
        ? []
        : [
            {
              id: "administration-theme",
              name: "Theme",
              icon: null,
              path: "theme",
              authority: {
                roles: [RoleCode.FM],
              },
              enableForFeatureFlags: [FeatureFlags.THEME_CONFIG],
            },
          ]),
      {
        id: "entitlements-link",
        name: "Roles & Permissions",
        icon: null,
        path: "entitlements",
        authority: {
          roles: [RoleCode.FM],
          permissions: [Permissions.entitlements.read],
        },
        enableForFeatureFlags: [FeatureFlags.ENTITLEMENTS],
      },
    ],
  },
];

/* eslint no-useless-escape:0 */
const reg =
  /(((^https?:(?:\/\/)?)(?:[-;:&=\+\$,\w]+@)?[A-Za-z0-9.-]+(?::\d+)?|(?:www.|[-;:&=\+\$,\w]+@)[A-Za-z0-9.-]+)((?:\/[\+~%\/.\w-_]*)?\??(?:[-\+=&;%@.\w_]*)#?(?:[\w]*))?)$/;
const isUrl = (path) => reg.test(path);

function formatter(data, parentPath = "/", parentAuthority) {
  return data.map((item) => {
    let { path } = item;
    if (!isUrl(path)) {
      path = parentPath + item.path;
    }
    const result = {
      ...item,
      path,
      authority: item.authority || parentAuthority,
    };
    if (item.children) {
      result.children = formatter(item.children, `${parentPath}${item.path}/`, item.authority).sort(
        (a, b) => {
          if (typeof a.name === "string" && typeof b.name === "string") {
            return a.name.localeCompare(b.name);
          }

          return 0;
        },
      );
    }
    return result;
  });
}

/**
 * Orders the menu data based on order argument
 * @param {OrderedMenuLink[]} [order] - ordered list of nav-link paths
 * @param {object} [authUser] - current user needed to check access
 * @returns {*[]} - ordered menuData
 */
const orderMenuData = (order, authUser) => {
  if (!order || !authUser) return menuData;
  const filteredMenu = menuData
    .filter((menuItem) => !menuItem.customAccess || menuItem.customAccess(authUser))
    .map((menuItem) => (menuItem.customize ? menuItem.customize(authUser, menuItem) : menuItem));

  return order
    .map(({ name, path, target, type }) => {
      if (type === "INTERNAL") {
        return filteredMenu.find((item) => item.path === path);
      }

      return {
        id: path,
        name,
        icon: null,
        path,
        target: target === "BLANK" ? "_blank" : "_self",
      };
    })
    .filter(Boolean);
};

/**
 * Builds the orderable nav menu list
 * @param {OrderedMenuLink[]} [order] - ordered list of nav-link paths
 * @param {object} [authUser] - current user needed to check access
 * @returns {*[]} - formatted nav menu items
 */
export const getMenuDataWithChildren = (order, authUser) =>
  formatter(orderMenuData(order, authUser));

const isBookLinkEnabledByTraveler = (authUser) => {
  const flags = [FeatureFlags.TRAVELER];

  return (
    isEntitled(authUser, {
      roles: [RoleCode.TM, RoleCode.travelArranger, RoleCode.traveler],
    }) && userHasFeatures(authUser.toggles, flags)
  );
};

const isGuestTravelerWithSpotnanaAccess = (authUser) =>
  isEntitled(authUser, {
    roles: [RoleCode.guestTraveler],
  }) && authUser?.integrationInfo?.spotnana?.persona === "EMPLOYEE";

function isBookTravelEnabled(authUser) {
  const hasSSOLink = !!authUser.organization?.partnerFields?.spotnana?.ssoLink;
  if (!hasSSOLink) {
    return hasSSOLink;
  }
  const hasAccess =
    isBookLinkEnabledByTraveler(authUser) || isGuestTravelerWithSpotnanaAccess(authUser);
  return hasSSOLink && hasAccess;
}

function hasAccessToGuestTraveler(authUser) {
  return (
    isEntitled(authUser, {
      roles: [RoleCode.FM],
    }) && userHasFeatures(authUser.toggles, [FeatureFlags.TRAVEL_GUEST_TRAVELER])
  );
}

function isUserExpenseApprover(authUser) {
  return isEntitled(authUser, {
    roles: [RoleCode.FM, RoleCode.EA],
  });
}

export function isSpendCardsEnabled(authUser, delegateUser) {
  if (!userHasFeatures(authUser.toggles, [FeatureFlags.VIRTUAL_MULTI_CARD])) {
    return false;
  }

  const isSpender = isEntitled(authUser, {
    roles: [RoleCode.SP],
  });

  if (!isSpender) {
    return false;
  }

  const delegateOf = authUser.delegateOf ?? [];
  if (delegateOf.length === 0 || !delegateUser) {
    return true;
  }

  return delegateOf.every((user) => delegateUser.ID !== user.ID);
}
