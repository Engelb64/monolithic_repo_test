# Insights - Custom Fields Drill Down + Navigation

## Goal

Enhance the user experience on the Insights page by introducing two key improvements:

1. **Enable drill-down functionality** in the **Spend by Custom Field** widget, allowing users to dive deeper into expenses categorized by custom fields—particularly beneficial for project-based customers.

2. **Improve navigation** so that users can return seamlessly to their prior position on the Insights page after viewing expense details, preserving analytical context and streamlining workflow efficiency.

## Frontend (FE) Updates

### 1. Navigation Enhancements

#### Add new route to `apps/rte/src/utils/routes.ts`

`export const INSIGHTS_EXPENSE_DETAILS = "/insights/:id";`

#### Add new router handler to apps/rte/src/common/router.js

```
[Routes.INSIGHTS_EXPENSE_DETAILS]: {
  component: dynamicWrapper(() => import("../features/ExpenseDetailsPage")),
  name: "Expense Details",
},
```

#### Add prioritize role for newly created route INSIGHTS_EXPENSE_DETAILS

```
export const definePriorityRole = (match) => {
  const priorityRoles = {
    [EXPENSEHUB_EXPENSE_DETAILS]: UserRoles.FM,
    [MY_APPROVALS_EXPENSE_DETAILS]: UserRoles.EA,
    [MYCARD_EXPENSE_DETAILS]: UserRoles.SP,
    [SPEND_EXPENSE_DETAILS]: UserRoles.SP,
    // new role here
    [INSIGHTS_EXPENSE_DETAILS]: UserRoles.IV,
  };

  const { path } = match;
  return priorityRoles[path];
};
```

#### Update component to handle go back navigation in apps/rte/src/features/ExpenseDetailsPage/index.jsx

```
<PageTitleStyled
  goBack={handleRedirectToAllExpenses}
  goBackTitle={allExpensesTitleMap[prioritizeRole]}
  layoutV2={smartReceiptViewerEnhancements}
>
  {paymentType === PaymentType.Mileage
    ? "Mileage"
    : merchant?.name || "Untitled Expense"}
</PageTitleStyled>
```

#### Update allExpensesTitleMap with the new role

```
const allExpensesTitleMap = {
  [UserRoles.SP]: "Expenses",
  [UserRoles.EA]: "My Approvals",
  [UserRoles.FM]: "Expense Hub",
  // newly added role handler
  [UserRoles.IV]: "Insights",
};
```

#### Update allExpensesRedirectMap with new navigation handler

```
const allExpensesRedirectMap = {
  [UserRoles.SP]: hasVirtualMultiCardsFlag ? SPEND_EXPENSES : MYCARD_EXPENSES,
  [UserRoles.EA]: MY_APPROVALS,
  [UserRoles.FM]: EXPENSE_HUB,
  // newly added navigation handler
  [UserRoles.IV]: INSIGHTS,
};
```

### 2. SpendByCustomFields Component

**Location:**

`apps/rte/src/components/Dashboards/Tiles/SpendByCustomFields.jsx`

**Action Needed:**
Uncomment the onDrillDownClick prop to enable navigation for custom fields, similar to how it's implemented for cost center and expense type components.

### 3. DrillDown Component

**Location:**

`apps/rte/src/components/Dashboards/DrillDown.jsx`

- Breadcrumb Functionality Update:
  Modify the breadcrumb-building function to support custom fields in filter queries sent to the backend.

- Relevant Code Snippet:

```javascript
useEffect(() => {
  const pathArray = match.params.id ? decodePageID(match.params.id) : [];
  const bc = pathArray.length ? buildBreadcrumb(pathArray, breadcrumbData) : [];
  if (bc.length !== breadcrumb.length) {
    onBreadcrumbChange(bc);
  }
}, [match.params.id, breadcrumb.length, breadcrumbData, onBreadcrumbChange]);
```

- Expected Outcome:
  The component will now send custom fields in the filter property of backend requests

## Backend (BE) Updates

### 1. SpendBy Endpoint

**Current GQL Request:**

```javascript
filter: "postedDateTime[range]:2024-01-01T00:00:00-06:00,2024-10-01T23:59:59-05:00;
         costCenterID[eq]:1a6d7396-d661-4660-9644-edb328de79a1"
path: "costcenter"
pivotType: "employee"
```

**Route:**

`this.on("GET", "/v3.0/spendby/{pivotType}", API.getSpendByPivotType.bind(this));`

**Action Needed:**
Modify the getSpendByPivotTypeQuery function to support customFields in the filter property. Optimize the current MongoDB query by reducing reliance on the unwind operation for better performance.

**Expected Filter Query:**

```javascript
postedDateTime[range]:2024-01-01T00:00:00-06:00,2024-10-01T23:59:59-05:00;
costCenterID[eq]:1a6d7396-d661-4660-9644-edb328de79a1;
customFields.vpJobDescription_eeac11c2-2db9-4fab-832d-f0439b4376e1[eq]:customFields
```

### 2. SummaryBy Endpoint

**Current GQL Request:**

```javascript
filter: "postedDateTime[range]:2024-01-01T00:00:00-06:00,2024-10-01T23:59:59-05:00;
         costCenterID[eq]:1a6d7396-d661-4660-9644-edb328de79a1"
itemID: "1a6d7396-d661-4660-9644-edb328de79a1"
path: "costcenter"
pivotType: "costcenter"
```

**Route:**

`this.on("GET", "/v3.0/summaryby/{pivotType}/{itemID}", API.getSummaryByPivotTypeItem.bind(this));`

**Action Needed:**
Modify the getSummaryByPivotTypeItem function to support customFields in the pivot type. Optimize the MongoDB query by improving performance around the unwind operation.

**Expected Filter Query:**

```javascript
postedDateTime[range]:2024-01-01T00:00:00-06:00,2024-10-01T23:59:59-05:00;
costCenterID[eq]:1a6d7396-d661-4660-9644-edb328de79a1;
customFields.vpJobDescription_eeac11c2-2db9-4fab-832d-f0439b4376e1[eq]:customFieldsID
```

### 3. ExpensesView Endpoint

**Route:**

`this.on("GET", "/v3.0/view/{viewName}", API.getView.bind(this));`

**Action Needed:**
Ensure the getView endpoint can handle customFields in the query.

**Expected Filter Request Example:**

```javascript
filter: "postedDateTime[range]:2024-01-01T00:00:00-06:00,2024-10-01T23:59:59-05:00;
         costCenterID[eq]:1a6d7396-d661-4660-9644-edb328de79a1;
         customFields.vpJobDescription_eeac11c2-2db9-4fab-832d-f0439b4376e1[contains]:\"equip\""
```

This document outlines the necessary frontend and backend updates to enhance drill-down functionality and improve navigation, ensuring seamless integration of custom fields into filters and breadcrumb navigation on the Insights page.

## Feature Flags

- `release-custom-fields-drill-down` – Enables BE and FE features.
