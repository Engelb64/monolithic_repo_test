# Update Card Default Cost Center

The script updates `defaultCostCenterID` for all cards without this field, using the corresponding user's `defaultCostCenterID` from `UserMappings`.

## Getting Started

1. **Install Dependencies**: Run `pnpm i` to install the necessary dependencies.
2. **Configure Inputs**: Update the `input.json` file with the necessary configuration.
3. **Build the Script**: Run `pnpm run build` to compile the script.
4. **Run the Script**: Execute `pnpm run exec` to initiate the script. It will process cards from the `Cards` collection in MongoDB.

## How It Works

- The script retrieves all cards that do not have `defaultCostCenterID` field.
- The script then retrieves corresponding cardholders with their `defaultCostCenterID` field using the `key` field.
- The script finally updates the `defaultCostCenterID` field for each card with the corresponding cardholder's `defaultCostCenterID`.
