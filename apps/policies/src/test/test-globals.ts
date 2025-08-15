/**
 * This is loaded into vitest.config.mts
 */
export const setup = () => {
  /**
   * date-fns-tz does not work properly with vi.stubEnv, so we need to set the value globally for all tests.
   */
  process.env.TZ = "Etc/Universal"; // should be identical to UTC
};
