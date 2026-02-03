# Unsync Expenses

The script allows rolling back expenses by setting them to an "approved" status and updating their export information with an error message. It handles both expenses and their splits.

The script doesn't make any changes to the customer's ERP system, so re-exporting items will create duplicate data. It is up to the customer to make sure this data gets cleaned up.

Script can be run with CR credentials.

## Getting Started

1. **Install Dependencies**: Run `pnpm i` to install the necessary dependencies.

2. **Provide Input**: Populate the `input.json` file with the required information including `env`, `expenseIDs`, `login`, `password` and `orgID`. You can use SSO by setting `login` to `sso` and omitting the `password`, and performing an `aws configure sso` before running the script.

3. **Run the Script**: Execute `pnpm run unsync-expenses` to initiate the script. It will process each expense ID provided in `input.json`, attempting to roll back the exports.
   Note: If you get error about self signed certificate, try adding `NODE_TLS_REJECT_UNAUTHORIZED=0` to `unsync-expenses` script in `package.json`

## Rollback Process

- The script retrieves expense details using the provided expense IDs.
- It updates each expense's export information with an error message indicating the rollback.
- Expenses are set to an "approved" status to indicate readiness for re-exporting.

## Handling Failures

If any expenses fail to roll back, details are logged in a `summary.json` file. The script continues processing other expenses.
