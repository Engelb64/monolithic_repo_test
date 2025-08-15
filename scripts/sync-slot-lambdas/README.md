# sync-slot-lambdas

Sync the lambda versions of your slot with the `stable` alias.
This is a _lot_ faster than re-deploying everything.

## Usage

Make sure you have `PULUMI_STAGE` set to your slot in your `.env` file.
This script will fail with an error if you have it misconfigured or pointing at `stable`.

```bash
pnpm run sync-slot-lambdas
```

Options:

- `--dry-run`
  - Report on changes but do not perform updates
- `--force`
  - Force downgrade of slot functions that are newer than `stable`
