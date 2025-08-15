# Fix Price Miscalculations for Smart Receipts

The script fixes Unit Price Miscalculations for Smart Receipts

## Getting Started

1. **Install Dependencies**: Run `pnpm i` to install the necessary dependencies.

2. **Provide Input**: Populate the `input.json` file with the required information including `env` and `orgIDs`.

3. **Build the Script**: Run `pnpm run build` to compile the script.

4. **Run the Script**: Execute `pnpm run regen-smart-receipts` to initiate the script. It will retrieve expenses with Smart Receipts for the specified time range for each provided organization and check the price information for each item to identify unit price miscalculations. If any miscalculations are found, the record will be updated with the correct amount, and a new smart receipt will be generated.
