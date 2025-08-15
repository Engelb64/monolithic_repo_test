import { defineConfig, mergeConfig } from "vitest/config";

import { defaultConfig } from "@core/vitest-config";

export default mergeConfig(
  defaultConfig,
  defineConfig({
    test: {
      globalSetup: "./src/test/test-globals.ts",

      /**
       * Most of these tests rely on shared context (EventStore, etc) and a setup function
       * that wipes/restores the database in beforeEach or beforeAll. Until we can correct
       * this, running tests one file at a time minimizes the potential for collision, but
       * some tests may also need to make use of describe.sequential() to ensure that inner
       * tests don't conflict with each other.
       */
      fileParallelism: false,
    },
  }),
);
