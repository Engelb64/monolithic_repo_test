---
sidebar_position: 2
description: Overview of file and folder naming conventions
---

# File & Folder Naming

### Folders

Folders should be in kebab-case (e.g., `my-folder-name`) and be relevant to their intended contents.

### Files

**JavaScript / TypeScript `(.ts, .js)`**

JavaScript and TypeScript files should be in camelCase (e.g., `myFile.ts`) and include a name representative of their contents. Try to avoid generic catch-alls like "utils" or "helpers".

**React component files `(.tsx, .jsx)`**

Files containing react components should be in PascalCase (e.g., `MyReactComponent.tsx`) and exactly match the name of the exported component. This would include not using `index.ts` to export a component named `Footer.tsx`. Do not export more than one component from a given file. Both of these rules are designed to ease the searching and importing of components.

:::info
Always prefer named exports / imports to prevent inconsistent naming of functions or components across the codebase.
:::

**Test Files**

Tests files should end in `.test.` and match the casing for their respective component or function. For a test that covers `<UserForm />` in `UserForm.tsx`, the test file should be named `UserForm.test.tsx`. For a test that covers `costCenters.ts`, the test file should be `costCenters.test.ts`.

**Other file types `(.yml, .json)`**

Other filetypes not described above should be in kebab-case (e.g., `pnpm-lock.yml`).
