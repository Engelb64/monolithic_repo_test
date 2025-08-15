# Bulk Toggle Toggles

The script allows toggling list of provided toggles for given list of orgIDs.
The script already has list of provided toggles required for travel details GA.

**NOTE**: The toggles should be created globally before running the script.

## Getting Started

1. **Install Dependencies**: Run `pnpm i` to install the necessary dependencies.

2. **Provide Input**: Populate the `input.json` file with the required information including `env`, `orgIDs`, `toggles`, and `isEnabled`.

3. **Build the Script**: Run `pnpm run build` to compile the script.

4. **Run the Script**: Execute `bulk-toggle-toggles` to initiate the script. It will toggle list of provided toggles for each orgID provided in `input.json`.
