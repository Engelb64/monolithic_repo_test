# Decommission users in orgs

The script sets the `loginDecommissioned` flag on users in decommissioned orgs
and removes the decommissioned org from their Frontegg config, so multi-entity
users are not prevented from logging into their still-enabled org.

## Output

The script prints status messages as it decommissions each org/user. After this
finishes, it will export a more detailed report of API responses to the file
provided via the `outputPath` set in `input.json`.

## Getting Started

1. **Install Dependencies**: Run `pnpm i` to install the necessary dependencies.

2. **Provide Input**: Populate the `input.json` file with the required information:

   - `env`: Set to `prod` or `stage`.
   - `dryRun`: when true, will not make changes.
   - `undo`: when true, will attempt to undo a decommission. Should only be used
     for undoing changes used while testing.
   - `outputPath`: output file path, relative to this directory.
   - `orgIDs`: list of orgIDs to decommission. Leave empty if you only want users.
   - `userIDs`: list of userIDs to decommission. Leave empty if you only want orgs.

3. **Run the Script**: Execute `pnpm run exec` to initiate the script. It will process orgIDs
   and/or userIDs provided in `input.json`.

## Handling Failures

Failures will be reported in the JSON printed to the console at the end of the script run.
