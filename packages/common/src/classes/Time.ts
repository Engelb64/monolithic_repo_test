import { DateTime, Interval } from "luxon";

// Export this so other libs don't have to explicitly include @types/luxon

// Thank you https://stackoverflow.com/questions/28020805/regex-validate-correct-iso8601-date-string-with-time
const ISO8601Validator =
  /^(?:[1-9]\d{3}-(?:(?:0[1-9]|1[0-2])-(?:0[1-9]|1\d|2[0-8])|(?:0[13-9]|1[0-2])-(?:29|30)|(?:0[13578]|1[02])-31)|(?:[1-9]\d(?:0[48]|[2468][048]|[13579][26])|(?:[2468][048]|[13579][26])00)-02-29)T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:Z|[+-][01]\d:[0-5]\d)$/;

export enum Zone {
  UTC = "UTC",
  // ComData often gives us values in Chicago time (with/without DST)
  ComData = "America/Chicago",
}

export function now(): string {
  return new Date().toISOString();
}

export function addMilliseconds(timeStamp: string | number, milliseconds: number): string {
  return new Date(new Date(timeStamp).getTime() + milliseconds).toISOString();
}

export function toISOString(dateTime: string | Date | DateTime, withoutMillis = false): string {
  let dateStr: string;
  // Wrap this as <any> to silence ts2339 warnings below
  if (dateTime instanceof DateTime) {
    dateStr = dateTime.toISO();
  } else if (dateTime instanceof Date) {
    dateStr = dateTime.toISOString();
  } else if (ISO8601Validator.test(dateTime)) {
    // Already an ISO-formatted string?
    dateStr = dateTime;
  } else {
    // Attempt to parse
    const parsedDate = parseDateTime(dateTime)?.toISO();
    if (!parsedDate) {
      throw new Error(`Malformed dateTime string '${dateTime}`);
    }
    dateStr = parsedDate;
  }
  // Return with or without milliseconds (the only 3-digit segment in the string)
  return withoutMillis ? dateStr.replace(/\.\d{3}\b/, "") : dateStr;
}

/**
 * Parses a DateTime string according to several expected formats, returning
 * either a valid luxon DateTime object, or null.
 *
 * defaultTimeZone is set to ComData time because most datetime values we receive
 * without embedded zone info are from ComData.
 */
export function parseDateTime(
  dateStr: string | null | undefined,
  defaultTimeZone: Zone | string = Zone.ComData,
  noTimeZone = false,
): DateTime | null {
  // Bail early in case we got some bad data that slipped through typescript checks
  if (!dateStr || dateStr.length === 0) {
    return null;
  }

  // ComData can send us values without leading zeroes, so let's make sure to
  // add any that are missing.
  dateStr = dateStr.replace(/\b(\d)\b/g, "0$1");
  const options = noTimeZone ? {} : { zone: defaultTimeZone, setZone: true };
  let parsed = DateTime.fromISO(dateStr, options);
  if (!parsed.isValid) {
    parsed = DateTime.fromSQL(dateStr, options);
  }
  if (!parsed.isValid) {
    parsed = DateTime.fromRFC2822(dateStr, options);
  }
  if (!parsed.isValid) {
    parsed = DateTime.fromHTTP(dateStr, options);
  }
  return parsed.isValid ? parsed : null;
}

/**
 * Wrapper around parseDateTime that performs validation specific to handling date-only inputs.
 */
export function parseDate(
  dateStr: string | null | undefined,
  defaultTimeZone: Zone | string = Zone.UTC,
): DateTime | null {
  // Bail early in case we got some bad data that slipped through typescript checks
  if (!dateStr || dateStr.length === 0) {
    return null;
  }

  switch (true) {
    case /^\d{4}$/.test(dateStr): // yyyy?  yyMM?
    case /^\d{6}$/.test(dateStr): // yyyyMM?  yyMMdd?
      // these cases are too ambiguous for us to parse, so just treat it as a bad value.
      // We can always change this in the future if we want to fall back to fromISO's own
      // default interpretation.
      return null;
  }
  return parseDateTime(dateStr, defaultTimeZone);
}

/**
 * Wrapper around parseDateTime that performs validation specific to handling time-only inputs.
 */
