import assert from "assert";
import _ from "lodash";

import { isValidDateTime } from "@core/common";

const isValidEnvironment = (environment: string): boolean => {
  assert(environment, "Missing environment.");

  const validEnvironments = ["prod", "stage", "dev"];
  return validEnvironments.includes(environment.toLowerCase());
};

const maskInput = (
  payload: Record<string, unknown>,
  properties: string[],
): Record<string, unknown> => {
  const maskedPayload = structuredClone(payload);

  properties.forEach((prop) => {
    const originalValue = _.get(maskedPayload, prop) as string;
    if (originalValue && originalValue.length > 1) {
      let firstChars: string;
      let lastChars: string;
      let middleChars: string;

      if (originalValue.length > 6) {
        //Show first three characters, masking asterisks, and the last three characters.
        middleChars = "*".repeat(originalValue.length - 6);
        firstChars = originalValue.slice(0, 3);
        lastChars = originalValue.slice(-3, originalValue.length - 3 + originalValue.length - 1);
      } else {
        //Show first character, masking asterisks, and the last character.
        middleChars = "*".repeat(originalValue.length - 2);
        firstChars = originalValue.slice(0, 1);
        lastChars = originalValue.slice(-1, originalValue.length - 1 + originalValue.length);
      }

      const maskedValue = `${firstChars}${middleChars}${lastChars}`;

      //Replace the value.
      _.set(maskedPayload, prop, maskedValue);
    }
  });

  return maskedPayload;
};

/**
 * This method formats the date to ISO format YYY-MM-ddThh:mm:ss.nnn in case
 * @param date // Input date string
 * @param isEndDate // Indicates whether input is end date on the date range
 * @returns // ISO formatted date YYY-MM-ddThh:mm:ss.nnn
 */
const getFormattedISODate = (date: string, isEndDate: boolean): string | null => {
  if (!isValidDateTime(date)) {
    return null;
  }

  const dateObject = new Date(date);
  // Get time from the input date string
  let time = date.split("T");
  if (time.length && time.length > 1) {
    // Split hours, minutes and seconds
    time = time[1]?.split(":") ?? [];
    // If hours and minutes are missing it is a valid date without time
    // but if hours and minutes are provided but seconds are missing
    // it can still be a valid date but format will not be strict
    // and Elastic Search will fail to parse.
    // We want to ISO format it so Elastic Search can successfully parse the date
    if (
      time.length &&
      time.length > 1 &&
      !time[2] && // Seconds are missing so we will set it
      // If seconds are missing on 'todate'(end date on the date range)
      // then we will set it to last second of the minute specified
      // so the caller can get max window on the time
      isEndDate
    ) {
      dateObject.setUTCSeconds(59);
    }
  } else {
    // If time is not provided on the date and it is 'todate'(end date on the date range)
    // then we will set it to last hour's last minute's last second on the date specified
    // so the caller can get the max window on the time
    if (isEndDate) {
      dateObject.setUTCHours(23); // Sets hours to the last hour of the day
      dateObject.setUTCMinutes(59); // Sets minutes to the last minute of the hour
      dateObject.setUTCSeconds(59); // Sets seconds to the last second of the minute
    }
  }

  return dateObject.toISOString();
};

export default {
  isValidEnvironment,
  maskInput,
  getFormattedISODate,
};
