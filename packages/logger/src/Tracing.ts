import type { Handler } from "aws-lambda";
import tracer, { type SpanOptions, type TraceOptions } from "dd-trace";

/** Tags are given a prefix because some of our tag names conflict with datadog's automatic ones (e.g. request_id) */
const TAG_PREFIX = "core_ctx";

/**
 * Global value set to true during lambda handler initialization if the trace system is enabled.
 *
 * This allows trace functions to remain in place in the code and executable even when the
 * upstream tracer library (e.g. Datadog) is disabled or unused.
 */
let enableTraces = false;

/**
 * This should correspond to Partial<IUser>, but we don't have access to that
 * interface in this package because of dependency order.
 */
export type ITraceUser = {
  ID: string;
  loginID: string; // email address
  orgID: string;
  fullName?: string;
};

/**
 * List of tag keys that we want to track as baggage.
 */
const BaggageTags = new Set(["user_id", "org_id", "request_id"]);

/** An exception type for Trace.research() so the info doesn't show in the logs as "Error" */
class Research extends Error {}

/**
 * This is a sentry beforeSend callback used to modify/filter events before they are sent.
 *
 * This is here as an example for future Datadog integration. Delete it when the related code in wrapLambdaHandler is also removed.
 */
// function beforeSendToSentry(
//   event: Sentry.Event,
//   hint: Sentry.EventHint,
// ): PromiseLike<Sentry.Event | null> | Sentry.Event | null {
//   // Exclude any exceptions generated from non-stable slots in dev/stage.
//   const notProduction = !event.environment?.toLocaleLowerCase().startsWith("prod");
//   if (notProduction) {
//     const alias = event.tags?.alias || null;
//     if (alias && alias != "stable") {
//       return null;
//     }
//   }
//   return event;
// }

/**
 * Wraps a lambda handler to set up a third-party tracing library. This was originally written
 * for Sentry that needed explicit init and had different options to pass in. Now that we have
 * DataDog running in its own lambda layer, we only need this to set enableTraces=true which is
 * mostly just a safeguard against non-instrumented services.
 */
export function wrapLambdaHandler<TEvent, TResult>(
  handler: Handler<TEvent, TResult>,
): Handler<TEvent, TResult> {
  enableTraces = process.env.DD_TRACE_ENABLED === "true";
  return handler;
}

/**
 * Wrapper around common tracing functions so we can safely include them in the code without
 * needing every service to actually have tracing / datadog enabled.
 */
export class Trace {
  /**
   * Wraps the passed-in async function with a new datadog span.
   */
  public static async span<T>(
    { name, ...options }: { name: string } & Omit<TraceOptions & SpanOptions, "childOf">,
    fn: () => Promise<T>,
  ): Promise<T> {
    // Would prefer to use tracer.startSpan here, but at the time of writing there is a bug
    // that leaves the spans disconnected from their parents.
    // See: https://github.com/DataDog/dd-trace-js/issues/3570
    return enableTraces
      ? await tracer.trace(name, { ...options }, async () => {
          Trace.restoreBaggageTags();
          return await fn();
        })
      : await fn();
  }

  /**
   * Wraps the passed-in synchronous function with a new datadog span.
   */
  public static spanSync<T>(
    { name, ...options }: { name: string } & Omit<TraceOptions & SpanOptions, "childOf">,
    fn: () => T,
  ): T {
    // Would prefer to use tracer.startSpan here, but at the time of writing there is a bug
    // that leaves the spans disconnected from their parents.
    // See: https://github.com/DataDog/dd-trace-js/issues/3570
    return enableTraces
      ? tracer.trace(name, { ...options }, () => {
          Trace.restoreBaggageTags();
          return fn();
        })
      : fn();
  }

  /**
   * Uses a custom span to force Datadog to log an error event, which in this case is
   * meant to be used to collect production data for research purposes. The most likely
   * scenario is tracking intermittent events/data that only occur in production, where
   * cloudwatch logs aren't noisy enough to be noticed.
   *
   * The ticketReference parameter is required to ensure that anyone looking at these
   * events has a reference back to whichever project the research is related to.
   *
   * @param message Message to log (will be prepended with "RESEARCH: " for Fire Squad to recognize)
   * @param ticketReference Jira/Linear ticket being used to track this research
   * @param extra Other extras provided by the caller
   */
  public static research(
    message: string,
    ticketReference: string,
    extraDetails?: Record<string, unknown>,
  ) {
    if (!enableTraces) {
      return;
    }

    // We need a fake error to convince Datadog to track this
    const fakeError = new Research(`RESEARCH: ${message}`);

    // See note
    try {
      // See note in Trace.span() about the bug with startSpan
      tracer.trace(
        `Research:${ticketReference}`,
        {
          tags: {
            research: { ticket: ticketReference, details: extraDetails },
          },
        },
        () => {
          Trace.setTag("track_error", true); // force error to show up in APM logs
          throw fakeError;
        },
      );
    } catch {
      // Don't let the error bubble up
    }
  }

