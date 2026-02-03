const disableIfCi = require("./utils/disable-if-ci");

/** @type {import("eslint").Linter.Config} */
const config = {
  extends: ["./base", "prettier"],
  rules: {
    "@typescript-eslint/no-unnecessary-type-assertion": "off",
    // Off temporarily for migrations
    "@typescript-eslint/no-explicit-any": disableIfCi("warn"),
    // Disabled as this auto-fixes and surfaces type errors
    "@typescript-eslint/dot-notation": "off",
    "@typescript-eslint/naming-convention": [
      "error",
      {
        selector: "variable",
        types: ["function"],
        format: ["camelCase"],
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
    "unicorn/no-static-only-class": "off",

    // Ban imports
    "no-restricted-imports": [
      "error",
      {
        name: "@core/feature-flags/src/clients",
        message: "Please use the server import, @core/feature-flags/src/server.",
      },
      {
        name: "@core/feature-flags/clients",
        message: "Please use the server import, @core/feature-flags/src/server.",
      },
    ],
  },
  ignorePatterns: ["node_modules/*", "**/scripts/*", "./node_modules/**", "**/node_modules/**"],
};

module.exports = config;
