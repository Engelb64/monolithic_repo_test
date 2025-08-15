# Permissions script

This script is used to manage permissions for the Center platform. It loads the permissions from the `input` directory and then applies them to the appropriate DB collection.

## Inputs

The `inputs/*.json` files are meant to be curated by hand, with their permissions and roles organized by service.

### File structure

- The permissions are structured in the `input` directory. There are two types of records in the
  json files: `role` and `permission`.
- The `role` records represent roles used in the Center platform, and contain a list of permissions.
  - You will notice that there are multiple roles with the same name spread across different files.
    These will be merged when permissions are uploaded.
- The `permission` records are the exact permissions that are used in the Center platform. They have
  a list of routes that are accessible by the user, or a list of mappings (often referencing multiple
  services) that contain paths, http methods, etc.
  - permission names should be unique across the entire input set.

### Keeping files/PRs clean

To keep these tidy and ensure cleaner PRs, the following script uses `jq` to ensure the keys and
array values in the json files are sorted and do not include duplicate array entries:

```bash
cd input
for file in *json; do
  jq --sort-keys 'walk(if type == "array" then sort_by(if type == "string" then . else .entityType, .name, .service, .method end) | unique else . end)' "$file" > "$file.new" \
    && mv -f "$file.new" "$file"
done
pnpm run format --write
```

## How to use audit-permissions

Audit is a manual reconciliation process to recover from people editing
the production permissions records by hand:

- Run `pnpm run audit-permissions`.
  - hint: try `pnpm run audit-permissions | pbcopy` and then paste the output into a text editor.
- Fix discrepancies.
  - Most of these will be additions to `inputs/*.json` but occasionally
    may require manual changes to prod dynamodb.
- Repeat until the report comes back empty.

## How to use migrate-permissions

> [!WARNING]
>
> This does not work. The script will return an error telling you to read this warning.
>
> migratePermissions has not been updated to work with:
>
> - multi-service permissions with `mappings`
> - groot permissions also present in the database
>
> To update permissions:
>
> - Update the permissions in `inputs/*.json`
> - Create a PR and use the PR comments to explain the changes you will make to stage/prod dynamodb
> - After approval, make the changes to dynamodb
> - Run `pnpm run audit-permissions` and verify that your changes are correct
> - Repeat until everything is good
> - Merge your PR

1. Make sure that you have updated the `input` directory with the latest permissions
   (see instructions above for `audit-permissions`). Each file contains a list of permissions that are used in particular service
2. Build and run the script by running `pnpm run migrate-permissions` in the scripts/auth directory.

In result, the script will apply the permissions to the appropriate DB collection.
