This script updates the integrationInfo.spotnana.externalID field for a DynamoDB user, replacing any inactive Spotnana external ID with the active one.

Input Parameters for input.json:

- `env`: Specifies the environment stage to use (e.g., stage or prod).
- `userIds`: A list of user IDs for the script to process.
- `dryRun`: If set to true, the script will perform a test run without applying any updates to DynamoDB.
