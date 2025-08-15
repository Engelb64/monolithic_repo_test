import { defineConfig, mergeConfig } from "vitest/config";

import { defaultConfig } from "@core/vitest-config";

export default mergeConfig(
  defaultConfig,
  defineConfig({
    test: {
      /**
       * Several of the tests rely on the singleton SQS mock, which conflict with each other
       * when run in parallel.
       * TODO: remove this once tests have been updated to no longer conflict.
       */
      fileParallelism: false,
    },
  }),
);
