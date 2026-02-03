export default {
  extends: ["stylelint-config-standard", "stylelint-config-tailwindcss"],
  rules: {
    "selector-class-pattern": null,
    "no-descending-specificity": null,
    "custom-property-pattern": null,
    "selector-id-pattern": null,
    "no-empty-source": null,
  },
  overrides: [
    {
      files: ["**/*.{js,jsx,ts,tsx}"],
      customSyntax: "postcss-styled-syntax",
    },
  ],
};
