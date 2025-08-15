import swc from "unplugin-swc";
import { coverageConfigDefaults, defineConfig, mergeConfig, UserConfig } from "vitest/config";

import { defaultConfig } from "@core/vitest-config";

const config: UserConfig = {
  test: {
    include: ["**/*.spec.ts"],
    coverage: {
      exclude: ["**/*.module.ts", "**/*.dto.ts", ...coverageConfigDefaults.exclude],
    },
  },
  // @ts-expect-error Type 'Plugin_2' is not assignable to 'Plugin<any>'
  plugins: [swc.vite()],
};

export default mergeConfig(defaultConfig, defineConfig(config));
