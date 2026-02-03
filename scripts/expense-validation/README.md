# Expense Validation scripts

Use this script to get expenses by `orgId + idMatchNumber` to check if there are indeed any missing/duplicated expenses. Script bypasses API GW and does not require CR credentials, but requires AWS IAM permission to invoke `expenses` lambda instead.

## Expense validation

Whenever we're getting notification in `#expense-validation` slack channel, somebody have to go and check on those expenses. Most of the time there are false positives, but sometimes it can be a missing expense or a duplicate.
To get exact validation errors you need to go to AWS Console -> CloudWatch Logs Insights and query `/aws/lambda/expense-verifier-v3-0-prod` log group with

```
fields meta.orgID, meta.idMatchNumber, meta.postedDateTime, meta.amountDue, meta.expenseAmount, meta.approvalCode
| filter logLevel = "ERROR"
| sort meta.orgID desc, meta.idMatchNumber desc
```

It will show you something something like this
| meta.orgID | meta.idMatchNumber | meta.postedDateTime | meta.amountDue | meta.expenseAmount | meta.approvalCode |
| --- | --- | --- | --- | --- | --- |
| 5fede53b-6d8a-4c13-8004-958ccbaa8aa2 | 04HJ8WXK41 | 2024-12-07 06:32:19 | 22771 | 53101 | 310005 |

---

You can then use this information to run the script and verify the expense.

## Viewing AC29 records

To see how many records there were for specific idMatchNumber in AC29 file open AWS Console -> CloudWatch Logs Insights and query `/aws/lambda/acxscraper-v3-0-prod` log group with:

```
"Found Expense summary" "04HJ8WXK41"
| fields meta.amountDue, meta.idMatchNumber, meta.controlNumber, meta.postedDateTime
```

This will show relevant information from all matching record parsed from AC29 file. You can

## Locating AC29 file (older technique, skip unless completely necessary)

Before running script you need to look into AC29 file, because error in expanse validation channel does not include all records from AC29 with this `idMatchNumber`.
To locate AC29 file name you need to go to AWS Console -> CloudWatch Logs Insights and query `/aws/lambda/acxscraper-v3-0-prod` log group with

```
"<idMatchNumber>"
```

where you need to substitute your `idMatchNumber`.

This will show you some records. Take `requestid` from any record (these should all be the same) and make following query now substituting `requestid`.

```
"Published data from item ac29/" "<requestid>"
```

Copy name of the file from found string.
Go to `/ac29` folder inside `cid-credit-statements` S3 bucket. Search for previously found file nameand download the file.
Open downloaded file in text editor and search for you `idMatchNumber` inside the file.
This will give you how many expenses there are with this `idMatchNumber` and you can check details of these expenses.

There are few important pieces of information you can find in AC29 records of `1001` type (record type is denoted by its first 4 digits), e.g.:

> **1001**4184555MAG625 M-39J DEZSG DC8408400100000000Y250411235959**25041207461**0000000000000000N250413000000F51027974**000281059** **548336** F**00000030452**000000000000000NXXXXXXXXXXXX0098MC901 04HJ6L2JKQ000000000051NNN11110010001100000000000000000000000000000000 N 000000000000000000000000000000000 0000000 N 000000000000000000 UNK000000000000000000A394N22W2C6 DEZSG

Highlighted are (in order): `recordType`, `postedDateTime`, `controlNumber`, `approvalCode`, `amount` (in pennies)

## Script Usage

- First copy `options.json.example` to `options.json`, use this file to set `search.orgId` and `search.idMatchNumber` variables for the script
- Update `options.json` with values from CloudWatch, `search.orgId` and `search.idMatchNumber` are required, `search.amount` and `search.date` are optional
- Make sure your AWS SSO credentials are up to date. See [`aws sso configure`](./aws-sso.md)
- When on Amex Laptop, make sure you are using Authenticated proxy and not a default anonymous proxy
- Run the script using `AWS_SDK_LOAD_CONFIG=1 AWS_PROFILE=core pnpm run search`

## Judgement Call

Look through scripts output to see if expense exists and not duplicated. Expense must be settled - `postedDateTime` not null and transaction type one of POST/CREDIT/REVERSAL (in `relatedTransaction.id`). `amount` and `postedDateTime` must match CloudWatch Logs output.
If there is no expense that matches to what we're looking for - it is a missing expense and must be restored.

If record seems to be duplicated - check fingerprints. Sometimes there can be valid multiple expenses created at the same second. Fingerprints are unique, if fingerprints on two (or more) expenses match - those are duplicates and must be removed. To decide which one must remain look at `status` and `eventsCount`. If both expenses have the same `status` - keep one with higher `eventsCount`. Otherwise keep expense with "higher" status (posted > approved > submitted > unsubmitted).

## Removing Duplicates

- Add all expenses you want to remove to `options.json` `remove` array as `{ "orgId": org-uuid, "expenseId": expense-uuid }`
- Make sure your AWS SSO credentials are up to date. See [`aws sso configure`](./aws-sso.md)
- When on Amex Laptop, make sure you are using Authenticated proxy and not a default anonymous proxy
- Run the script using `AWS_SDK_LOAD_CONFIG=1 AWS_PROFILE=core pnpm run delete`
- Run search again for those idMatchNumbers to confirm that all dups are now gone

\* Reconsider Removal? (as in "oh crap, i didn't want to remove _that_")
To undo expense removal you have to login into MongoDB, find removed expense by id and remove `_deleted` flag from it.

## Restore Missing Expenses

- Open Cloudwatch Logs Insights and query `/aws/lambda/transactions-v3-0-prod` log group with

```
fields @timestamp, @message
| filter meta.data.body.elements.0.idMatchNumber = "{idMatchNumber-of-missing-expense}"
```

- If you have too many results you can narrow down by adding more filters, like `meta.data.body.elements.0.postedAmount`;
- Once you find a webhook for the missing expense in logs - export it to JSON (`Export results` -> `Copy table to clipboard (JSON)`) and paste to `options.json` `restore` section
- Make sure your AWS SSO credentials are up to date. See [`aws sso configure`](./aws-sso.md)
- When on Amex Laptop, make sure you are using Authenticated proxy and not a default anonymous proxy
- Run the script using `AWS_SDK_LOAD_CONFIG=1 AWS_PROFILE=core pnpm run restore`
- Run search again to confirm that expense is restored and visible
