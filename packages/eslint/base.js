const disableIfCi = require("./utils/disable-if-ci");
const { files: lintConfigs } = require("./package.json");

const disabledUnicornRules = {
  "unicorn/prefer-regexp-test": "off",
  "unicorn/explicit-length-check": "off",
  "unicorn/filename-case": "off",
  "unicorn/no-array-callback-reference": "off",
  "unicorn/no-array-for-each": "off",
  "unicorn/prefer-switch": "off",
  "unicorn/prevent-abbreviations": "off",
  "unicorn/no-unreadable-array-destructuring": "off",
  "unicorn/prefer-module": "off",
  "unicorn/catch-error-name": "off",
  "unicorn/no-thenable": "off",
  "unicorn/prefer-node-protocol": "off",
  "unicorn/no-array-reduce": "off",
  "unicorn/no-null": "off",
  "unicorn/prefer-object-from-entries": "off",
  "unicorn/no-useless-undefined": "off",
  "unicorn/switch-case-braces": "off",
  "unicorn/better-regex": "off",
  "unicorn/require-array-join-separator": "off",
  "unicorn/no-useless-promise-resolve-reject": "off",
  "unicorn/prefer-dom-node-append": "off",
  "unicorn/prefer-string-replace-all": "off",
  "unicorn/prefer-add-event-listener": "off",
  "unicorn/escape-case": "off",
  "unicorn/no-useless-spread": "off",
  "unicorn/prefer-type-error": "off",
  "unicorn/numeric-separators-style": "off",
};

/** @type {import("eslint").Linter.Config} */
const config = {
  extends: ["turbo", "eslint:recommended", "plugin:unicorn/recommended", "plugin:diff/ci"],
  parser: "@typescript-eslint/parser",
  plugins: ["@typescript-eslint", "promise", "unicorn", "turbo"],
  rules: {
    "no-restricted-syntax": [
      "error",
      {
        selector: "TemplateLiteral:not([expressions.length>0])",
        message: "Do not use backticks without embedded expressions.",
      },
    ],
    // Typescript-eslint rules //
    "@typescript-eslint/no-unused-vars": [
      "error",
      { ignoreRestSiblings: true, destructuredArrayIgnorePattern: "^_", argsIgnorePattern: "^_" },
    ],
    "@typescript-eslint/no-shadow": "error",
    // Eslint Rules //
    "no-constant-binary-expression": "error",
    // Max-params defaults to 3, otherwise pass object
    "max-params": "error",
    "max-classes-per-file": "off",
    // No shadow disabled as it is handled by @typescript-eslint
    "no-shadow": "off",
    "no-param-reassign": ["error", { ignorePropertyModificationsForRegex: ["^draft"] }],
    "require-await": "error",
    "prefer-destructuring": ["error", { object: true, array: true }],
    "no-implicit-coercion": ["error", { allow: ["!!"], disallowTemplateShorthand: true }],
    "object-shorthand": ["error", "properties"],
    "array-callback-return": "error",
    "promise/prefer-await-to-then": "error",
    "no-void": ["error", { allowAsStatement: true }],
    "no-duplicate-imports": "error",
    "lines-between-class-members": [
      "error",
      "always",
      {
        exceptAfterSingleLine: true,
      },
    ],
    "@typescript-eslint/return-await": "off",
    // Plugin rules //
    "turbo/no-undeclared-env-vars": "off",
    "unicorn/prefer-at": "error",
    // We are using unicorn/recommended, these are the rules we are disabling from that style guide
    ...disabledUnicornRules,
  },
  overrides: [
    // TypeScript Specific Rules
    {
      files: ["**/*.ts", "**/*.tsx"],
      plugins: ["typescript-sort-keys"],
      extends: [
        "plugin:@typescript-eslint/recommended-type-checked",
        "plugin:@typescript-eslint/stylistic-type-checked",
        "plugin:typescript-sort-keys/recommended",
      ],
      rules: {
        "typescript-sort-keys/interface": [
          "error",
          "asc",
          { caseSensitive: true, natural: true, requiredFirst: true },
        ],
        "typescript-sort-keys/string-enum": "off",
        // use "type" imports when applicable
        "@typescript-eslint/consistent-type-imports": ["error", { prefer: "type-imports" }],
        // Warn temporarily for migrations
        "@typescript-eslint/no-unsafe-call": disableIfCi("warn"),
        "@typescript-eslint/no-unsafe-member-access": disableIfCi("warn"),
        "@typescript-eslint/no-unsafe-assignment": disableIfCi("warn"),
        "@typescript-eslint/no-unsafe-argument": disableIfCi("warn"),
        "@typescript-eslint/no-unsafe-return": disableIfCi("warn"),
        // Modified rules for @typescript-eslint style configs
        "@typescript-eslint/prefer-nullish-coalescing": "off",
        "@typescript-eslint/consistent-type-definitions": ["error", "type"],
        "@typescript-eslint/no-unnecessary-type-assertion": "off",
      },
    },
    // JavaScript Specific Rules
    {
      files: ["**/*.js", "**/*.jsx"],
      extends: ["plugin:@typescript-eslint/recommended", "plugin:@typescript-eslint/stylistic"],
      rules: {},
    },
    {
      files: lintConfigs,
      rules: {
        "@typescript-eslint/no-var-requires": "off",
      },
    },
  ],
  env: {
    "shared-node-browser": true,
    node: true,
  },
  ignorePatterns: [
    "**/coverage/**",
    "**/.eslintrc.cjs",
    "**/*.config.js",
    "**/*.config.cjs",
    ".next",
    "dist",
    "build",
    "pnpm-lock.yaml",
    "**/sst-env.d.ts",
    "**/swaggerTypes.ts",
  ],
  reportUnusedDisableDirectives: true,
};

module.exports = config;
