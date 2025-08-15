import swc from "unplugin-swc";
import { coverageConfigDefaults, defineConfig, mergeConfig, UserConfig } from "vitest/config";

import { defaultConfig } from "@core/vitest-config";

const config: UserConfig = {
  test: {
    /**
     * A number of the tests still need to be updated to use the parallel-friendly mongodb
     * config so tests that wipe/restore the database won't conflict with each other.
     */
    fileParallelism: false,
    include: ["**/*.spec.ts"],
    coverage: {
      exclude: ["**/*.module.ts", "**/*.dto.ts", ...coverageConfigDefaults.exclude],
    },
  },
  // @ts-ignore
  plugins: [swc.vite()],
};

export default mergeConfig(defaultConfig, defineConfig(config));
