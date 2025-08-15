# Intacct, NetSuite, and QuickBooks Online ERP Access Scripts

This folder contains scripts developed to access the ERP systems Intacct, NetSuite, and QuickBooks Online (QBO) using `center` user credentials.

## Scripts:

1. **intacct.ts**: Script to access Intacct. `pnpm run intacct`

2. **netsuite.ts**: Script to access NetSuite. `pnpm run netsuite`

3. **qbo.ts**: Script to access QuickBooks Online (QBO). `pnpm run qbo`

4. **base/findMissingDimensions.ts**: Script to find all dimensions that haven't been synced. `pnpm run findMissingDimensions`

5. **base/addMissingDimensions.ts**: Script to create list items from dimensions that haven't been synced. `pnpm run addMissingDimensions`

6. **fixDuplicateVendors.ts**: Script to resolve vendors that have duplicate names `pnpm run vendor`
   Note: This script does NOT need the `centerLoginID` filled out in `inputs/base.json`, but needs orgID and env. Currently, this also needs `vendors.txt` filled in with the invalid vendor IDs (directions are in `fixDuplicateVendors.ts`).

7. **findFieldsWithoutExternalIDs.ts**: Script to find list items in an Expense Field that's mapped to a specific ERP dimension.

8. **fixExternalIDs.ts**: Script to adds the `externalID` property in identified item list with the script `findFieldsWithoutExternalIDs`.


## Usage:

Before using each respective script, make sure to set the `env`, `loginID`, and `orgID` in the `inputs/base.json` file.

Example:

```
{
  "env": "stage",
  "centerLoginID": "fm-sage@centerid.com",
  "orgID": "dd433ce1-ebae-46ce-828a-9401074a40eb"
}
```

### Connector specific scripts:

#### intacct.ts, netsuite.ts, qbo.ts

Modify the script to call the appropriate method on the connector (such as getting accounts, departments, etc.).

### Base scripts:

#### 1. base/findMissingDimensions.ts

Before using script, make sure to set the `dimension` and `sinceDate` in the `inputs/findMissingDimensions.json` file.

Example:

```
{
  "dimension": "projects",
  "sinceDate": "2024-02-30T17:18:01.636Z"
}
```

As a result, the script will create a file inputs/missingDimensions.json with a list of all dimensions that exist in ERP but do not exist in the Center.

#### 2. base/addMissingDimensions.ts

Before using script, make sure to set the `fieldID` and `missingDimensions` in the `inputs/missingDimensions.json` file.

Note: You can use the `base/findMissingDimensions.ts` script to generate this file, or fill in the required values yourself.

Example:

```
{
  "fieldID": "c60360a4-6715-4e85-b059-4dedcce62cc0",
  "missingDimensions": [
    {
      "name": "Test",
      "externalID": "10612",
      "isDeleted": false
    }
  ]
}
```
