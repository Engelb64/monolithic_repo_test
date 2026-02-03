import { defineConfig, mergeConfig } from "vitest/config";

import { defaultConfig } from "@core/vitest-config";

export default mergeConfig(
  defaultConfig,
  defineConfig({
    test: {
      /**
       * A number of the tests still need to be updated to use the parallel-friendly mongodb
       * config so tests that wipe/restore the database won't conflict with each other.
       */
      fileParallelism: false,
      include: ["**/*.spec.ts"],
    },
  }),
);
