# Dwolla Scripts

## Unsync Expenses

The script sets fields.reimbursement.scheduledPaymentDateTime value for provided reimbursement expenses.

### Getting Started

1. **Install Dependencies**: Run `pnpm i` to install the necessary dependencies.

2. **Provide Input**: Populate the `input.json` file with the required information including `env`, `expenseIDs`, `dateToEvalFrom`, `dryRun`.

3. **Build the Script**: Run `pnpm run build` to compile the script.

4. **Run the Script**: Execute `pnpm run fix-erroneous-expenses` to initiate the script. It will process each expense ID provided in `input.json`.

## Handling Failures

If any expenses fail to roll back, details are logged in a `log-${date}.json` file. The script continues processing other expenses.

## Daily Reimbursement Job

This daily job runs via the `dwolla-v3-0-prod-DailyReimbursementBatchEventBridg-1B11JDBZTRYL5` EventBridge schedule (managed via pulumi),
and inserts records into the `cid-prod-dwolla-org-sub-batch` for each org with reimbursements enabled.

### Redrive daily reimbursement for one specific org

We do not have a tool to do this, but if there is a problem that can't wait for the daily task, you can manually insert a message into
the `cid-prod-dwolla-org-sub-batch` SQS queue of the following format:

```json
{
  "type": "DwollaOrgSubBatch",
  "body": {
    "orgID": "< ORG ID GOES HERE >",
    "batchID": "< RANDOM UUID GOES HERE >"
  }
}
```
