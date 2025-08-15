# Fix missing spenders

## How it works

It adds missing spenders on cost centers for the org. If cost centers exist on the user but the user (spender) doesn't exist on the cost center
The script was built for FIR-526

## Getting Started

1. **Install Dependencies**: Run `pnpm i` to install the necessary dependencies.

2. **Provide Input**: Populate the `input.json` file with the required information

3. **Build the Script**: Run `pnpm run build` to compile the script.

4. **Run the Script**: Execute `pnpm run fix-spenders` to initiate the script.

5. **Results**: Script outputs its results to console.
