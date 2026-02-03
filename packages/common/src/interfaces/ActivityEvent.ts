/**
 * Used to store a log of events for expenses, forms, booking sources, and other items.
 *
 * Replaces a bunch of duplicate instances of the IActivityItem type.
 *
 * Ideally, this should be extended with T as an enum, and provide a more detailed typed interface for `values`.
 */
export type IActivityEvent<T = string, V = Record<string, unknown>> = {
  /** ISO8601 timestamp of this event. */
  timeStamp: string;
  /** The string (or string-enum) identifying this event as a specific type. */
  type: T;
  /** Additional details about this event. Please override this with specific typing in your extended type. */
  values: V;
};
