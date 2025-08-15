This script updates the default policies for Spotnana organizations to set isManagerApprover: true. Please update the input.json file with the appropriate env and orgIds.

By default, the environment (env) is set to "stage". If you specify an empty array for orgIds, the script will process all organizations with the Spotnana feature enabled.

This script migrates default approvers for the specified organizations. The migrateApprovers parameter in input.json is set to false by default. To initiate the approver sync, you need to set migrateApprovers to true.
