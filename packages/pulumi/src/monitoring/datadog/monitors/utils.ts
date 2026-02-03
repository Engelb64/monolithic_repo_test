import type * as pulumi from "@pulumi/pulumi";

import { type EnvironmentName } from "../../../shared";
import {
  MONITOR_STATUS_ALERT,
  MONITOR_STATUS_ESCALATION_ALERT,
  MONITOR_STATUS_WARNING,
  type DatadogMetricType,
  type DatadogMonitorStatus,
} from "./types";

/**
 * Generates an array of Datadog monitor tags based on the provided input parameters.
 * Merges default tags (environment, service, resource) with any additional custom tags.
 * The resulting tags are formatted as "key:value" strings.
 *
 * @param {GetDatadogMonitorTagsInput} params - Object containing environment, resource, service, and optional custom tags.
 * @returns {string[]} An array of strings, each representing a Datadog monitor tag in the format "key:value".
 */
export const getDatadogMonitorTags = (
  environment: EnvironmentName,
  accountId: string,
  tags: pulumi.Input<pulumi.Input<string>[]> = [],
): string[] => {
  const defaultTags = {
    env: environment,
    aws_account: accountId,
  };

  const formattedTags = Object.entries(defaultTags).map(([key, value]) => `${key}:${value}`);

  return [...formattedTags, ...(tags as string[])];
};

/**
 * Generates a formatted string of filter tags for use in DataDog queries.
 *
 * This function takes a map of filter tags, where each key-value pair represents a tag and its value,
 * and converts it into a string format suitable for use in DataDog queries. The resulting string
 * concatenates all tags in the format "key:value" separated by commas. If the input map is empty,
 * the function returns an empty string.
 *
 * @param {Record<string, string>} tags - A record object where keys are the names of the tags
 *   and values are the corresponding tag values. Default is an empty object.
 *
 * @returns {string} A string of concatenated "key:value" pairs, separated by commas. Returns an
 *   empty string if no filter tags are provided.
 */
export const getDatadogQueryFilterTags = (tags: Record<string, string> = {}): string => {
  const entries = Object.entries(tags);

  if (entries.length === 0) {
    return "";
  }

  return entries.map(([key, value]) => `${key}:${value}`).join(",");
};

/**
 * Throws an error for unsupported metric types for a given cloud resource.
 *
 * This function serves as a utility to handle situations where a metric type is not supported
 * for Datadog monitoring.
 *
 * @param metricType - The metric type being checked, as defined by `DatadogMetricType`.
 * @throws - Throws an error indicating the unsupported metric type.
 */
export function throwUnsupportedMetricTypeError(metricType: DatadogMetricType): never {
  throw new Error(`Unsupported metric type for datadog monitoring: ${metricType}`);
}

/**
 * Generates a note based on the status of a DataDog monitor.
 *
 * This function creates a note based on the provided status of a DataDog monitor,
 * indicating whether further action is required or if the situation is within acceptable parameters.
 * The note varies depending on the status:
 * - If the status is "WARNING", the note suggests reviewing to ensure smooth operation.
 * - If the status is "ALERT" or "ESCALATION_ALERT", the note advises investigating the cause of the increase.
 *
 * @param {DatadogMonitorStatus} status - The status of the DataDog monitor.
 *   It should be one of the predefined status values: "WARNING", "ALERT", or "ESCALATION_ALERT".
 *
 * @returns {string} A note corresponding to the provided status, indicating whether further action is required.
 */
export const generateMonitorNote = (status: DatadogMonitorStatus): string => {
  let note = "_Note_: This is within acceptable parameters. No further immediate action required.";

  if (status === MONITOR_STATUS_WARNING) {
    note = "_Note_: This may indicate a potential issue. Please review to ensure smooth operation.";
  } else if (status === MONITOR_STATUS_ALERT || status === MONITOR_STATUS_ESCALATION_ALERT) {
    note = "_Note_: Please investigate the cause of this increase.";
  }

  return note;
};
