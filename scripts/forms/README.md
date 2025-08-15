# Forms-Related Scripts

## Backup

Creates a back-up of the forms and sections of an organization
Run with `npm run backup`.
It stores data on the `output` folder.
To use, update `input.json` to change `env` and `orgIDs`.
Originally from https://github.com/touchstone-id/cloud/tree/develop/util-scripts/write-backup-form

## Batch Form migration

Checks for updates in standard sections/forms and applies them to the list of provided orgs

### Getting Started

1. **Install Dependencies**: Run `pnpm i` to install the necessary dependencies.

2. **Provide Input**: Populate the `input.json` file with the required information including `env`, `orgIDs` and `dryRun`

3. **Build the Script**: Run `pnpm run build` to compile the script.

4. **Run the Script**: Execute `pnpm run sync-travel-forms` to initiate the script.

5. **Results**: Script outputs its results at `sync_forms.txt`.

Originally from https://github.com/touchstone-id/cloud/tree/develop/util-scripts/travel/sync-travel-forms

## Migrate Refresh List Fields

Checks for updates in standard sections/forms and applies them to the list of provided orgs

### Getting Started

1. **Install Dependencies**: Run `pnpm i` to install the necessary dependencies.

2. **Provide Input**: Populate the `input.json` file with the required information including `env`, `orgIDs` and `dryRun`

3. **Build the Script**: Run `pnpm run build` to compile the script.

4. **Run the Script**: Execute `pnpm run migrate-refresh-list-fields` to initiate the script.

5. **Results**: Script outputs its results at `migrate-refresh-list-fields`.
