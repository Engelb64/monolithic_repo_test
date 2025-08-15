import { PermissionGroups, Permissions, type Permission } from "@core/access-checker";
import { MAX_CONSTRAINT_ITEMS } from "@core/entitlements-sdk";
import { Text } from "@core/ui";

import FeatureFlags from "../../utils/featureFlags";
import {
  ADMIN_PERMISSION_NAME,
  CAN_EDIT_PERMISSION_NAME,
  CAN_VIEW_PERMISSION_NAME,
  NO_ACCESS_PERMISSION_NAME,
  VIRTUAL_PERMISSIONS,
} from "./constants";
import { SEARCH_COST_CENTERS } from "./queries";
import type {
  ConstraintConfigScopeOption,
  ConstraintType,
  LevelDropdownOption,
  RoleWizardConfig,
  SelectEntitiesConstraintOption,
} from "./types";

const noAccessOption: LevelDropdownOption = {
  ID: VIRTUAL_PERMISSIONS.noAccess,
  name: NO_ACCESS_PERMISSION_NAME,
};

const createCanViewOption = (ID: Permission): LevelDropdownOption => ({
  ID,
  name: CAN_VIEW_PERMISSION_NAME,
});

const createCanEditOption = (ID: Permission): LevelDropdownOption => ({
  ID,
  name: CAN_EDIT_PERMISSION_NAME,
});

const createAdminOption = (ID: Permission): LevelDropdownOption => ({
  ID,
  name: ADMIN_PERMISSION_NAME,
});

export const selectCostCentersOption: ConstraintConfigScopeOption = {
  type: "cost-center",
  kind: "select",
  name: "select cost centers",
  dropdown: {
    optionKey: "ID",
    optionValue: "name",
    notFoundContent: "No cost centers found",
    queryDataField: "searchCostCenters",
    serverSearchKey: "search",
    placeholder: "select cost centers",
    query: SEARCH_COST_CENTERS,
  },
  errors: {
    atLeastOne: "Please select a cost center",
    maxItems: `You can select up to ${MAX_CONSTRAINT_ITEMS} cost centers`,
  },
};

const costCenterConstraintOptions: ConstraintConfigScopeOption[] = [
  { type: "cost-center", kind: "all", name: "all cost centers" },
  selectCostCentersOption,
];

export const selectEntitiesOptions: SelectEntitiesConstraintOption<ConstraintType>[] = [
  selectCostCentersOption,
];