  /**
   * Uses a custom span to force Datadog to log an error event that we want to capture
   * and examine, but which is either handled or not serious enough to warrant throwing
   * and causing a 500 error in the service.
   *
   * Like with Trace.research(), the purpose of this is to capture data that only happens
   * in production, and which would either be too verbose or happen too seldomly to rely
   * on application logs, but which is important enough to be looked at by Fire Squad.
   *
   * @param {any} error - Error to trace
   * @param {Record<string, unknown>} extraDetails - Other relevant details provided by the caller
   */
  public static exception(error: any, extraDetails: Record<string, unknown> = {}) {
    if (!enableTraces || !error) {
      return;
    }

    // This is a special case thrown by expenses service intended to force a lambda restart
    if ((error as unknown as string) === "SHUT_DOWN") {
      return null;
    }

    // We'll need a new copy to bypass the linter not allowing us to reassign the method parameter variable
    let errorToLog: Error = error;

    // Some special handling for our own ApiResponse objects. We have to check
    // this special property instead of a type check because cid-service depends
    // on cid-logger and we don't want to create a circular dependency.
    if (error.isApiResponse) {
      // Check for an ApiResponse non-error that was thrown when it should
      // have been returned (lots of legacy code does this).
      if (error.statusCode < 500) {
        return null;
      }
      // Check for a wrapped error inside of ApiResponse.serverError()
      // Note the type check: there are some cases we just set isApiResponse
      // on wrapped responses from other services, so won't have getError()
      const origErr = typeof error.getError === "function" ? error.getError() : null;
      if (origErr) {
        // Yes, this feels like the naming is backwards, but the original error
        // passed to this function is different than _its_ origError prop, which
        // we need to pass to sentry to get a full stack trace.
        extraDetails.origError = errorToLog;
        errorToLog = origErr;
      }
    }

    // Datadog won't track this event without a stack trace, so we need to wrap
    // this in an error object if we weren't actually passed an exception.
    if (!(errorToLog instanceof Error)) {
      extraDetails.nonError = errorToLog;
      errorToLog = new Error(`${errorToLog as any} (wrapped non-error)`);
    }

    try {
      // See note in Trace.span() about the bug with startSpan
      tracer.trace(
        `TracedException:${typeof error}`,
        {
          /* Tried setting tags here but they didn't pass through, so log them below instead */
        },
        () => {
          // We don't want to store the full stack inside of a tag.
          const { stack: _ignoreStack, ...errorToTrace } = errorToLog;
          Trace.setTags({
            track_error: true, // force error to show up in APM logs
            tracedException: { error: errorToTrace, details: extraDetails },
          });
          throw errorToLog;
        },
      );
    } catch {
      // Don't let the error bubble up
    }
  }

  /**
   * Sets the track_error tag so datadog does NOT track an error from the current span.
   *
   * This tag is undocumented, but Datadog support informs us this is the proper way to
   * disable errors for a span.
   */
  public static ignoreErrors(): void {
    Trace.setTags({ track_error: false });
  }

  /**
   * Ensures that a new span includes the tags that have been saved as baggage.
   */
  private static restoreBaggageTags() {
    const scope = tracer.scope().active();
    if (!scope) {
      return;
    }
    const tags: Record<string, unknown> = {};
    let hasTags = false;
    for (const baggageKey of [...BaggageTags]) {
      const baggage = scope.getBaggageItem(baggageKey);
      if (baggage) {
        tags[baggageKey] = baggage;
        hasTags = true;
      }
    }
    if (hasTags) {
      Trace.setTags(tags, { setBaggage: false });
    }
  }

  /**
   * Sets multiple key-value baggage items for the current trace scope and all scopes created under it.
   * This is private because we
   * See https://opentelemetry.io/docs/concepts/signals/baggage/
   */
  private static setBaggageItems(keyValueMap: Record<string, string>): void {
    const scope = tracer.scope().active();
    if (!scope) {
      return;
    }
    for (const [tag, value] of Object.entries(keyValueMap)) {
      if (!BaggageTags.has(tag)) {
        throw new Error(`Unrecognized Trace baggage tag: ${tag}`);
      }
      scope.setBaggageItem(tag, value);
    }
  }

  /**
   * Sets a key-value tag for the current trace scope.
   * The tag will be given a prefix matching the TAG_PREFIX constant defined above.
   */
  public static setTag(tag: string, value: unknown): void {
    Trace.setTags({ [tag]: value });
  }

  /**
   * Sets multiple key-value tags for the current trace scope, and sets any matching baggage items.
   * The tag will be given a prefix matching the TAG_PREFIX constant defined above.
   */
  public static setTags(
    keyValueMap: Record<string, unknown>,
    { setBaggage = true }: { setBaggage?: boolean } = {},
  ): void {
    if (!enableTraces) {
      return;
    }
    const tags: Record<string, unknown> = {};
    let hasTags = false;
    const baggageItems: Record<string, string> = {};
    let hasBaggageItems = false;

    for (const [tag, value] of Object.entries(keyValueMap)) {
      tags[`${TAG_PREFIX}.${tag}`] = value;
      hasTags = true;
      if (setBaggage && BaggageTags.has(tag)) {
        baggageItems[tag] = String(value);
        hasBaggageItems = true;
      }
    }
    if (hasTags) {
      tracer.scope().active()?.addTags(tags);
    }
    if (setBaggage && hasBaggageItems) {
      Trace.setBaggageItems(baggageItems);
    }
  }

  /**
   * Sets the user context for the trace context. These values will be available in RUM user data,
   * in addition to `usr.*` tags in the current span. Additionally, `user_id` and `org_id` will be
   * added to the regular `core_ctx.*` tags and copied to child spans as baggage.
   */
  public static setUser(user: ITraceUser | null): void {
    if (!enableTraces) {
      return;
    }
    if (user) {
      // To remain consistent with the rest of datadog, properties should be snake_case.
      // Please ensure properties stay consistent with apps/rte/src/utils/datadog.ts
      tracer.setUser({
        id: user.ID,
        name: user.fullName,
        email: user.loginID,
        org_id: user.orgID,
        // org_name: ..., Unfortunately, we don't have easy access to the org name from user context
      });

      // Also set tags for user and org ID values. This will also update the baggage entries so
      // future nested spans will also include these tags.
      Trace.setTags({
        user_id: user.ID,
        org_id: user.orgID,
      });
    }
  }
}
