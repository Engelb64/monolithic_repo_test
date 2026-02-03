import * as _ from "lodash";

import type { RelevantEvents } from "./types";

/**
 * Return a RelevantEvents record for the provided list of dot-separated property paths to check.
 */
export function calculateRelevantEvents({
  pathsToCheck,
  newImage,
  oldImage,
}: {
  newImage: Record<string, unknown>;
  oldImage: Record<string, unknown>;
  pathsToCheck: string[];
}): RelevantEvents {
  const relevantEvents: RelevantEvents = {};
  for (const path of pathsToCheck) {
    const oldValue = _.get(oldImage, path) as unknown;
    const newValue = _.get(newImage, path) as unknown;
    if (newValue !== oldValue) {
      relevantEvents[path] = {
        old: oldValue,
        new: newValue,
      };
    }
  }
  return relevantEvents;
}
