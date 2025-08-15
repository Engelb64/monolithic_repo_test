# Overview

This script is responsible for migrating user integration data from the Spotnana system and ensuring that users are correctly mapped between different organizations. It reads input configuration from a JSON file and updates user records in a DynamoDB table. Additionally, it logs the migration progress and potential issues.

Input Parameters for input.json:

- `env`: Specifies the environment stage to use (e.g., stage or prod).
- `targetOrgId`: The organization ID whose users will be updated.
- `multientityOrgId`: The multi-entity organization ID (if applicable).
- `dryRun`: If set to true, the script will perform a test run without applying any updates to DynamoDB.
