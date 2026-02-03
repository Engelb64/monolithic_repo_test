/** @type {import('eslint').Linter.Config} */
const config = {
  extends: ["./react.js", "plugin:@next/next/recommended"],
  rules: {
    "@next/next/no-html-link-for-pages": "off",
  },
};

module.exports = config;
