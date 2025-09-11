/**
 * Utility functions to ensure flags have titles
 */

import type { IFlag } from "@core/center-sdk";

/**
 * Ensures a flag has a title by using description as fallback or a default title
 */
export function ensureFlagHasTitle(flag: IFlag): IFlag {
  return {
    ...flag,
    title: flag.title || flag.description || "Policy Flag"
  };
}

/**
 * Processes an array of flags and ensures all have titles
 */
export function ensureFlagsHaveTitles(flags: IFlag[]): IFlag[] {
  return flags.map(flag => ensureFlagHasTitle(flag));
}

/**
 * Processes flags with filtering logic
 */
export function processFlagsWithFilter(
  flags: IFlag[], 
  filterFn: (flag: IFlag) => boolean
): IFlag[] {
  return flags
    .filter(filterFn)
    .map(flag => ensureFlagHasTitle(flag));
}
