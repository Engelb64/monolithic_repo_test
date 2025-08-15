# Organization Update Pre-Canned Roles

## Overview

This project automates the process of verifying and updating predefined roles (including the "FM" role) for organizations using an AWS-based infrastructure. It fetches a list of organizations, checks if they already have the FM role, and updates them accordingly in batches. The implementation leverages AWS Lambda and API Gateway for invoking services and ensures error handling and logging.

## Features

- **Fetch Organizations**: Retrieves a list of all organizations using an API call.
- **Role Verification**: Checks if an organization already has the FM role.
- **Batch Processing**: Efficiently updates organizations in batches of 5 to prevent API throttling.
- **Error Handling & Logging**: Uses `@scripts/file-logger` for structured logging and error reporting.
- **Retry Mechanism**: Uses `sendWithRetry` to handle transient failures when invoking AWS services.

## Project Structure

```
├── src/
│   ├── index.ts               # Main execution file
│   ├── utils/
│   │   ├── invoker.ts         # Utility for API invocation with retry logic
│   ├── types.ts               # Type definitions for the project
│   ├── input.json             # Configuration file for environment variables
├── package.json               # Project dependencies and scripts
├── tsconfig.json              # TypeScript configuration
├── .eslintrc.js               # ESLint configuration
└── README.md                  # Documentation
```

## Usage

To execute the process, run:

```sh
pnpm run exec
```

This will initiate the script, which will:

1. Fetch all organizations.
2. Identify organizations missing the FM role.
3. Process updates in batches.
4. Log the results.

### Configuration

Modify `input.json` to set the appropriate environment and slot:

```json
{
  "env": "dev",
  "slot": "default"
}
```

## Scripts

- **Build the project:**
  ```sh
  pnpm run build
  ```
- **Check TypeScript types:**
  ```sh
  pnpm run typecheck
  ```
- **Lint the project:**
  ```sh
  pnpm run lint:all
  ```
- **Format files:**
  ```sh
  pnpm run format
  ```

## Error Handling

Errors encountered during the process will be logged with organization details. If an API call fails, the system will retry before logging the failure.

## Dependencies

- **Lodash**: For data manipulation.
- **AWS SDK**: To interact with AWS services.
- **Scripts File Logger**: For logging actions and errors.
- **Zod**: For input validation.
- **TypeScript**: Ensures type safety.

## License

This project is licensed under the ISC License.

## Author

[Vithor Varela](mailto:vithor.varela@getcenter.com)
