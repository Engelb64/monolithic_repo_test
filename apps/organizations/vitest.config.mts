import { defineConfig, mergeConfig } from "vitest/config";

import { defaultConfig } from "@core/vitest-config";

export default mergeConfig(
  defaultConfig,
  defineConfig({
    test: {
      /**
       * A number of the tests still need to be updated  to use the parallel-friendly mongodb config
       * and others rely on calls to wipe/restore DynamoDB and/or mocks one of the hook methods. Until
       * we can correct this, running tests one file at a time minimizes the potential for collision,
       * but some tests may also need to make use of describe(... {sequential: true} ...) to ensure
       * that inner tests don't conflict with each other.
       */
      fileParallelism: false,
    },
  }),
);
