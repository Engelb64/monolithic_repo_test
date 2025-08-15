# Create Card Reissue Management

The script creates card reissue management and add a expirationYYMM to organizations

## Getting Started

1. **Install Dependencies**: Run `pnpm i` to install the necessary dependencies.

2. **Provide Input**: Populate the `input.json` file with the required information including `env` and `token`.

3. **Build the Script**: Run `pnpm run build` to compile the script.

4. **Run the Script**: Execute `pnpm run create-reissue-items` to initiate the script. It will process each orgs from MongoDB.

## Handling Failures

If any org fail to roll back, details are logged in a `log-${date}.json` file. The script continues processing other expenses.
