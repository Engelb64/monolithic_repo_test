const flagDefaults = {
  "release-hr-connect": false,
  "release-email-change": true,
  "release-manage-user-enablement": false,
  "release-entitlements": false,
} as const;

export const useFlag = (key: keyof typeof flagDefaults) => flagDefaults[key];
export const featureFlagsSet = new Set(Object.keys(flagDefaults));
export const featureFlagsRecord = {
  releaseHrConnect: "release-hr-connect",
} as const satisfies Record<string, keyof typeof flagDefaults>;
export const useLazyFlag = () => useFlag;
export const useIdentifyWithFeatureFlagsProvider = () => {};
const wrapChildrenAsync = ({ children }) => Promise.resolve(children);
export const createFeatureFlagsProvider = () => wrapChildrenAsync;