export const roleWizardConfig: RoleWizardConfig = {
  "expense-hub-tab": {
    title: "Expense Hub",
    sections: {
      "expense-hub-section": {
        permissionGroups: {
          [PermissionGroups.expenses]: {
            kind: "level",
            title: "Expense Hub and expense details",
            description: {
              [Permissions.expenses.read]: "User has a read-only view of Expense Hub.",
              [Permissions.expenses.edit]:
                "User can make changes, approve, deny and send back expenses.",
              [Permissions.expenses.admin]: (
                <>
                  User can make changes, approve, deny and send back expenses{" "}
                  <span className="font-semibold">for all cost centers</span>.
                </>
              ),
            },
            levelDropdown: {
              options: [
                noAccessOption,
                createCanViewOption(Permissions.expenses.read),
                createCanEditOption(Permissions.expenses.edit),
                createAdminOption(Permissions.expenses.admin),
              ],
            },
            constraint: {
              title: "Expense Hub permissions allowed for",
              scopeOptions: costCenterConstraintOptions,
            },
          },
        },
      },
      "expense-hub-exports-section": {
        permissionGroups: {
          [PermissionGroups.expensehubreports]: {
            kind: "action-group",
            title: "Expense Hub data exports",
            actions: [
              {
                key: Permissions.expensehubreports.action.export,
                title: "Export reports from Expense Hub",
              },
              {
                key: Permissions.expensehubreports.action.erpsync,
                title: "Sync the Expense Hub with ERP",
              },
            ],
          },
        },
      },
    },
  },
  "account-tab": {
    title: "Account",
    sections: {
      "account-section": {
        permissionGroups: {
          [PermissionGroups.account]: {
            kind: "level",
            title: "Account information",
            levelDropdown: {
              options: [noAccessOption, createCanViewOption(Permissions.account.read)],
            },
          },
        },
      },
    },
  },
  "general-admin-tab": {
    title: "General Admin",
    sections: {
      "general-section": {
        title: "General Admin",
        description: (
          <Text variant="medium">
            Users with <span className="font-semibold">Admin</span> permissions for a page can
            select from all users in dropdowns where they appear, except on the{" "}
            <span className="font-semibold">Users</span> and{" "}
            <span className="font-semibold">Cards</span> pages, where visibility is restricted based
            on permissions.
          </Text>
        ),
        permissionGroups: {
          [PermissionGroups.rules]: {
            kind: "level",
            title: "Approval Rules",
            levelDropdown: {
              options: [
                noAccessOption,
                createCanViewOption(Permissions.rules.read),
                createAdminOption(Permissions.rules.admin),
              ],
            },
          },
          [PermissionGroups.costcenters]: {
            kind: "level",
            title: "Cost Centers",
            levelDropdown: {
              options: [
                noAccessOption,
                createCanViewOption(Permissions.costcenters.read),
                createAdminOption(Permissions.costcenters.admin),
              ],
            },
          },
          [PermissionGroups.fields]: {
            kind: "level",
            title: "Expense Fields",
            levelDropdown: {
              options: [
                noAccessOption,
                createCanViewOption(Permissions.fields.read),
                createAdminOption(Permissions.fields.admin),
              ],
            },
          },
          [PermissionGroups.forms]: {
            kind: "level",
            title: "Expense Forms",
            levelDropdown: {
              options: [
                noAccessOption,
                createCanViewOption(Permissions.forms.read),
                createAdminOption(Permissions.forms.admin),
              ],
            },
          },
          [PermissionGroups.expensetypes]: {
            kind: "level",
            title: "Expense Types",
            levelDropdown: {
              options: [
                noAccessOption,
                createCanViewOption(Permissions.expensetypes.read),
                createAdminOption(Permissions.expensetypes.admin),
              ],
            },
          },
          [PermissionGroups.exports]: {
            kind: "level",
            title: "Export Configuration",
            levelDropdown: {
              options: [
                noAccessOption,
                createCanViewOption(Permissions.exports.read),
                createAdminOption(Permissions.exports.admin),
              ],
            },
          },
          [PermissionGroups.generalledger]: {
            kind: "level",
            title: "GL Accounts",
            levelDropdown: {
              options: [
                noAccessOption,
                createCanViewOption(Permissions.generalledger.read),
                createAdminOption(Permissions.generalledger.admin),
              ],
            },
          },
          [PermissionGroups.notifications]: {
            kind: "level",
            title: "Notifications",
            levelDropdown: {
              options: [
                noAccessOption,
                createCanViewOption(Permissions.notifications.read),
                createAdminOption(Permissions.notifications.admin),
              ],
            },
          },
          [PermissionGroups.reimbursements]: {
            kind: "level",
            title: "Reimbursements",
            levelDropdown: {
              options: [
                noAccessOption,
                createCanViewOption(Permissions.reimbursements.read),
                createAdminOption(Permissions.reimbursements.admin),
              ],
            },
          },
          [PermissionGroups.entitlements]: {
            kind: "level",
            title: "Roles and Permissions",
            levelDropdown: {
              options: [
                noAccessOption,
                createCanViewOption(Permissions.entitlements.read),
                createAdminOption(Permissions.entitlements.admin),
              ],
            },
          },
          [PermissionGroups.travel]: {
            kind: "level",
            title: "Travel Details",
            requiredFeatureFlags: [FeatureFlags.TRAVEL_DETAILS],
            levelDropdown: {
              options: [
                noAccessOption,
                createCanViewOption(Permissions.travel.read),
                createAdminOption(Permissions.travel.admin),
              ],
            },
          },
        },
      },
      "users-section": {
        title: "Users",
        permissionGroups: {
          [PermissionGroups.users]: {
            kind: "level",
            title: "Users",
            levelDropdown: {
              options: [
                noAccessOption,
                createCanViewOption(Permissions.users.read),
                createCanEditOption(Permissions.users.edit),
                createAdminOption(Permissions.users.admin),
              ],
            },
            description: {
              [Permissions.users.admin]: (
                <>
                  User can make changes to all users{" "}
                  <span className="font-semibold">for all cost centers</span>.
                </>
              ),
            },
            constraint: {
              title: "User permissions allowed for",
              scopeOptions: costCenterConstraintOptions,
            },
          },
        },
      },
      "cards-section": {
        title: "Cards",
        permissionGroups: {
          [PermissionGroups.cards]: {
            kind: "level",
            title: "Cards",
            levelDropdown: {
              options: [
                noAccessOption,
                createCanViewOption(Permissions.cards.read),
                createCanEditOption(Permissions.cards.edit),
                createAdminOption(Permissions.cards.admin),
              ],
            },
            description: {
              [Permissions.cards.admin]: (
                <>
                  User has the following permissions{" "}
                  <span className="font-semibold">for all cost centers</span>.
                </>
              ),
            },
            constraint: {
              title: "Card permissions allowed for",
              scopeOptions: costCenterConstraintOptions,
            },
            actions: [
              {
                key: Permissions.cards.action.issue,
                title: "Can issue cards and approve card requests",
              },
              { key: Permissions.cards.action.lock, title: "Can lock cards" },
              { key: Permissions.cards.action.replace, title: "Can replace cards" },
              { key: Permissions.cards.action.close, title: "Can close cards" },
              { key: Permissions.cards.action.limits, title: "Can adjust card limits" },
            ],
          },
        },
      },
    },
  },
  "integrations-tab": {
    title: "Integrations",
    sections: {
      "integrations-section": {
        permissionGroups: {
          [PermissionGroups.hrc]: {
            kind: "level",
            title: "HR Connect",
            levelDropdown: {
              options: [noAccessOption, createAdminOption(Permissions.hrc.admin)],
            },
          },
          [PermissionGroups.integrations]: {
            kind: "level",
            title: "Integrations",
            levelDropdown: {
              options: [noAccessOption, createAdminOption(Permissions.integrations.admin)],
            },
          },
          [PermissionGroups.sso]: {
            kind: "level",
            title: "Login/SSO",
            levelDropdown: {
              options: [noAccessOption, createAdminOption(Permissions.sso.admin)],
            },
          },
          [PermissionGroups.sftp]: {
            kind: "level",
            title: "SFTP",
            levelDropdown: {
              options: [noAccessOption, createAdminOption(Permissions.sftp.admin)],
            },
          },
        },
      },
    },
  },
};

export const permissionGroupConfigMap = new Map(
  Object.values(roleWizardConfig)
    .flatMap((tab) => Object.values(tab.sections))
    .flatMap((section) => Object.entries(section.permissionGroups)),
);
