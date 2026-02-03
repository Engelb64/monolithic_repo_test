# Update Mileage Reimbursement Rate Script

## Purpose

This script is designed to update the default mileage reimbursement rate used in the Mileage form. The reimbursement rate is updated annually based on the rate defined by the IRS. For organizations that have defined their own custom reimbursement rate, this script ensures their values remain unchanged.

## How to Use

### Prerequisites

- Ensure you have the necessary access to execute the script in the desired environment.
- Prepare an `input.json` file based on the supplied `example.input.json`.

### Configuration

1. **Create the Input File**:
   - Copy the provided `example.input.json` and save it as `input.json`.
   - Update the file with the following fields:
     - `env`: Set this to either `stage` or `prod` based on the target environment.
     - `newRate`: Enter the new mileage reimbursement rate as defined by the IRS.
     - `dryRun`: Set to `true` to simulate the update without making changes, or `false` to apply the changes.

### Running the Script

1. Ensure you are in the directory containing the script and the configured `input.json` file.
2. Execute the following from within this script's directory:
   ```bash
   pnpm run build
   pnpm run update-mileage-form
   ```

### Example Input

Here is an example of how the `input.json` file should look:

```json
{
  "env": "stage",
  "newRate": 70,
  "dryRun": true
}
```

### Notes

- **Dry Run Mode**: It is recommended to use `dryRun: true` initially to verify the changes that would be applied.
- **Custom Rates**: The script will not overwrite any custom reimbursement rates defined by organizations.
