---
sidebar_position: 3
description: Formatting setup and configuration
---

# Formatting

Formatting is handled through [prettier](https://prettier.io/)

:::tip
For a better developer experience we recommend installing [`prettier`](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode) plugin for your code editor if available.
:::

Eslint rule configurations are located in the [`@core/prettier-config`](https://github.com/touchstone-id/core/blob/03b29e03d1ac520cef5d1eb258a0259f0fcf5904/packages/prettier/index.js) package.

Formatting whenever possible should be handled by prettier as it is more performant than eslint. Eslint's primary role should be surfacing linting errors and not formatting code.

### Adding a new package

It is important to make sure any newly added packages have the proper linting configuration setup in `package.json`

- Add monorepo lint package in devDependencies

```json
"devDependencies": {
    "@core/prettier-config": "workspace:*",
```

- Include the format script and adjust file extensions as needed

```json
"format": "prettier --check \"**/*.{js,cjs,mjs,jsx,ts,tsx,md,json}\" \"!**/*.d.ts\" --ignore-path ../../.gitignore  --ignore-path ../../.prettierignore",
```
