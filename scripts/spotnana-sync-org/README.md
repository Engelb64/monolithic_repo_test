This script synchronizes users from the Center app with their assigned Spotnana organization. If an organization's external ID has changed, we need to update the integration information by replacing the old organization’s IDs with those of the new organization.

Input Parameters for input.json:

- `env`: Specifies the environment stage to use (e.g., stage or prod).
- `orgIDs`: A list of org IDs for the script to process.
- `dryRun`: If set to true, the script will perform a test run without applying any updates to DynamoDB.
