---
sidebar_position: 2
description: Linting configuration setup
---

# Linting

## ESlint

We rely on [ESlint](https://eslint.org/) for catching errors in JavaScript and TypeScript code. ESlint is setup via a cascading hierarchy of rules that extend from a base config and branch into more specific leaf configs that hold rules appropriate for more specific use cases.

:::tip
For a better developer experience we recommend installing both [`eslint`](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) and [`prettier`](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode) plugins for your code editor if available.
:::

### Enforcement

Due to code that was written before many of our lint rules were introduced, we only enforce lint rules in CI for lines of code changed. However, all errors and warnings will be seen locally if you have the ESlint plugin.

### Linting Locally

Running `pnpm lint` within your respective package will mimic what is checked in CI and only surface errors for lines of code changed. To see **all** errors run `pnpm lint:all` within your respective directory. Running these commands at the root of the monorepo will similarly check all packages using [turborepo](https://turbo.build/). Please do not disable rules with `eslint-disable` unless absolutely necessary, in which case include a comment above.

ESlint rule configurations are located in the [`@core/eslint-config`](https://github.com/touchstone-id/core/tree/03b29e03d1ac520cef5d1eb258a0259f0fcf5904/packages/eslint) package.

### Rule hierarchy

```mermaid
graph TD
    base.js --> node.js
    base.js --> react.js
    node.js --> a[@repo/some-node-package package.json]
    react.js --> b[@repo/some-react-package package.json]
```

### Adding a new package

It is important to make sure any newly added packages have the proper linting configuration setup in `package.json`.

- Add monorepo lint package in devDependencies.

```json
"devDependencies": {
    "@core/eslint-config": "workspace:*",
```

- Include these two scripts:

```json
"lint:all": "eslint .",
"lint": "CI='true' ESLINT_PLUGIN_DIFF_COMMIT='HEAD' eslint . --fix --cache --cache-location
```

- Add eslint configuration.

```json
"eslintConfig": {
  "root": true,
  "parserOptions": {
    "project": "./tsconfig.json",
    "sourceType": "module"
  },
  "extends": [
    // Change to be appropriate configuration to extend from
    "@core/eslint-config/node"
  ]
},
```

# Stylelint

Style linting for frontend projects is handled with [stylelint](https://stylelint.io/).

Stylelint rule configurations are located in the [`@core/stylelint-config`](https://github.com/touchstone-id/core/tree/03b29e03d1ac520cef5d1eb258a0259f0fcf5904/packages/stylelint) package.

### Adding a new frontend package

It is important to make sure any newly added packages have the proper linting configuration setup in `package.json`.

- Add monorepo lint package in devDependencies.

```json
"devDependencies": {
    "@core/stylelint-config": "workspace:*",
```

- Include these three scripts:

```json
"lint:all": "eslint .",
"lint:styles": "stylelint 'src/**/*.{jsx,js,ts,tsx,css,scss}' --cache --cache-location 'node_modules/.cache/.stylelintcache'",
"lint": "CI='true' ESLINT_PLUGIN_DIFF_COMMIT='HEAD' eslint . --fix --cache --cache-location 'node_modules/.cache/.eslintcache' && pnpm lint:styles --fix",
```

- Add `.stylintrc.json` to the root of your respective frontend package and extend appropriate config.

```json
{
  "extends": ["@core/stylelint-config/base"]
}
```
