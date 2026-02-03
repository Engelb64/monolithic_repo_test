# Organization Export

## Overview

This package automates the CX process of exporting customer org data for multiple orgs.

This is based on the python scripts used by the CX team, which are tedious to run for
more than one organization because they have to log into each org individually in order
to retrieve a valid session token.

### Configuration

Copy `example.input.csv` to `input.csv`.

This isn't really a csv file (you can comment lines out with `#` or `//` characters)
but a list of orgID values, with one on each line.

## Usage

To execute the process, run:

```sh
pnpm run exec
```

This will initiate the script, which will store the exported JSON files in per-org
subdirectories inside the `output/` directory.
