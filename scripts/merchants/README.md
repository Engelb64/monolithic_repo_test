# Merchant-related scripts

See also:

- [merchants-sdk](../../packages/merchants-sdk/README.md)

### Getting Started

1. **Install Dependencies**: Run `pnpm i` to install the necessary dependencies.
2. Ensure you have

## export-prod-merchants

This script exports the production curated merchants and rules to a local `.xlsx` file that you should
then copy/paste into the [Production_Curated_Merchants.xlsx](https://ctrid.sharepoint.com/:x:/s/Engineering/EVuUmi25KhFPoDSDLmgyf8YB-FhWfV-4-0tyiKEuGpXGfQ?e=CmL8gT)
file in Sharepoint. See the first sheet in that document for detailed instructions.

See script's CLI help for usage instructions:

```bash
pnpm export-prod-merchants --help
```

## sync-prod-merchants

This script syncs the production curated merchants to either the `stage` mongodb instance, or to your local one.

See script's CLI help for usage instructions:

```bash
pnpm sync-prod-merchants --help
```

_Note: You may occasionally get a "duplicate key error" when running this script. If you see this, just re-run
it again and it will usually succeed on the second try._

## update-curated-merchants

_If running locally, make sure you run `sync-prod-merchants` first_

This idempotent command migrates curated merchants from the spreadsheet containing the canonical values to production (or to stage/local for testing).

- Download a copy of [Production_Curated_Merchants.xlsx](https://ctrid.sharepoint.com/:x:/s/Engineering/EVuUmi25KhFPoDSDLmgyf8YB-FhWfV-4-0tyiKEuGpXGfQ?e=CmL8gT)
  from Sharepoint.
  - Store in `./Production_Curated_Merchants.xlsx` (the default place the script looks for)
  - **_Make sure to read the instructions on the first sheet in this document, too. These contain important information about syncing the
    merchants back to the spreadsheet after updating the production database._**
- Run `pnpm update-curated-merchants -e ENVIRONMENT`
- _Running this script will occasionally result in some merchants marked for deletion._
  - You can find them with the following Compass query: `{name: /_DELETE$/}`
  - When you have verified that correct records were marked for deletion, use MongoDB Compass to run the following in mongosh and delete
    them permanently:
    ```javascript
    db.Merchant.deleteMany({ name: /_DELETE$/ });
    ```
- Remember to follow the instructions in the spreadsheet for getting the updated merchants merged back into the spreadsheet.
- When running against production, you should also use `sync-prod-merchants` to copy that data to `stage` so ID values stay in sync.

See script's CLI help for usage instructions:

```bash
pnpm update-curated-merchants --help
```
