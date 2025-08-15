# Effective Approval Date

# Design Review: Effective Approval Date

## Table of Contents

- [Design Review:](#design-review-effective-approval-date) Effective Approval Date
  - [Table of Contents](#table-of-contents)
  - [Goal](#goal)
  - [Terminology](#terminology)
  - [Why](#why)
  - [Problem](#problem)
  - [Solution](#solution)
  - [Technologies](#technologies)
  - [Frontend Integration](#frontend-integration)
  - [Open Questions](#open-questions)

## Goal

- Schedule Changes to Default Approver
- Enable ability to have Default Approver be based on date

## Terminology

- TBD

## Why

- Enables Project based approvals

## Problem

1. Lots of manual interactions required to change default approver for each user as each new project begins
2. Unapproved expenses currently switch to the new approver, even though its not their project

## Solution

The proposed solution to the above two problems is as follows:

- Enable scheduling Approver changes to reduce the need to quickly update all users for a project at the start of the project
- Enable date based default approvers so expenses go to the correct default approver for the project

## Technologies

- Compute - AWS Lambda
- Database - AWS DynamoDB
- Queues - AWS SQS
- Pub Sub Notifications - AWS SNS
- API - AWS API Gateway
- CRON Job Scheduling - AWS EventBridge Scheduler

## Frontend Integration

### Users List

Add informational hover-over below default approver name. On hover, text will show that details approver and effective date. Schedule data will be on user objects. If multiple, show the next effective date.

name of approvers will be populated through id on the UI

Backend will order schedules by effectiveDate so the UI doesn't have to and can grab the first item in the list for this view.

### Edit User Approver

Add Advanced Options expanded section below Default Approver dropdown. `Approver` dropdown, `Effective date` date picker, and fromEffectiveDate checkbox. Populating these fields will craft defaultApprover property on user. See /changeDefaultApprover for defaultApprover json format.

Data to populate existing schedules will be on user object

name of approvers will be populated through id on the UI

## Architectural Diagram

![Effective Approver Diagram](./images/effectiveapprover.png)

## Database

fromEffectiveDate determines the shape of the sortKey for each record

### SCHEDULED Record (fromEffectiveDate: true)

```json
{
  "pk": "ORG#123",
  "sk": "USERID#65ABC#ID#GH123",
  "gs1pk": "ORG#123",
  "gs1sk": "USERID#65ABC#STATUS#PENDING#EFFECTIVEDATE#2024-03-04#CREATEDDATE#2024-03-20T17:42:34Z#ID#GH123",
  "approverId": "65XYZ",
  "fromEffectiveDate": true,
  "createdAt": "2024-03-20T17:42:34Z",
  "updatedAt": "2024-03-20T17:42:34Z",
  "effectiveDate": "2024-04-30",
  "status": "PENDING",
  "type": "SCHEDULE",
  "cronId": "arn:??:??"
}
```

### SCHEDULED Record (fromEffectiveDate: false)

```json
{
  "pk": "ORG#123",
  "sk": "USERID#65ABC#ID#RT123",
  "gs1pk": "ORG#123",
  "gs1sk": "USERID#65ABC#STATUS#PROCESSED#CREATEDDATE#2024-03-20T17:42:34Z#ID#RT123",
  "approverId": "65XYZ",
  "fromEffectiveDate": false,
  "createdAt": "2024-03-20T17:42:34Z",
  "updatedAt": "2024-03-20T17:42:34Z",
  "effectiveDate": "2024-04-30",
  "status": "PENDING",
  "type": "SCHEDULE",
  "cronId": "arn:??:??"
}
```

### MANUAL (always fromEffectiveDate: false)

```json
{
  "PK": "ORG#22002acb-858b-415d-9e33-b02559c555ea",
  "SK": "USERID#66155fdebe1d4380962ef79c#ID#ABC123",
  "GSI1-PK": "ORG#22002acb-858b-415d-9e33-b02559c555ea",
  "GSI1-SK": "USERID#66155fdebe1d4380962ef79c#STATUS#PROCESSED#CREATEDDATE#2024-04-10T17:42:34Z#ID#ABC123",
  "approverId": "65XYZ",
  "fromEffectiveDate": false,
  "createdAt": "2024-04-10T17:42:34Z",
  "updatedAt": "2024-04-10T17:42:34Z",
  "effectiveDate": null,
  "status": "PROCESSED",
  "type": "MANUAL"
}
```

### Database Requests

createRecord(record)

getLatestRecordWhereFromEffectiveDateIsFalse(userID)

- (sort descending on key w/ only createddate as part of sort key)
  -PROCESSED status

getLatestRecordPriorToExpenseDate(userID, expenseDate)

- PROCESSED status

getAllRecordsByStatus(userID, status)

- get all records in 'PENDING' status for UI

updateRecordStatus(ID)

## Routes

### Service Name: `USERS SERVICE`

`GET /getCurrentDefaultApprover/{userID}`
-Query Params:
-userID

`GET /getDefaultApproverByDate/{userID}`
-Query Params:
-date

get latest `PROCESSED` record with fromEffectiveDate = `false`

- use gs1pk/gs1sk
- beginsWith(`"USERID#65ABC#STATUS#PROCESSED#CREATEDDATE"`) sort descending

get schedule record (with effectiveDate) immediately preceding date from query params

- use gs1pk/gs1sk
- beginsWith(`"USERID#65ABC#STATUS#PROCESSED#EFFECTIVEDATE"`) sort descending

compare createdAt dates to get later of the two records (may need to add updatedAt to schedule records to compare against. Schedule could get updated after fromEffectiveDate = `true` record)

`POST /changeDefaultApprover/{userID}`

- Body

```json
{
  "ID": "65abc",
  "defaultApprover": {
    "ID": "64xyz",
    "schedule": [
      {
        "effectiveDate": "2024-03-30",
        "defaultApproverID": "65uvw",
        "fromEffectiveDate": true
      },
      {
        "ID": "scheduleID123",
        "effectiveDate": "2024-04-30",
        "defaultApproverID": "65lmn",
        "fromEffectiveDate": false
      },
      {
        "ID": "scheduleID456",
        "effectiveDate": "2024-05-30",
        "defaultApproverID": "65rst",
        "fromEffectiveDate": true
      }
    ]
  }
}
```

## Create Default Approver Change Lambda

The entry point for creation operations on default approvers. Based on inputs, the code will determine which type of database entry to make (MANUAL or SCHEDULED). We will also update the user record after determining correct scheduling based on database.

### Route

`POST /changeDefaultApprover/{userID}`

Create Scheduled Record Body

OrgID comes in on Context

```json
{
  "defaultApprover": {
    "ID": "64xyz",
    "schedule": [
      {
        "effectiveDate": "2024-03-30",
        "defaultApproverID": "65uvw",
        "fromEffectiveDate": true
      },
      {
        "ID": "scheduleID123",
        "effectiveDate": "2024-04-30",
        "defaultApproverID": "65lmn",
        "fromEffectiveDate": false
      },
      {
        "ID": "scheduleID456",
        "effectiveDate": "2024-05-30",
        "defaultApproverID": "65rst",
        "fromEffectiveDate": true
      }
    ]
  }
}
```

Create Manual Record Body

```json
{
  "ID": "65abc",
  "defaultApprover": {
    "ID": "64xyz"
  }
}
```

### Logic

Query dynamo for user's current default approver records (MANUAL and SCHEDULE)

#### Create New Record

If schedule exists on request body: `type` = `SCHEDULE`

- If schedule effective date in the future: `status` = `PENDING`
- createScheduleRecord()

- If schedule effective date in the past: `status` = `PROCESSED`

- If fromEffectiveDate = `true`
  - createScheduleRecord() db request
- else
  - createManualRecord() db request

If no schedule on request body:

- `status` = `PROCESSED` AND `type` = `MANUAL`
- createManualRecord() db request

#### Update Existing User Approver Record

- Get User

- If default approver doesn't match user's default approver then create a manual record

- Loop over schedule records in Body

  - For each schedule record

    - check if user's schedules have a matching ID

      - If matching ID, override this schedule with matching body schedule

    - (If id does not match, but approver and effective date do, should we delete and replace? fromEffectiveDate?)
      - Do nothing if all values are the same (even though ID is empty on request)
      - CANCEL and recreate if fromEffectiveDate is different

- whichever schedules are left on user (not matched with body) should be set to `CANCELLED`

#### Update User Object

- After determining schedule record in dynamo, update user record with correct default approver and schedules

### Database Request

createManualRecord(record)
createScheduleRecord(record)

## CDC Lambda

### Overview

DB stream emits event with possible Old_Image and New_Image that will trigger CDC Lambda.

CDC will parse images and determine which topic to emit to. Every create OR update will publish to `DEFAULT_APPROVER_RECORD_CREATED` OR `DEFAULT_APPROVER_RECORD_CREATED`. If status is `PENDING`, publish to `DEFAULT_APPROVER_SCHEDULED_RECORD_CREATED`.

We differentiate between the topics because we don't always want to create an event bridge event if the record's effective date is in the past or it is a `MANUAL` change.

### Logic

If event type is INSERT, publish to `DEFAULT_APPROVER_RECORD_CREATED`

If event type is MODIFIED, publish to `DEFAULT_APPROVER_RECORD_UPDATED`

If New_Image `status` = `PENDING` and Old_Image is null OR Old_Image.status != `PENDING`, publish to `DEFAULT_APPROVER_SCHEDULED_RECORD_CREATED`

## SNS

### Overview

Create three topics that will trigger two separate code paths based on what is created or updated.

`DEFAULT_APPROVER_RECORD_CREATED`
`DEFAULT_APPROVER_RECORD_UPDATED`

Triggers event bridge scheduling when a `PENDING` schedule record is created

`DEFAULT_APPROVER_SCHEDULED_RECORD_CREATED`

Triggers the `UPDATE USER LAMBDA` to update the actual user object with the correct default approver and pending schedules for UI reference.

## SQS - DLQ

### Overview

For retrying failures, potential rate limiting, and redrive purposes, we will put an sqs with a dlq in front of our lambdas (downstream from SNS)

## Create Event Bridge Rule Lambda

### Overview

Use record id to create new event bridge rule with `effectiveDate` in Central time (CST) at midnight

## EventBridge

### Overview

Triggers Update Dynamo Record Lambda on schedule

## Update Dynamo Record Lambda

### Overview

Conditionally updates dynamo record using record id and updates `status` to `PROCESSED` IF `status` = `PENDING`

## Update User Lambda

### Overview

Query for user's MANUAL and `PENDING` SCHEDULE records to update user with current default approver and pending schedules for UI.

Always update user object OR Determine if user update needs to happen

Additionally:

- trigger job to re-evaluate policy for any outstanding expenses this user currently have
- Add EA role to any user who become an approver as a result of the change in schedule (if role not already there).

### Logic

1. User Update (if needed)

getCurrentDefaultApprover()

- latest fromEffectiveDate record #1
- latest PROCESSED schedule #2
  - If only one exists, use that record's defaultApprover
  - If fromEffectiveDate record (#1) has effectiveDate, compare with effectiveDate of schedule record (#2). whichever is later is defaultApprover
  - If fromEffectiveDate record (#1) does NOT have effectiveDate, compare effectiveDate of schedule record (#2) is after createdDate of fromEffectiveDate record (#2)

getPendingSchedules

call to update user with defaultApprover object populated with previously calculated approver and pending schedules

- If user updates default approver with multiple changes (default approver change and schedule changes) and multiple records get updated in dynamo, then this lambda will be triggered multiple times with the same results

  - probably not common

- Order schedules by effective date so UI does not have to

2. Trigger policy evaluation
3. Add EA Role

## HRIS Connect Changes

### Onboarding Updates

A number of changes need to be made to HRIS due to getting/updating default approver policy will fundamentally change.

Ideally, these changes will eliminate the need to retry in multiple places as we will read directly from dynamo source (through api call) rather than the eventually consistent user object

- Calls to get default approver policies and reference default approver on user object need to be updated
- Calls to update default approver on user need to be udpated
- Calls to update default approver through policy service need to be updated

## Open Questions

should type `MANUAL` be `DIRECT` or something else since somebody may make this change programmatically?

Do we need to update developer API as part of these updates?

## Changes to existing code

### Changes with respect to where default approver information is stored

- Whenever default approval rules is created/updated - call new service instead
- Whenever default approval rules is looked up for default approver info - call new service
- When user object is looked up for defaultApprover info - no change
- When defaultApprover is updated on user object - no change, can mark code as deprecated to delete once feature globally rolled out

### List of places in code that have to be modified, where default approver (on rule) is read or updated

- Bulk User Import: In policies service inside ImportDefaultApprover.importUsersDefaultApprover
- Expense policy evaluation: In policies service insideExpensePolicies.addDefaultApproverRulesForUsersToContext - instead make a call inside setApprover action
- User admin: In rte-gateway in Policy.updateDefaultApproverBatch and User.create, User.update resolvers
- EA role management: In users service in UserUtilities.updateSetApproverRules (to add EA role to users who became approvers) - replicate in User update lambda?

## Code cleanup (after feature becomes globally available)

There is a lot of code that is either already unreachable or will become unreachable when new feature is globally enabled.

Precise set of tasks TBD.

## Release notes

Release can be done org by org.
Feature will be enabled or disabled by feature toggle.
Potentially we can have few other feature toggles to:

- control whether we write to:
  - both old and new data store or
  - only to new data store
- emulate disabled feature with new data source. This is to allow to migrate all customers to new data store and do cleanup, while keeping ability to allow or not allow Effective Approval Dates on org by org basis.

Release steps (per org):

- Run script to copy default approver information from default approval rules to new DynamoDB table
- Enable feature toggle
- (optionally) allow any updates to go to both data stores until feature is fully tested and stabilized.

Clean up steps (global, when/if feature is enabled globally):

- Remove code that writes to the old data source
- Remove old code that reads and uses legacy default approval data
- Remove default approval rules from the system
