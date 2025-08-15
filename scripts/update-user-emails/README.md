# Update User Emails

The script will first check whether a user with such an email exists and then make a request to the API that will replace the email in two places, in the database and in cognito.

## Getting Started

1. **Install Dependencies**: Run `pnpm i` to install the necessary dependencies.

2. **Provide Input**: Change the `input.json` file.

3. **Build the Script**: Run `pnpm run bundle` to compile the script.

4. **Run the Script**: Execute `pnpm run update` to initiate the script. The script asks which environment you need to use. Type `prod` for the production, and press enter for staging. Then, the script processes each email provided in `input.json`.

## Rollback Process

NO ROLLBACKS!

## Handling Failures

If any users fail, the details are logged in, and a file is written into the root script folder. The script continues processing other users.