export function parseTime(
  dateStr: string | null | undefined,
  defaultTimeZone: Zone | string = Zone.UTC,
): DateTime | null {
  // Bail early in case we got some bad data that slipped through typescript checks
  if (!dateStr || dateStr.length === 0) {
    return null;
  }
  switch (true) {
    case /^\d{4}$/.test(dateStr): // HHmm, maybe?
      // This is too ambiguous for us to parse, so just treat it as a bad value.
      // We can always change this in the future.
      return null;
    case /^\d{6}$/.test(dateStr): // HHmmss
      // If this comes in as a 6-digit number, force the string into an
      // ISO format in the current timezone so fromISO won't treat it as
      // a date. The year doesn't matter and will be thrown out so just
      // pick a random valid one
      dateStr = `20010101T${dateStr}`;
      break;
    case /^\d:\d\d$/.test(dateStr): // H:mm
      dateStr = `0${dateStr}`;
      break;
  }
  return parseDateTime(dateStr, defaultTimeZone);
}

/**
 * Normalizes a DateTime string to ISO format in UTC time by default.
 * Option to normalize data without converting time zone.
 */
export function normalizeDateTime(
  dateStr?: string,
  defaultTimeZone: Zone | string = Zone.ComData,
  noTimeZone = false,
): string | null {
  const dateTime = parseDateTime(dateStr, defaultTimeZone, noTimeZone);
  const options = noTimeZone ? { includeOffset: false } : {};
  const timeZone = noTimeZone ? undefined : Zone.UTC;
  return dateTime ? dateTime.setZone(timeZone).toISO(options) : null;
}

/**
 * Normalizes a DateTime string to yyyy-MM-dd format.
 *
 * This does NOT convert the date into UTC before returning the normalized values,
 * but keeps the date relative to the timestamp that was provided.
 */
export function normalizeDate(dateStr: string | null | undefined): string | null {
  const dateTime = parseDate(dateStr);
  return dateTime ? dateTime.toFormat("yyyy-MM-dd") : null;
}

/**
 * Normalizes a DateTime string to HH:mm:ss format.
 *
 * This does NOT convert the date into UTC before returning the normalized values,
 * but keeps the time relative to the timestamp that was provided.
 */
export function normalizeTime(
  dateStr: string | null | undefined,
  includeSeconds = true,
): string | null {
  let dateTime = parseTime(dateStr);
  if (dateTime) {
    // If we're not including seconds, round to the nearest minute.
    if (!includeSeconds && dateTime.second >= 30) {
      dateTime = dateTime.set({ second: 0, millisecond: 0 }).plus({ minutes: 1 });
    }
    const formatStr = includeSeconds ? "HH:mm:ss" : "HH:mm";
    return dateTime.toFormat(formatStr);
  }
  return null;
}

export enum DurationUnits {
  year = "year",
  years = "years",
  quarter = "quarter",
  quarters = "quarters",
  month = "month",
  months = "months",
  week = "week",
  weeks = "weeks",
  day = "day",
  days = "days",
  hour = "hour",
  hours = "hours",
  minute = "minute",
  minutes = "minutes",
  second = "second",
  seconds = "seconds",
  millisecond = "millisecond",
}

export function getInterval(
  startDate: string,
  endDate: string,
  byDuration: DurationUnits,
  interval: number,
  convertToISOFormat: boolean,
): DateTime[] | string[] {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const intervalArr = Interval.fromDateTimes(DateTime.fromJSDate(start), DateTime.fromJSDate(end));
  const desiredArray = intervalArr.splitBy({ [byDuration]: interval }).map((d) => d.start);
  return convertToISOFormat ? desiredArray.map((d) => toISOString(d)) : desiredArray;
}

export function getPreviousPeriod(startDateStr: string, endDateStr: string) {
  const startDate = parseDateTime(startDateStr);
  const endDate = parseDateTime(endDateStr);

  if (!startDate || !endDate) {
    return { previousStartDate: null, previousEndDate: null };
  }

  const periodDuration = endDate.diff(startDate);

  const previousEndDate = startDate?.minus({ days: 1 });
  const previousStartDate = previousEndDate?.minus(periodDuration);
  return {
    previousStartDate: previousStartDate.setZone(Zone.UTC).toISO(),
    previousEndDate: previousEndDate.setZone(Zone.UTC).toISO(),
  };
}

export function toFormattedDate(value?: string, timeZone = Zone.ComData) {
  return parseDateTime(value)
    ?.setZone(timeZone || Zone.ComData)
    .toFormat("MM/dd/yyyy");
}

export { DateTime } from "luxon";
