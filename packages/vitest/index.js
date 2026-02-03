import { defineConfig } from "vitest/config";

// Suppress the "please upgrade to v3" warning
process.env.AWS_SDK_JS_SUPPRESS_MAINTENANCE_MODE_MESSAGE = "1";

/**
 * This is the default shared config intended to be loaded and merged into the
 * config in the `vitest.config.mts` files used by each individual app/package.
 *
 * Most apps can use this as-is with no alteration by creating a
 * `vitest.config.mts` file containing only the following single line:
 *
 *   export { defaultConfig as default } from "@core/vitest-config";
 *
 * If an app needs additional settings (e.g. disabling `fileParallelism` for
 * tests known to have database conflicts), you can use the `mergeConfig` method
 * to combine defaultConfig with any necessary overrides:
 *
 *   import { defineConfig, mergeConfig } from "vitest/config";
 *   import { defaultConfig } from "@core/vitest-config";
 *   export default mergeConfig(
 *     defaultConfig,
 *     defineConfig({
 *       test: {
 *         fileParallelism: false,
 *       },
 *     }),
 *   );
 */
export const defaultConfig = defineConfig({
  test: {
    watch: false,
    include: ["**/*.test.{ts,tsx}", "**/*.spec.{ts,tsx}"],
    coverage: {
      enabled: true,
    },
  },
});
