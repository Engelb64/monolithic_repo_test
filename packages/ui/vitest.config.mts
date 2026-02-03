import { defineConfig, mergeConfig } from "vitest/config";

import { defaultConfig } from "@core/vitest-config";

export default mergeConfig(
  defaultConfig,
  defineConfig({
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./test/polyfills/dom.ts"],
      coverage: {
        exclude: [
          "**/*.stories.tsx",
          "**/*.test.tsx",
          "**/test/polyfills/dom.ts",
          ".storybook/**",
          "tailwind.config.ts",
          "index.ts",
          "**/**/index.ts",
          "postcss.config.js",
          "vitest.config.mts",
        ],
      },
    },
  }),
);
