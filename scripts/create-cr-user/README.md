# Create CR Users

This script creates new CR users, or updates existing ones with new passwords/

### Configuration

Copy `example.input.csv.json` to `input.json`.

Edit the file to add email addresses and names to be created/updated.

> [!NOTE]
> Email addresses must be formatted as `first.last+cr@getcenter.com` or
> they will be rejected.

## Usage

To execute the process, run:

```sh
pnpm run exec
```

This will initiate the script, which will create/update the requested users
and store the results with passwords in `output-prod.json` or `output-stage.json`.

> [!IMPORTANT]
> To provide the new password to the user, send it to their American Express
> email address using the `AEXP Secret` sensitivity level, and do not allow
> forwarding.
