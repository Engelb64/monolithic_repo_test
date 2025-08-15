import { defineConfig, mergeConfig } from "vitest/config";

import { defaultConfig } from "@core/vitest-config";

export default mergeConfig(
  defaultConfig,
  defineConfig({
    test: {
      // Testing if this is required for some still-broken tests
      // sequence: {
      //   hooks: "stack",
      // },
      /**
       * A number of the tests still need to be updated to use the parallel-friendly
       * mongodb config and others rely on DynamoDB (often for EventStore) config that
       * wipes/restores the database in beforeEach or beforeAll. Until we can correct
       * this, running tests one file at a time minimizes the potential for collision,
       * but some tests may also need to make use of describe.sequential() to ensure
       * that inner tests don't conflict with each other.
       */
      fileParallelism: false,
    },
  }),
);
