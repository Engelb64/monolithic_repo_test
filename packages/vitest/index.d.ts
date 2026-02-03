/* When using an import statement as expected by `consistent-type-imports`,
 * files that import this module aren't able to find the default config.
 * We ignore the rule to use an inline import, which resolves the issue.
 */
declare module "@core/vitest-config" {
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports
  export const defaultConfig: import("vitest").UserConfig;
}
