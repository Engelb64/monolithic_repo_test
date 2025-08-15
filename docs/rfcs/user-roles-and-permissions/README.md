# User Roles & Permissions

# Request for Comments (RFC): Enhanced Roles and Permissions System in Center Application

PRD - [User Roles & Permissions PRD](https://centerid.atlassian.net/wiki/spaces/PM/pages/419430401/User+Roles+Permissions+Custom+Roles+-+PRD)

## Table of Contents

- [User Roles \& Permissions](#user-roles--permissions)
- [Request for Comments (RFC): Enhanced Roles and Permissions System in Center Application](#request-for-comments-rfc-enhanced-roles-and-permissions-system-in-center-application)
  - [Table of Contents](#table-of-contents)
  - [Summary](#summary)
  - [Background](#background)
    - [Customer Feedback](#customer-feedback)
    - [Key Customer Needs](#key-customer-needs)
  - [Goals](#goals)
    - [1. New Role Types](#1-new-role-types)
    - [2. Customizable Permissions](#2-customizable-permissions)
    - [3. Federated Controls by Cost Center or other entity types in future](#3-federated-controls-by-cost-center-or-other-entity-types-in-future)
    - [4. Custom Role Creation and Assignment](#4-custom-role-creation-and-assignment)
  - [Technical Specifications](#technical-specifications)
    - [UI Framework](#ui-framework)
      - [Requirements](#requirements)
      - [Questions](#questions)
      - [Chosen implementation](#chosen-implementation)
      - [Populating Role Permissions Screen(s)](#populating-role-permissions-screens)
    - [Role Assignment UI](#role-assignment-ui)
      - [Data fetching](#data-fetching)
      - [Concerns](#concerns)
    - [Tooling](#tooling)
      - [Homegrown Solution](#homegrown-solution)
        - [Proposal for homegrown solution](#proposal-for-homegrown-solution)
        - [Permission List Structure](#permission-list-structure)
          - [Usage](#usage)
      - [Frontegg](#frontegg)
        - [Entitlements agent and SDKs](#entitlements-agent-and-sdks)
        - [Frontend integration](#frontend-integration)
        - [API route protection](#api-route-protection)
        - [Entity-level constraints](#entity-level-constraints)
        - [Accessing another user's roles as admin](#accessing-another-users-roles-as-admin)
        - [Other notes](#other-notes)
      - [New permissions](#new-permissions)
        - [Expense hub (expenses):](#expense-hub-expenses)
        - [Approval Rules (policies):](#approval-rules-policies)
        - [Cost Center (costcenters):](#cost-center-costcenters)
        - [Expense Forms (forms):](#expense-forms-forms)
        - [Expense Fields (forms):](#expense-fields-forms)
        - [Expense Types (expenses):](#expense-types-expenses)
        - [GL Accounts (generalledger):](#gl-accounts-generalledger)
        - [Notifications (notifications):](#notifications-notifications)
        - [Roles and Permissions (access):](#roles-and-permissions-access)
        - [Users (users):](#users-users)
        - [Cards (cards):](#cards-cards)
        - [Export Configuration:](#export-configuration)
        - [Reimbursements:](#reimbursements)
        - [Travel Details:](#travel-details)
        - [Integrations:](#integrations)
        - [Login / SSO:](#login--sso)
        - [SFTP:](#sftp)
        - [HR Connect: (add to integrations section?)](#hr-connect-add-to-integrations-section)
        - [API route protection](#api-route-protection-1)
        - [Lambda integration](#lambda-integration)
        - [Frontend integration](#frontend-integration-1)
        - [Entity-level constraints](#entity-level-constraints-1)
          - [Relation to UI](#relation-to-ui)
          - [Cards cost centers constraint](#cards-cost-centers-constraint)
          - [Users cost centers constraint](#users-cost-centers-constraint)
          - [Expenses cost centers constraint](#expenses-cost-centers-constraint)
        - [Accessing another user's roles as admin](#accessing-another-users-roles-as-admin-1)
        - [Tracking Role User Count](#tracking-role-user-count)
          - [Requirement](#requirement)
          - [Database schema](#database-schema)
          - [Sync Process](#sync-process)
          - [Access Patterns](#access-patterns)
        - [Expense Hub Approvals](#expense-hub-approvals)
      - [Pre-Canned Roles](#pre-canned-roles)
        - [System level roles approach](#system-level-roles-approach)
        - [Org level roles approach](#org-level-roles-approach)
  - [Metrics for Success](#metrics-for-success)
    - [Business Level](#business-level)
    - [Feature Level](#feature-level)
  - [Open Questions](#open-questions)
  - [Conclusion](#conclusion)
- [Additional Technical Information](#additional-technical-information)
  - [Current Roles](#current-roles)
    - [Usage summary](#usage-summary)
      - [CR (root user) -- 7 matches on prod](#cr-root-user----7-matches-on-prod)
      - [CS (customer service) -- 0 matches on prod](#cs-customer-service----0-matches-on-prod)
      - [AU (???) -- 1 match on prod](#au-----1-match-on-prod)
      - [OA (company admin) -- 0 matches on prod](#oa-company-admin----0-matches-on-prod)
      - [FM (finance manager) -- 15133 matches on prod](#fm-finance-manager----15133-matches-on-prod)
      - [EA (expense approver) -- 27991 matches on prod](#ea-expense-approver----27991-matches-on-prod)
      - [BM (budget manager) -- 0 matches on prod](#bm-budget-manager----0-matches-on-prod)
      - [BV (budget viewer) -- 0 matches on prod](#bv-budget-viewer----0-matches-on-prod)
      - [expenseDelegate (expense delegate) -- 8533 matches on prod](#expensedelegate-expense-delegate----8533-matches-on-prod)
      - [insightsViewer (insights viewer) -- 6767 matches on prod](#insightsviewer-insights-viewer----6767-matches-on-prod)
      - [travelManager (travel manager) -- 888 matches on prod](#travelmanager-travel-manager----888-matches-on-prod)
      - [travelArranger (travel arranger) -- 364 matches on prod](#travelarranger-travel-arranger----364-matches-on-prod)
      - [traveler (traveler) -- 14281 matches on prod](#traveler-traveler----14281-matches-on-prod)
      - [SP (spender) -- 170464 matches on prod](#sp-spender----170464-matches-on-prod)
      - [guestTraveler (guest traveler) -- 312 matches on prod](#guesttraveler-guest-traveler----312-matches-on-prod)
      - [CZ (churn zero admin) -- 3 matches on prod](#cz-churn-zero-admin----3-matches-on-prod)
  - [Related Links](#related-links)

## Summary

This RFC proposes the enhancement of the roles and permissions system in the Center application to address the needs of mid-market and up-market customers. Currently, a single Finance Manager (FM) role with broad access is insufficient for larger organizations, which require role-based access control (RBAC) to maintain segregation of duties. This proposal outlines the creation of additional roles with customizable permissions to meet the administrative, compliance, and functional needs of diverse users.

## Background

Center’s current roles and permissions system is limited to a single, predefined Finance Manager role, which grants extensive permissions across the application. This setup is suitable for smaller organizations (1-499 employees) but fails to meet the complex access needs of mid-market (500-999) and up-market (1,000+) customers. These organizations often require separate roles with distinct permissions, as indicated by customer feedback and feature requests. The inability to customize access limits our product’s scalability and relevance to larger organizations.

### Customer Feedback

- Wildman Business Group: Requires separate access for accounting and card issuance.

- Grameen America: Needs a travel manager role to handle reimbursements and virtual card usage.

- Lucent and Astenjohnson: Require view-only access for auditors and a reporting role with limited transaction visibility.

### Key Customer Needs

- Role Segregation: Separate roles for finance, travel, and audit functions.
- Granular Permissions: Ability to customize permissions for specific roles, avoiding excessive access.
- Role-Specific Reporting: Different levels of access to reports and data exports tailored to accounting, auditing, and management needs.

## Goals

- Administrative Robustness: Enhance the system to allow fine-grained access control.
- Configurability: Provide flexible options for role creation and permissions to support diverse customer use cases.
- Scalability: Enable Center to support larger organizations with complex access requirements, driving up-market growth and increasing customer satisfaction.
  Proposal

### 1. New Role Types

Introduce additional predefined roles to address specific use cases, each with a tailored set of permissions.

- Finance Manager (FM): Admin with broad access, but with customization options.
- Travel Manager: Strategic oversight of travel policies, card issuance for travelers.
- Travel Arranger: Operational management of travel logistics and expense accuracy.
- Bookkeeper: View and report-only access to financial data, suitable for accounting and finance.
- Auditor: View-only access for internal and external auditing purposes.
- Card Manager: Manages card issuance, limits, and approvals, particularly valuable for departments or cost centers.
- IT: Configures system integrations, user access, and SSO settings.
- Member Manager: Manages members' access and permissions within user groups.

### 2. Customizable Permissions

Introduce a system for creating custom roles with permissions based on organizational needs. Key permissions will be configurable at a granular level, including:

- Expense Hub: View, export, or edit.
- User Management: View or edit roles, including adding and removing users.
- Approval Rules: Ability to set approval workflows without full admin access.
- Reporting and Data Export: Read-only access for auditors or bookkeepers.
- Card Management: Permissions to issue and limit cards by cost center or user group.

### 3. Federated Controls by Cost Center or other entity types in future

Provide the option to delegate permissions based on cost centers or other entity types in future (e.g., User Groups), allowing greater control and flexibility, particularly useful for organizations with multiple departments or decentralized operations.

### 4. Custom Role Creation and Assignment

Enable organizations to create new custom roles if the predefined roles do not meet their needs. Custom roles will allow:

- Assigning specific permissions on a per-page, per-function basis, or per entity basis.
- Controlling access by department, cost center, or project, supporting decentralized teams.

## Technical Specifications

### UI Framework

We want to create a pattern in the UI for adding permission checks to relevant/future components

The link below for react-permission-role shows a possible tool we could use or mimic to meet these requirements

[react permission role](https://www.npmjs.com/package/react-permission-role)

#### Requirements

1. Easily wrap existing components to be authorized
2. Provide means to read user roles and determine if current component/ui element should show/hide/enable/disable (read, write)
   1. read = show/disable
   2. write = show/enable
   3. none = hide

#### Questions

1. How to put these checks behind flag? lots of feature flag checks if we do this everywhere
   1. Can we check feature flag in the base and always send authorized if flag is not there?
      1. `ANSWER`: handled in implementation below where we account for previous roles and new implementation of roles/permissions
2. Do we have a card tile view vs table view currently for Roles page? Is this a new component(s)?
   1. `ANSWER`: use ant table for table view, but may need to create "Card Table" for cards with search/pagination
3. How do we determine if "New Role (2+n)" name is taken? Do we need to check for duplicate name every time someone types?
   1. Do we need to save the name as part of a gsi or pk/sk? to avoid scan
   2. Can't really do with data in the ui since it will be paginated
   3. `ANSWER`: add index to dynamo with name that we can easily check against
4. Do we need to consider feature toggles? Do we add feature toggles as something to be authorized? Is this possible in react-permission-role?
   1. Would need to be able to call launch darkly in authorization code and see if flag is matching value of "permission" value passed in
   2. `ANSWER`: no, we will keep feature flag checks separate from roles/permission checks

#### Chosen implementation

We've decided to go with a function that could work with both pre-defined roles such as FM, EA, etc. and permissions over `react-permission-role` library
as it would be easier to adjust code that uses `isUserInRole` function to use the new function.

```typescript
type RoleEntitlement = {
  kind: "role";
  code: string;
};

type PermissionEntitlement = {
  kind: "permission";
  code: string;
};

type Entitlement = RoleEntitlement | PermissionEntitlement;

const createRole = (code: string): RoleEntitlement => ({
  kind: "role",
  code,
});

const createPermission = (code: string): PermissionEntitlement => ({
  kind: "permission",
  code,
});

// Example pre-defined known roles
const ROLES = {
  SP: createRole("SP"),
  FM: createRole("FM"),
  ED: createRole("expenseDelegate"),
};

// Example permissions
const PERMISSIONS = {
  CARD: {
    READ: createPermission("card.read"),
    ADMIN: createPermission("card.admin"),
    EDIT: {
      LOCK: createPermission("card.edit.lock"),
      CLOSE: createPermission("card.edit.close"),
    },
  },
};

// Helper functions
const isEntitledTo = (entitlement: Entitlement, user: User) => {
  switch (entitlement.kind) {
    case "role":
      return user.roles.includes(entitlement.code);
    case "permission":
      return user.permissions.includes(entitlement.code);
    default:
      return false;
  }
};

const isEntitledToAny = (entitlements: Entitlement[], user: IAuthUser) => {
  return entitlements.some((entitlement) => isEntitledTo(entitlement, user));
};

const isEntitledToAll = (entitlements: Entitlement[], user: IAuthUser) => {
  return entitlements.every((entitlement) => isEntitledTo(entitlement, user));
};

// Usage in menuData
const menuData = [
  {
    id: "spend-expenses-link",
    name: "Expenses",
    icon: null,
    path: "expenses",
    authority: [ROLES.SP],
  },
  {
    id: "cards-link",
    name: "Cards",
    icon: null,
    path: "cards",
    authority: [PERMISSIONS.CARD.READ],
  },
];

// Hooks to use in components
const useIsEntitledTo = (entitlement: Entitlement) => {
  const user = useContext<IAuthUser>(AuthUserContext);

  return useMemo(() => isEntitledTo(entitlement, user), [entitlement, user]);
};

const useIsEntitledToAny = (entitlements: Entitlement[]) => {
  const user = useContext<IAuthUser>(AuthUserContext);

  return useMemo(() => isEntitledToAny(entitlements, user), [entitlements, user]);
};

const useIsEntitledToAll = (entitlements: Entitlement[]) => {
  const user = useContext<IAuthUser>(AuthUserContext);

  return useMemo(() => isEntitledToAll(entitlements, user), [entitlements, user]);
};
```

#### Populating Role Permissions Screen(s)

Create list of permission categories in UI code that can also be used to map category name -> permissions

- also need to dictate access dropdown options for category (or only dictate when they differ from norm of `no access, view, admin` such as cards which as `edit`)

for example: `Cost Centers` -> costcenters.admin

When creating a new role, list of categories is displayed by the UI and when category section expanded, use action enum to populate options

When role is fetched (on edit), permission list is parsed (mentioned in section below on permission structure) and category dropdown is populated based on actions returned by db

### Role Assignment UI

User Create/Edit/View pages use dynamic forms mechanism, so we either have to use this mechanism for new Roles and
Permissions section as well, or bake in that section in the web app.

Dynamic forms mechanism uses a set of common components that are used based on form configuration in
`apps/rte-gateway/utils/mocks.js`. However, in the Roles and Permissions section there are custom things that are not
supported by these common components:

- Section link on the far right of the section name
- Subsections with a different css (General and Travel subsection names)
- Role multi-select that has a pre-selected non-removable item (Spender) with a tooltip on hover that does not appear in
  the list of available option items
- Role multi-select options with a description (custom roles with a `CUSTOM` label right next the the role name)
- Role multi-select having cap icon on the far right indicating whether it's open of closed
- Checkboxes with descriptions (in Travel subsection)

Implementing all of that through dynamic forms may be time consuming because dynamic forms has horrible developer
experience, especially around different UI based on feature flags. We might want to consider implementing the new Roles
and Permissions section without dynamic forms at all, or with minimal usage (for the overall section positioning withing
the form). The benefits of that would be:

- less networking between web app and appsync
- instant section evaluation resulting in instant field visibility changes instead of waiting for the response from
  appsync's form evaluation
- more readability thanks to form being in typesafe typescript code instead of non-typesafe json in appsync
- easier and more readable feature flag management

`Final Decision`:

- decided to use baked in approach where we have type safety
- using dynamic forms at a minimum
  - declare new section in dynamic form but handle the rest on the frontend

#### Data fetching

To be able to select roles on User Create/Edit page or to view selected roles on User View page we need to fetch roles
from the backend since user record would only have role IDs and we need to display their names.

We could either fetch all the roles during page initialization, or we could fetch roles from user record by their IDs on
the page initialization and when a dropdown is opened/search/scroll happens we could perform a call to the backend to
get paginated response like Cost Centers dropdown in User Create/Edit page does.

#### Concerns

- Travel subsection mentions guests. This is not globally enabled feature, what do we do about this?
  - `ANSWER`: separate text needed when guest traveler enabled
  - `ANSWER`: travel subsection not visible when travel flags not enabled
- `Give user access to insights for all cost centers` might not work as products and/or customers expect. Currently,
  checking that box simply selected all currently available cost centers. Meaning:
  1. any new cost centers are not automatically added to the person's list of insights cost centers
  2. any deactivated cost centers are not removed from the person's list of insights cost centers
     Is it okay to leave things as is for insights viewer?
  - `ANSWER`: leave as is

### Tooling

We can implement user roles and permissions either through leveraging Frontegg's [entitlements](https://docs.frontegg.com/docs/entitlements) or by expanding our homegrown solution.

```
We will not be using Frontegg and going with the homegrown solution discussed below. You can view more about our Frontegg investigation [here](#frontegg)

Reasons to not use Frontegg:
- Entitlements Agent could become a performance bottleneck in our system.
- Frontegg does not support entity-level filtering out of the box.
- Implementing route protection with Frontegg could be a challenge due to the way our Authorizer is set up.
- Using Frontegg for Authorization is locking us into using Frontegg for Authentication, meaning orgs would have to be fully migrated from Cognito to Frontegg before being able to use the new roles and permissions system.
- Migrating existing role checks to Frontegg would be a significant effort, while homegrown solution would be an extension of the existing system.
```

#### Homegrown Solution

We could expand our current pre-defined roles and permissions system to support custom roles and permissions.
With this approach we won't be dependent on Auth Provider and as such, the feature could be released independently of Frontegg.

##### Proposal for homegrown solution

![Roles/Permissions Service (Access Patterns)](./images/rolespermissionsservice.png)

- no custom permissions - all permissions are SYSTEM pre-defined
- custom roles created with PK: orgId, SK: ROLE#roleId in Permissions table. custom role name should be unique for each org (to ensure name uniqueness we can create global or local secondary index for role name).
- each role has a list of permissions in it
- if no additional constraints (filters) added to the permission it means that user with that role can access all records of that type
- if constraints (filters) are added to a role, grouped by entity (cards, expenses, users, etc). we save it to `role.constraints` as `{ entity-name.access-level: constraintType }` (`{ expenses.read: “CC”}`)
- costcenters/userids goes to constraints dynamodb table with PK: orgId and SK: custom-role-id#entity-name#constraintsType and item id as unindexed field
- filter types are CC for costcenters so record would look like `{ PK: “org-uuid”, SK: “roleId1#expenses.read#CC”, item: “costcenter-uuid” }`
- `[entity].admin` permissions would allow all operations on corresponding service, like `{ PK: “SYSTEM, SK: “PERMISSION#expenses.admin”, method: “*”, paths: [“*”], … }`

authorizer extracts user then all roles and permissions for that user (already done). these permissions are used to create a policy for APIGW. also roles, permissions and constraints from `role.constraints` are added to ctx.user
service can get users permissions from ctx.user.permissions (if needed) and in cases, when constraints could be applied (view expenses in certain costcenters) service queries constraints table to get allowed costcenters. example:

user has two roles - ExpenseViewer1 (roleId1) and ExpenseViewer2 (roleId2), both with permission "expenses.read”. ExpenseViewer1 allows reading expenses form certain costcenters, ExpenseViewer2 allows reading expenses from another set of costcenters:

- `{ PK: orgId, SK: “roleId1#expenses.read#CC#cc-id-1-1”, item: "cc-id-1-1" }`
- `{ PK: orgId, SK: “roleId1#expenses.read#CC#cc-id-1-2”, item: "cc-id-1-2" }`
- `{ PK: orgId, SK: “roleId1#expenses.read#CC#cc-id-1-3”, item: "cc-id-1-3" }`
- `{ PK: orgId, SK: “roleId2#expenses.read#CC#cc-id-2-1”, item: "cc-id-2-1" }`
- `{ PK: orgId, SK: “roleId2#expenses.read#CC#cc-id-2-2”, item: "cc-id-2-2" }`

permission:

- `{ PK: “SYSTEM”, SK: “PERMISSION#expenses.read”, … }`

roles:

- `{ PK: orgId, SK: “ROLE#roleId1”, name: "EvpenseViewer1", permissions: [“expenses.read”, …], filters: { “expenses.read”: “CC” }}`
- `{ PK: orgId, SK: “ROLE#roleId2”, name: "EvpenseViewer2", permissions: [“expenses.read”, …], filters: { “expenses.read”: "CC" }}`

when expense service is invoked by this user, the service checks roles in ctx.user to see if any of those have constraints for permission required for invoked endpoint, then service gets a list of constraints from dynamodb. after that constraints are used to query expenses from mongodb

get permissions:
query Permissions table with `PK = “SYSTEM” AND begins_with(SK, “PERMISSION”)`

get roles:
query Permissions table with `PK = “{orgId}” AND begins_with(SK, “ROLE”)`
to display number of users for each role we can have frontend to send requests for `users` service to get users for each role in background.

create role:
check if role name is unique for that org and then put it into database

add permission to a role:
push permission name into `role.permissions` array
if constraints added: - add `role.constraints[permissionName] = constraintType` - create records in constraints table for each constraint item - `{ PK: orgId, SK: “roleId#entityName.accessLevel#type#itemId”, item: itemId }`

delete role:
check if there are users with that role, and if there are none - remove role record from database. if there are users return 400/409 asking to unassigned users first.
we need to prevent customers from accidentally removing roles that are in use

assign/unassign:

- update user, editing `roles` array
- create USER-ROLE record in Permissions table - `{ PK: orgId, SK: “USER-ROLE#roleId#userId", user: { id: userId, name: fullName }}`

get users for role:

- light (only ids and names) or count - query Permissions table for `USER-ROLE#$roleId` records.
- detailed - query UsersMapping table by orgId index and filter by roles.

authorizer (does that already):
query UsersMapping table to get user for ctx.user and list of roles to query next.
query Permissions table to get all roles for the user and define a list of unique permissions to query next.
query Permissions table again to get all permissions for given user
add that permissions and constraints information to ctx.user
use permissions path mapping to generate IAM policy for APIGW

##### Permission List Structure

The actions list will be saved in the code and each action chosen for role will be saved in permission list in db when role is created.

`{resourceType}.read` will be the view permission which will be stored alongside `{resourceType}.edit.{action}` actions

`{resourceType}.admin` will be the only thing stored for that type if admin is chosen. Admin encompasses all other actions for that resourceType

Actions

example:

Set[
cards.read
cards.admin
cards.edit.lock
cards.edit.issue
cards.edit.close
]

###### Usage

We can create object from list of permissions when they are retrieved from database that allow for quick lookup/parsing of retrieved list.

parsed object for the UI might look like:

{
cards: { read: true, edit: ["issue"], admin: false }
}

In the UI, we need to parse the list to determine which selection was chosen in the access dropdown on the role.

Per resource-type:

no access: no permissions starts with `cards`
view only: `.read` is only permission
edit: any with `.edit`
admin: is `.admin` OR `.admin` in selected permissions (actions)

#### Frontegg

Frontegg allows us to use Role-Based Access Control (RBAC) by managing roles and permissions through their platform.
They support both system level roles which we need for such non-modifiable roles as Admin and Spender, and [organization level roles](https://docs.frontegg.com/docs/custom-roles) which we can use as custom roles in our system.

##### Entitlements agent and SDKs

Both react and nodejs Frontegg SDKs provide a way to evaluate whether the user has access to a resource (API route/feature) via `isEntitledTo` [query](https://docs.frontegg.com/docs/entitlements-agent-with-nodejs).  
Entitlements functionality, however, depends on something called [Entitlements Agent](https://docs.frontegg.com/docs/configuration) which is a docker microservice that we need to deploy and maintain ourselves.
This could potentially become a bottleneck in our system.

##### Frontend integration

We are already integrated with Frontegg on frontend, so utilizing entitlements would need some configuration changes and the use of entitlements hooks in our components.
There's a [doc](https://docs.frontegg.com/docs/react-integration-entitlements) describing how to use entitlements in react.

##### API route protection

Frontegg provides a feature called [API access control](https://docs.frontegg.com/docs/api-access-control) that we could use to protect our API routes.

We would probably have to create some sort of script that exports API routes and their permissions to Frontegg and run it each time there's a new route.

There's also an issue of integrating this feature with our API Gateway Authorizer.
Currently, our Authorizer has caching enabled, and to account for that we evaluate access to all API routes at once.
Frontegg SDK does not allow to evaluate multiple routes at once, so we would have to evaluate each route in parallel using `isEntitledTo` function which could potentially strain Entitlements Agent.

Alternatively, we could modify Authorizer caching to be per-route using [this](https://tmmr.uk/post/api-gateway/api-gateway-auth-caching/#tell-me-more-about-the-context-caching-key) approach.
This way, we'd need to evaluate only the route that the user is trying to access.

##### Entity-level constraints

PRD and Figma designs define entity-level constraints for some of the features, such as "Expense Hub permissions are allowed for Selected Cost Centers" and "Card permissions allowed for Selected Users", etc.
From our research, Frontegg does not support such granular permissions out of the box.

To implement such permissions, we could possibly duplicate the same permission multiple times for each entity, but the key for each permission would additionally contain entity id.
However, this could quickly get out of hand and inflate the size of the JWT token. Research shows that there's a limit of around 4KB for JWT tokens, so overall this approach might not be feasible.

As a result, entity-level permissions might need to be implemented on our side even if we use Frontegg for roles and permissions.

##### Accessing another user's roles as admin

Admins could view/edit user profiles from our UI, that means they need to be able to see what roles a user has.
So, having roles & permission exclusively in the current user's JWT token is not enough.
To solve this, we could either:

- Fetch user profile from Frontegg each time we need to gain access to roles (too reliant on Frontegg)
- Store Frontegg roles in user's record in our database and update them each time they change in Frontegg (even more role related data to maintain on our side)

##### Other notes

- Due to how Roles & Permissions page Figma designs are structured (pagination support, user count, up to 2 visible usernames per role, last edited date), we'll have to store roles and permissions in our database even if we use Frontegg.
- Frontegg being already released is a pre-requisite for enabling Roles & Permissions feature with utilizing Frontegg. Otherwise, we'd have to go with our homegrown solution that could support both Cognito and Frontegg.

#### New permissions

##### Expense hub (expenses):

| Access level | permissions    | paths mapping            |
| :----------- | :------------- | :----------------------- |
| Can view     | expenses.read  | GET expenses/\*          |
|              | reports.read   | GET reports/\*           |
| Admin        | expenses.admin | \* expenses/\*           |
|              |                | \* jobs/v3.0/expenses/\* |
|              |                | GET forms/\*             |
|              |                | GET costcenters/\*       |
|              |                | GET reports/\*           |

##### Approval Rules (policies):

| Access level | permissions | paths mapping                    |
| :----------- | :---------- | :------------------------------- |
| Can view     | rules.read  | GET policies/v3.0/rules          |
|              |             | GET policies/v3.0/rules/\*       |
|              |             | GET policies/v3.0/order/rules/\* |
| Admin        | rules.admin | \* expenses/\*                   |
|              |             | \* policies/v3.0/rules           |
|              |             | \* policies/v3.0/rules/\*        |
|              |             | \* policies/v3.0/order/rules/\*  |

##### Cost Center (costcenters):

| Access level | permissions       | paths mapping                  |
| :----------- | :---------------- | :----------------------------- |
| Can view     | costcenters.read  | GET costcenters/\*             |
|              |                   | POST costcentes/v3.0/batch/get |
| Admin        | costcenters.admin | \* costcenters/\*              |

##### Expense Forms (forms):

| Access level | permissions | paths mapping |
| :----------- | :---------- | :------------ |
| Can view     | forms.read  | GET forms/\*  |
| Admin        | forms.admin | \* forms/\*   |

##### Expense Fields (forms):

| Access level | permissions  | paths mapping            |
| :----------- | :----------- | :----------------------- |
| Can view     | fields.read  | GET forms/v3.0/fields    |
|              |              | GET forms/v3.0/fields/\* |
|              |              | GET forms/v3.0/values    |
|              |              | GET forms/v3.0/values/\* |
| Admin        | fields.admin | \* forms/v3.0/fields     |
|              |              | \* forms/v3.0/fields/\*  |
|              |              | \* forms/v3.0/values     |
|              |              | \* forms/v3.0/values/\*  |

##### Expense Types (expenses):

| Access level | permissions        | paths mapping                     |
| :----------- | :----------------- | :-------------------------------- |
| Can view     | expensetypes.read  | GET expenses/v3.0/expensetypes    |
|              |                    | GET expenses/v3.0/expensetypes/\* |
| Admin        | expensetypes.admin | \* expenses/v3.0/expensetypes     |
|              |                    | \* expenses/v3.0/expensetypes/\*  |

##### GL Accounts (generalledger):

| Access level | permissions         | paths mapping        |
| :----------- | :------------------ | :------------------- |
| Can view     | generalledger.read  | GET generalledger/\* |
| Admin        | generalledger.admin | \* generalledger/\*  |

##### Notifications (notifications):

| Access level | permissions         | paths mapping          |
| :----------- | :------------------ | :--------------------- |
| Can view     | notifications.read  | GET notifications/v3.0 |
| Admin        | notifications.admin | \* notifications/\*    |

##### Roles and Permissions (access):

| Access level | permissions | paths mapping |
| :----------- | :---------- | :------------ |
| Can view     | roles.read  | GET access/\* |
| Admin        | roles.admin | \* access/\*  |

##### Users (users):

| Access level | permissions | paths mapping      |
| :----------- | :---------- | :----------------- |
| Can view     | users.read  | GET users/\*       |
| Admin        | users.admin | \* users/\*        |
|              |             | GET costcenters/\* |
|              |             | GET roles/\*       |

##### Cards (cards):

| Access level | permissions   | paths mapping                  |
| :----------- | :------------ | :----------------------------- |
| Can view     | cards.read    | GET cards/\*                   |
| Can Edit     | cards.read    | GET cards/\*                   |
|              | cards.issue   | POST cards/v3.0                |
|              | cards.replace | POST cards/v3.0/\*/replacement |
|              | cards.limits  | PUT cards/v3.0/\*/limit        |
|              | cards.lock\*  | PUT cards/v3.0/\*/status       |
|              | cards.close\* | PUT cards/v3.0/\*/status       |
| Admin        | cards.admin   | \* cards/\*                    |

`both "lock" and "close" are card statuses. we’ll have to check callers permissions inside updateCardStatus method based on user input.`

##### Export Configuration:

| Access level | permissions   | paths mapping |
| :----------- | :------------ | :------------ |
| Can view     | exports.read  | ?             |
| Admin        | exports.admin | ?             |

`export configuration means get configuration in json/csv format, which requires permission to "read" configuration. does "admin" means export and import and "read" - just export?`

##### Reimbursements:

| Access level | permissions          | paths mapping |
| :----------- | :------------------- | :------------ |
| Can view     | reimbursements.read  | ?             |
| Admin        | reimbursements.admin | ?             |

`need to get services and endpoints we're using to manage reimbursements`

##### Travel Details:

| Access level | permissions  | paths mapping |
| :----------- | :----------- | :------------ |
| Can view     | travel.read  | travel/\*     |
| Admin        | travel.admin | \* travel/\*  |

##### Integrations:

| Access level | permissions        | paths mapping       |
| :----------- | :----------------- | :------------------ |
| Admin        | integrations.admin | \* erpconnectors/\* |

##### Login / SSO:

| Access level | permissions | paths mapping             |
| :----------- | :---------- | :------------------------ |
| Admin        | sso.admin   | \* oauth/v3.0/saml/sso/\* |

##### SFTP:

| Access level | permissions | paths mapping |
| :----------- | :---------- | :------------ |
| Admin        | sftp.admin  | \* sftp/\*    |

##### HR Connect: (add to integrations section?)

- is same authorizer used by groot?

| Access level | permissions | paths mapping |
| :----------- | :---------- | :------------ |
| Admin        | hrc.admin   | ?             |

In addition to authorizer path mappings we need to check permissions on service level. All users permissions will be added to `ctx.user`.
To do that we can modify `LambdaApi.on()` method to accept a list of permissions for this endpoint as 4th parameter. For example in cards we can do this:
`this.on("PUT", "/v3.0/{cardID}/status", API.setCardStatus.bind(API), [“cards.admin”, “cards.lock”, “cards.close”]);`
and then inside `LambdaApi.invokeAPI()` we can check if use has any of required permissions, and if not - return 403 instead of invoking handler method.
For new nestjs services we can add permissions check on a service level, inside method implementation or add a middleware that would hande that. We may want to consult with somebody who has experience with nestjs or leave this decision to the engineer who's going to work on implementing this feature for those services.

##### API route protection

Our AWS API Gateway Authorizer already supports route protection based on roles and permissions using `Permissions` table in DynamoDB.
We don't have to worry about caching, as our Authorizer already evaluates permissions for each route in one go.

![Authorizer Diagram](./images/authorizer.png)

##### Lambda integration

We already send user's record to lambdas via lambda context in Authorizer.
However, since the user's record has only roles information, we would probably need to pass permissions to the lambda context as well.

##### Frontend integration

We already fetch user's record in our frontend via `GET_ME` query. User's record contains only roles information, so we would need to fetch permissions separately.
With this information, we'd need some sort of hook, or HOC that would be easily used to determine if the user has access to a feature.

##### Entity-level constraints

Since the roles information is stored on user's dynamo record, we don't have to worry about JWT token size and can easily store information about entity-level permissions in a separate table.

As part of initial implementation, some of the entities could be constrained based on chosen Cost Centers.
Namely, Cost Centers constraint could be applied to:

- Expenses
- Cards
- Users

In the future, our system will have "User Group" constraints for the roles and possibly other constraints.

###### Relation to UI

Some UI components are reliant on entity-level constraints.
For example, user is assigned 2 roles, one has "Admin" level Expense Hub permission for Cost Centers 1 and 2, and the other has "Can View" level Expense Hub permission for Cost Centers 3 and 4.
That means that some of the expenses should show read-only view (hiding all expense actions) of the expenses in Cost Centers 3 and 4, and editable view of the expenses in Cost Centers 1 and 2.

There are multiple ways to implement this:

1. Full frontend approach, where we fetch all entity constraints related to user's roles and then calculate whether the currently shown entity should be read-only or editable
2. An approach where frontend asks backend a question "What access level do I have for this/these entity/entities?" via a new API route on the new service
3. An approach where backend injects entity access level into the response of the existing API routes based on entity constraints related to user's roles

We strongly consider using the 3rd approach due to the following reasons:

- All places where we need to inject entity access level will already be fetching entity constraints related to user's roles to filter lists or check access to entities
- When new entity constraints such as user groups are added, we'd need to modify only the backend
- There aren't any additional network requests from the frontend to the backend
- Both mobile and web apps would only need make simple checks to determine which UI components to show/hide/disable

###### Cards cost centers constraint

- To fulfill cost centers constraint, we need to filter based on cardholder's default cost center
- We need to store cardholder's default cost center ID on card record to be able to efficiently filter on dynamo's side
- To keep cardholder's default cost center ID on the card record up to date with user record, we need either to listen to `UserMappings_{env}` dynamo DB stream, or to listen to `user updated` SNS events

Currently, `cards` service already listens to `eventbus-user-update` and `eventbus-user-patch` SNS events to forward user changes to CorPay.
We could use these handlers to additionally update card records with the user's default cost center ID.
Relevant functions in `cards` service are `SNSService.userUpdateEvent` and `SNSService.userPatchEvent`.

###### Users cost centers constraint

- To fulfil cost centers constraint, we simply need to filter `UserMappings_{env}` dynamo table using `defaultCostCenterID` field

###### Expenses cost centers constraint

- To fulfil Cost Centers constraint, we need to filter `Expense` mongo collection by `splits.costCenter.ID.ID` field. Also, we need to make sure that we filter parent expense and not its splits via `{ $expr: { $eq: ["$_id.ID", "$splits.ID"] } }` filter

##### Accessing another user's roles as admin

Since roles information is stored on user's dynamo record, we can easily fetch it when needed.

##### Tracking Role User Count

###### Requirement

Part of the PRD requirement shows a count of users that have a particular role.
They also show mocks in the UI where the initials of the first couple users are on the role card

Since we are using dynamo and there are limitations for record size, we will have to asynchronously keep our list of users and the role total count.

###### Database schema

pk `ORG#ID` sk `ROLE#ID` userCount `2135`
pk `ORG#ID` sk `ROLE#ID#USERID#ID` firstName `John` lastName `Smith`

###### Sync Process

![Users Sync Roles Diagram](./images/userssyncroles.png)

When user is added to role (user create/update)

- Db stream on user_mapping table checks changes to roles array
  - In transaction:
    - if a role(s) is removed, remove `ORG#ID ROLE#ID#USERID#ID` from permissions table
      - also, subtract 1 for each role removed from `ORG#ID ROLE#ID` count
    - if a role is added, add `ORG#ID ROLE#ID#USERID#ID` to permissions table
      - also, add 1 for each role added from `ORG#ID ROLE#ID` count
    - We could also check if a user first/last name are changed and update permission table to match

There is an ADD feature on UpdateItem in dynamo

- use -1 when decrementing

- can user be added to role in another way? Through admin screen?
  - ANSWER: Ultimately, `UserMappings_{env}` table is the source of truth for user roles, so we can listen to changes on that table and not care about how the user was added to the role

###### Access Patterns

Get roles `ORG#ID ROLE#ID`

- can we limit getting `ORG#ID ROLE#ID#USER#ID` to 2 in the same query?
  `ANSWER`: We will stamp 2 users on ROLE record:

  First, Create GSI that we can query with `ORG#ID ROLE#ID#USER#ID`

  Stamp 2 user initials on ROLE which will have to stay in sync with user updates

  - would have to update Entitlements table every time name is updated in USER OR roles are updated (these triggers need to happen anyway)
    - check each role they will be assigned to and if they are stamped on ROLE, update initials on ROLE
    - if user is removed from role and count on role is greater than 1, then go find another USER record's initials and stamp on role

##### Expense Hub Approvals

When a user has Expense Hub permission with `Admin` access level, they can approve or reject expenses that they have access to based on the chosen Cost Centers.
The behavior for `approve` action should be the same as it is currently for FM role, where all pending approvers are skipped and the expense is approved.

To support this behavior for the `Admin` access level Expense Hub permission, in `updateExpenseStatus` function of `apps/expenses/src/service/api.ts` file
we need to modify `hasFMRole` constant to check for both `FM` role and `Admin` access level Expense Hub permission.
That way, `isDefinitive` variable would evaluate to `true` and the code below would skip all pending approvers for the expense and approve it.

#### Pre-Canned Roles

PRD defines a number of pre-canned roles that organizations can use out of the box. Organizations can also update these roles to fit their needs, making them custom.

We can go with several implementations for these pre-canned roles

`We've decided to go with the Org level roles approach because organizations must be able to delete the pre-canned roles, making system level roles approach not feasible`

##### System level roles approach

We can create these pre-canned roles as system level roles once during development and when an organization modifies the role, we can create org specific custom role.

This is the simplest approach, however it's not as flexible as org level roles approach. Plus, we would have to re-sync all users that were a part of newly created custom role which was previously a pre-canned role.

##### Org level roles approach

We can create these pre-canned roles as org level roles. Existing organizations would receive these roles via a script, while new orgs will have them created during org creation.

In org creation process, we can either create these roles syncronously in the `POST organizations/v3.0` handler, or asynchronously by listening to `organization-upsert` SNS event.
Async approach would be more scalable and would not block org creation process, plus we could set up retries in case of failure by using SQS.

## Metrics for Success

#### Business Level

- User Adoption: 25% of users in companies with 100+ employees assigned to newly created roles within six months post-launch.
- Customer Satisfaction: Positive feedback on configurability and access control, measured through NPS and customer surveys.
- Market Expansion: Increased deal size and conversion rate in mid-market and up-market segments.

#### Feature Level

- Role Creation and Assignment: Track adoption rates of new roles and custom roles, segmented by industry and organization size.
- Change Frequency: Measure how often roles are edited or reassigned to evaluate user engagement and satisfaction with permissions.

## Open Questions

1. Insights Access: Should we maintain this at the user level, or create specific roles for each access level?
   `ANSWER`: maintain at user level
2. Travel Role Delegation: Should existing travel arrangements be retained or separated to allow role flexibility?
   `ANSWER`: retain existing travel roles
3. Admin Role Restrictions: Should the Admin role be non-deletable and non-editable to ensure at least one user has complete access?
   `ANSWER`: yes, admin role is non-deletable and non-editable. Basically FM role, just renamed to Admin
4. Tool Selection: Are we only using Frontegg for roles and permissions or will we leverage our own database roles?
   `ANSWER`: we will leverage our own homegrown solution
5. Database: How are we getting the number of users assigned to a role from the admin screen if the roles are stored on users?
   1. we don't want to query all users. not sure if we can add roles as a gsi in some way that allows querying
   2. should we keep a stamp on the role with a count that gets updated whenenver role is added to user?
      `ANSWER`: we will use the approach described in the [Tracking Role User Count](#tracking-role-user-count) section
6. How does delegation work?
   `ANSWER`: It replaces the user on the context with the delegated user from `delegateof` query parameter. We will probably have to modify `applyUserContext` functions to populate permissions for the delegated user.
7. What happens when role is deleted? Fan out and find all users with that role and remove? Previous question about finding users with role is relevant
   `ANSWER`: we can fetch all role users using database schema described in [Tracking Role User Count](#tracking-role-user-count) section and modify their records in `UserMappings_{env}` table
8. What happens today when an org is created? Is there an admin user created? Should we create a "System Admin" role? Is this visible in the UI?
   1. Sounds like there is an admin role that isn't editable. Can be duplicated
      `ANSWER`: an FM user is created via manual `users` service calls in `admin` app after org creation. We will treat FM as Admin role. Admin role will be visible in the UI, but not editable.
9. How do we handle computed roles such as "Expense Approver" and "Insights Viewer"?
   `ANSWER`: leave as is
10. How do we handle travel roles that have granular permissions based on cost center or user group?
    `ANSWER`: leave as is
11. How do we handle CR role?
    `ANSWER`: leave CR role checks as is

## Conclusion

The proposed roles and permissions enhancement will significantly increase the Center application’s adaptability for mid-to-large organizations, fulfilling a critical need for role-based access control. This change aligns with our goals of administrative robustness, market scalability, and increased configurability. By addressing these needs, we will improve customer satisfaction, facilitate mid-market and up-market expansion, and strengthen Center's competitive position.

# Additional Technical Information

### Current Roles

NOTE: There are multiple unused roles in the system, this only confuses developers when they consider what role checks to do in code.
We've created a [task](https://linear.app/centerid/issue/COR-3392) to remove unused roles from the system.

`packages/common/src/classes/Roles.ts`:

```typescript
// Be aware that that these are in order of "level" priority (e.g. CR has the highest level),
// so don't rearrange them unless you want to give one role a different level of access.
export enum RoleCode {
  /** CR - CID-Admin - root user */
  CR = "CR",
  /** CS - CID-Customer Service - customer service - Not used yet */
  CS = "CS",
  /** AU - read-only access to everything */
  AU = "AU",
  /** Company-Admin - administers a single org, typically an IT person */
  OA = "OA",
  /** Finance-Manager - manages the budget for a company */
  FM = "FM",
  /** Expense-Approver - can approve or reject expenses */
  EA = "EA",
  /** @deprecated Budget-Manager - manages one or more cost centers/accounts */
  BM = "BM",
  /** Budget-Viewer - can see one or more accounts, but cannot manage or approve */
  BV = "BV",
  expenseDelegate = "expenseDelegate",
  insightsViewer = "insightsViewer",
  /** Center Travel Manager = Spotnana company admin and report admin */
  TM = "travelManager",
  travelArranger = "travelArranger",
  /** role to limit the employees that are able to book travel that have Spotnana enabled service */
  traveler = "traveler",
  /** SP - Spender - a user who can make spend requests */
  SP = "SP",
  guestTraveler = "guestTraveler",
}

export const TravelRoles = [
  RoleCode.TM,
  RoleCode.travelArranger,
  RoleCode.traveler,
  RoleCode.guestTraveler,
];

export const ExpenseRoles = [
  RoleCode.AU,
  RoleCode.OA,
  RoleCode.FM,
  RoleCode.EA,
  RoleCode.BM,
  RoleCode.BV,
  RoleCode.expenseDelegate,
  RoleCode.insightsViewer,
  RoleCode.SP,
];

export const CenterRoles = [RoleCode.CR, RoleCode.CS];
```

#### Usage summary

##### CR (root user) -- 7 matches on prod

- Simple role
- Has access to everything in the system for every org

##### CS (customer service) -- 0 matches on prod

- Simple role
- Managed via Admin app (`apps/admin/src/components/UserList/index.jsx`), but seems broken as only CR users are fetched for the user list
- Used in a bunch of checks across codebase, mainly in `organizations` service. All usages are in places where multiple roles are checked at once

##### AU (???) -- 1 match on prod

- The only match is for a deactivated account that was used by a former developer
- Simple role
- Not managed anywhere
- Used in a single place in `apps/users/src/service/utils/index.ts` to determine filters to get a list of users

##### OA (company admin) -- 0 matches on prod

- Simple role
- Not managed anywhere
- Used in seemingly random places where several roles are checked at once

##### FM (finance manager) -- 15133 matches on prod

- Simple role
- Has access to everything in the org that they belong to except such sensitive data as CVC codes for cards

##### EA (expense approver) -- 27991 matches on prod

- Computed role
- Assigned to a user when they are selected as a default approver or are selected in a custom approval rule
- Could not find a place where the role is revoked from the user. Most likely the role is assigned once to the user and is kept forever
- Role assigned in
  - `updateSetApproverRules` in `apps/users/src/service/utils/index.ts`
  - `CheckApproverUser` in `apps/users/src/default-approver/controllers/defaultApproverUpdateUser.ts`

##### BM (budget manager) -- 0 matches on prod

- Simple role
- Not managed anywhere
- Used in seemingly random places where several roles are checked at once

##### BV (budget viewer) -- 0 matches on prod

- Simple role
- Not managed anywhere
- Used in seemingly random places where several roles are checked at once

##### expenseDelegate (expense delegate) -- 8533 matches on prod

- Computed role
- Granted/revoked when user is assigned to be a delegate of someone or of none respectively
- Used to ensure that the user that makes the request can act as a delegate of another user when `delegateof` query parameter is used (`applyUserContext` in `apps/expenses/src/service/api.ts`)

##### insightsViewer (insights viewer) -- 6767 matches on prod

- Computed role
- Granted/revoked when user is assigned to have access to insights for specified cost centers or none respectively
- Used to access Insights pages in Web app
- Backend uses this role to filter the expenses list

##### travelManager (travel manager) -- 888 matches on prod

- Simple role
- Synced to TMC (currently Spotnana). Simple 1-1 role translation
- Has access to everything travel related, including every user kind (employee and guest traveler)

##### travelArranger (travel arranger) -- 364 matches on prod

- Complex role
- Can be configured with an access constraint based on user kind (all, employees, or guest travelers) along with a scope (the entire company, specified cost centers) or just scope to specified users without regard to user kind
- Synced to TMC (currently Spotnana). A complex syncing process due to Spotnana not linking cost centers with users and us having to specify user IDs for Spotnana in every possible configuration, except for the "entire company" case where Spotnana has a separate role for that
- Role configuration is per-user and is stored on user's record
- `users` service uses Travel Arranger's configuration to filter down the list of users to present on UI
- Additional complex checks are made on backend to prevent Travel Arranger from modifying users that they are not arranger for
- There's a second older version of this Role that is used when `web.ui.travel.guestTraveler` feature flag is not enabled. It acts similar to `expenseDelegate` role and is simply managing a list of specified users with propagation to Spotnana. The codebase supports both versions of the role

##### traveler (traveler) -- 14281 matches on prod

- Simple role
- Assigned via UI
- Used to indicate that the user has access to TMC (currently, Spotnana) and could book travel

##### SP (spender) -- 170464 matches on prod

- Simple role
- Assigned to every user in the system

##### guestTraveler (guest traveler) -- 312 matches on prod

- Complex role
- Can be configured with access level to the system (not able to log in, able to log in only to Center, able to log in both to Center and Spotnana)
- Synced to TMC (currently Spotnana). A somewhat complicated process due to Spotnana not having Guest Traveler role and instead having a user's "persona". The main issue is that persona is not modifiable while in Center we can change access level for the Guest Traveler. To solve that, we have to re-create the user in Spotnana with new persona
- Role configuration is per-user and is stored on user's record

##### CZ (churn zero admin) -- 3 matches on prod

- Simple role
- Used only on Frontend, no references on Backend

## Related Links

- [User Roles & Permissions PRD](https://centerid.atlassian.net/wiki/spaces/PM/pages/419430401/User+Roles+Permissions+Custom+Roles+-+PRD)

- [Frontegg Entitlements](https://docs.frontegg.com/docs/entitlements)
