# Sync missing cardIds from Cards table to User entity

The script bulk updates cards data in org for users with missing card ids.

## Getting Started

1. **Install Dependencies**: Run `pnpm i` to install the necessary dependencies.

2. **Provide Input**: Populate the `input.json` file with the required information including `env`, `orgIDs`, `dryRun`.

3. **Build the Script**: Run `pnpm run build` to compile the script.

4. **Run the Script**: Execute `pnpm run dev` to initiate the script. It will process orgID provided in `input.json`.

## Handling Failures

If any user fail to migrate, details are logged in a `log-${date}.json` file. The script continues processing other users.
