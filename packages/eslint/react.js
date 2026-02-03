const { resolve } = require("node:path");
// Warnings are errors in CI
const WARNING_LOCAL_ERROR_CI = process.env.CI === "true" ? "error" : "warn";
const project = resolve(process.cwd(), "tsconfig.json");

/** @type {import('eslint').Linter.Config} */
module.exports = {
  env: {
    node: false,
    browser: true,
    jest: true,
    es6: true,
  },
  extends: [
    "./base.js",
    "airbnb",
    "airbnb-typescript",
    "plugin:react/recommended",
    "plugin:import/recommended",
    "plugin:import/typescript",
    "plugin:react/jsx-runtime",
    "plugin:react-hooks/recommended",
    "plugin:jsx-a11y/recommended",
    "plugin:jest/recommended",
    "plugin:tailwindcss/recommended",
    "prettier",
  ],
  settings: {
    "import/resolver": {
      typescript: {
        project,
      },
    },
  },
  plugins: [
    "react",
    "react-hooks",
    "jsx-a11y",
    "testing-library",
    "function-name",
    "prefer-arrow-functions",
  ],
  overrides: [
    {
      // Test specific rules
      files: ["**/__tests__/**/*.[jt]s?(x)", "**/?(*.)+(spec|test).[jt]s?(x)"],
      plugins: ["jest"],
      extends: ["plugin:testing-library/react"],
      rules: {
        "jest/expect-expect": "warn",
        "jest/no-disabled-tests": "warn",
        "testing-library/no-container": "warn",
        "testing-library/no-manual-cleanup": "off", // this rule is just wrong
        "testing-library/no-node-access": "warn",
        "testing-library/no-wait-for-multiple-assertions": "off",
        "testing-library/no-wait-for-side-effects": "warn",
        "testing-library/prefer-presence-queries": "off",
        "testing-library/prefer-screen-queries": "warn",
        "testing-library/prefer-user-event": "warn",
        "jest/no-focused-tests": "error",
        "jest/no-mocks-import": "off",
        "jest/no-alias-methods": "off",
        "jest/prefer-lowercase-title": [
          "error",
          { ignoreTopLevelDescribe: true, allowedPrefixes: ["<"] },
        ],
      },
    },
  ],
  rules: {
    // React rules //
    // TS is ensuring we pass a proper button type
    "react/button-has-type": "off",
    "react/jsx-fragments": "error",
    "react/jsx-key": [
      "error",
      {
        checkFragmentShorthand: true,
        checkKeyMustBeforeSpread: true,
        warnOnDuplicates: true,
      },
    ],
    "react/no-array-index-key": "error",
    "react/no-children-prop": "error",
    "react/jsx-no-script-url": "error",
    "react/prefer-stateless-function": "error",
    "react/display-name": "off",
    "react/no-danger": "error",
    "react/no-unused-prop-types": "error",
    "react/prop-types": "off",
    "react/no-unstable-nested-components": ["error", { allowAsProps: true }],
    "react/jsx-pascal-case": "error",
    "react/jsx-props-no-spreading": "warn",
    "react/destructuring-assignment": "error",
    "react-hooks/rules-of-hooks": "error",
    "react-hooks/exhaustive-deps": "error",
    "react/function-component-definition": [
      "error",
      {
        namedComponents: "arrow-function",
        unnamedComponents: "arrow-function",
      },
    ],
    "react/require-default-props": "off",
    "react/no-unknown-property": "error",
    "react/jsx-no-useless-fragment": ["error", { allowExpressions: true }],
    "react/forbid-prop-types": "off",
    // Eslint rules //
    "max-classes-per-file": "off",
    "no-console": WARNING_LOCAL_ERROR_CI,
    "no-debugger": WARNING_LOCAL_ERROR_CI,
    "no-alert": WARNING_LOCAL_ERROR_CI,
    "no-continue": "off",
    "no-plusplus": ["error", { allowForLoopAfterthoughts: true }],
    "no-underscore-dangle": "off",
    "id-length": ["error", { min: 2, exceptions: ["i", "e", "_", "x", "y", "j"] }],
    "arrow-body-style": "off",
    "prefer-arrow-functions/prefer-arrow-functions": [
      "error",
      {
        allowNamedFunctions: true,
      },
    ],
    // Plugin rules //
    "jsx-a11y/label-has-associated-control": ["error", { controlComponents: ["Select"] }],
    "import/no-extraneous-dependencies": "off",
    "import/no-unresolved": [2, { ignore: ["^@theme", "^@docusaurus", "^@site"] }],
    // Import ordering is handled by prettier
    "import/order": "off",
    "import/prefer-default-export": "off",
    "import/extensions": [
      "error",
      "ignorePackages",
      {
        js: "never",
        jsx: "never",
        ts: "never",
        tsx: "never",
      },
    ],
    "function-name/starts-with-verb": [
      "error",
      {
        whitelist: [
          "calc",
          "mock",
          "contact",
          "increment",
          "decrement",
          "component",
          "sanitize",
          "unmask",
          "nullify",
          "refetch",
          "lookup",
          "prioritize",
          "email",
          "deactivate",
          "onboard",
          "objectify",
          "upsert",
        ],
      },
    ],
    "@typescript-eslint/return-await": "off",
    "@typescript-eslint/naming-convention": [
      "error",
      {
        selector: "variable",
        filter: "__typename",
        format: null,
      },
      {
        selector: "variable",
        types: ["function"],
        format: ["camelCase", "PascalCase"],
        leadingUnderscore: "allow",
      },
      {
        selector: "variable",
        types: ["boolean", "number", "string", "array"],
        format: ["camelCase", "UPPER_CASE"],
        leadingUnderscore: "allow",
      },
      {
        selector: "typeLike",
        format: ["PascalCase"],
      },
    ],
    // Ban imports
    "no-restricted-imports": [
      "error",
      {
        name: "@core/feature-flags/src/server",
        message: "Please use the client import, @core/feature-flags/client.",
      },
    ],
  },
};
