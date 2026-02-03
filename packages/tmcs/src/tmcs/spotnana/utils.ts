import { Countries } from "@core/center-sdk";

export const getCorrectRegionCode = (regionCode?: string, defaultCode = "US"): string => {
  if (regionCode && !!Countries.getByIsoCode(regionCode)) {
    return regionCode;
  }
  return defaultCode;
};
