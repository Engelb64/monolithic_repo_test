# Overview

This script is responsible for cleaning up list values in OpenSearch by identifying and deleting records that match specified names and organization IDs. It reads input configuration from a JSON file (input.json), retrieves matching records from OpenSearch, and deletes them based on predefined conditions. The script also includes logging for tracking progress and identifying issues.

Input Parameters for input.json:

- `env`: Specifies the execution environment.
- `orgid`: The organization ID for filtering list values.
- `listValuesIndex`: The OpenSearch index where list values are stored.
- `namesList`: An array of names to search for in OpenSearch.
- `listItemIDs`: An array of list item IDs to search for in OpenSearch.
- `fieldID`: The field ID for filtering list values.
- `elastic`: OpenSearch connection details.
- `dryRun`: If set to true, the script will perform a test run without applying any updates to DynamoDB.
