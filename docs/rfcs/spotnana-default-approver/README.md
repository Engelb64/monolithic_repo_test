# Sync Default Approver to User Spotnana Profile RFC

## Goal

Today, when we set a default approver in Center, the approver is not automatically linked to Spotnana for that same user. The admin must go into their Travel Profile (in Spotnana only) and update their approver/manager separately. We want to sync the Center default approver to Spotnana to ensure a seamless user experience.

In order to create a more seamless travel experience integrated with Center’s main value propositions (expense workflows), we’d like to sync the default approver with Spotnana.

## Spotnana APIs to Use

### Update Policy

**PUT** `https://apis.spotnana.com/v2/companies/orgID/policies/policyID`

Use this API to update a policy. We need to ensure that all organizations' default policies are updated with the following values:

- `inPolicyApprovalInfo.isManagerApprover: true`
- `outOfPolicyApprovalInfo.isManagerApprover: true`

### Create User

**POST** `https://apis.spotnana.com/v2/users`

When creating a new user, we can set the default approver using the `managerRef.id` field.

### Update Default Approver for Existing Users

**PUT** `https://apis.spotnana.com/v2/users/userID/business-info`

This API allows us to update the default approver (`managerRef.id`) for existing users.

## Solution

To achieve this goal, we can leverage the existing Spotnana integration in the Center backend and enhance it to support a default approver. Currently, all API calls to Spotnana are made through the travel service. The travel service includes an `onEventBusEvent` function, which listens for actions in other TMC-related services. Specifically, we have a user listener in place:

```javascript
case "user": {
  try {
    const org: IOrganization = await Organizations.getOrganization(orgID, ctx).catch((err) => {
      ctx.logger.warn(`Error retrieving organization ${orgID}. Skipping TMC user sync for this organization.`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.noContent();
    });

    if (org.partnerFields) {
      switch (eventType) {
        case "create":
          // This is where we create the user and update the default approver
          await TMCUsers.processUserCreate({ userData: data, userOrg: org, ctx });
          break;

        case "update":
          // React to the update
          // This functionality will be completed in the next story
          await TMCUsers.processUserUpdate(data, org, ctx);
          break;

        case "delete":
          // Handle user deletion
          await TMCUsers.processUserDelete(data, org, ctx);
          break;
      }

      return;
    }
  } catch (error) {
    ctx.logger.error(`An error occurred while processing user event: ${error.message}`);
    throw error;
  }
}
```

## User Creation and Updates

For user creation, we can modify the Spotnana user creation function to include `managerRef.id` if a default approver is selected.

For user updates, we can add an additional API call to update Spotnana's business info when the default approver is created, updated, or deleted. This process should be enclosed in a `try/catch` block to handle potential errors, and an email notification will be triggered if any issues occur.

## Bulk Import Process

During bulk user imports, we have steps for `createTmcUsers` and `updateTmcUsers`. In these steps, we invoke the function:

```javascript
this.on("POST", "/v3.0/tmc/users/private", API.usersToTMCPrivate.bind(API));
```

We need to modify this function to include the `managerRef.id` whenever the default approver value is updated.

## Policy Handling

I recommend running a script for all existing Spotnana organizations to update their policies to include approver handling. This can be achieved using the following API call:

**PUT** `https://apis.spotnana.com/v2/companies/orgID/policies/policyID`

with the following values:

- `inPolicyApprovalInfo.isManagerApprover: true`
- `outOfPolicyApprovalInfo.isManagerApprover: true`

For new organizations, we need to update the `processOrg` function to automatically set `isManagerApprover: true` by default.

## Scripts

### Script to Update Policies

Create a script that updates all policies across organizations, setting `isManagerApprover: true` for both in-policy and out-of-policy approval settings.

### Script to Update Existing Users

Develop a script to update existing users by setting the `managerRef.id` field. The script should be designed to process users one by one for more controlled execution.

## Feature Flags

- `release-spotnana-default-approver` – Enables backend feature.
- `release-spotnana-bulk-default-approver` – Bulk operations for Spotnana default approver.
