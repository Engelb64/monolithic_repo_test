import {
  type OpenSearchClientError,
  type ResponseError,
} from "@opensearch-project/opensearch/lib/errors";
import _ from "lodash";

import { CIDError, type IContext } from "@core/common";

/**
 * Extracts the status code (e.g. 404) from where it might be inside of various error formats
 */
export function getErrorCode(error: any): number | null {
  if (!error) {
    return null;
  }
  const realError = (error instanceof CIDError ? error.cause : error) as ResponseError;

  return (
    realError.body?.status || realError.meta?.statusCode || realError.meta?.body?.status || null
  );
}

/**
 * Extracts the error type (e.g. version_conflict_engine_exception) from where it might be inside
 * of various error formats.
 */
export function getErrorType(error: any): string | null {
  if (!error) {
    return null;
  }

  const realError = (error instanceof CIDError ? error.cause : error) as ResponseError;

  return (
    realError.body?.failures?.[0]?.cause?.type ||
    realError.meta?.body?.error?.type ||
    realError.meta?.body?.failures?.[0]?.cause?.type ||
    // Most likely a legacy errors
    (realError as unknown as { type: unknown }).type ||
    realError.message ||
    null
  );
}

/**
 * Make sure we include all appropriate ES error properties when logging, since many are not
 * exposed by default and others are very noisy.
 */
export function formatElasticError(error: unknown): CIDError {
  // Grab the properties we want and then exclude noisy/sensitive ones (e.g. connection.headers.authorization).
  // Note that the "check/exists" endpoints use HEAD requests, which don't return a body, so any permissions
  // errors will lack details like "root cause" that might help diagnose failures.
  const keptProperties = ["name", "message", "meta", "body", "statusCode", "headers"];
  const picked = _.omit(_.pick(error, keptProperties), [
    "body.$ref",
    "headers.$ref",
    "meta.meta.connection",
    "meta.connection",
  ]) as OpenSearchClientError;
  // Ensure that all of the kept properties are enumerable and will appear in logs.
  for (const prop of keptProperties) {
    if (picked[prop]) {
      Object.defineProperty(picked, prop, {
        ...Object.getOwnPropertyDescriptor(picked, prop),
        enumerable: true,
      });
    }
  }
  // If we can, update the error message to include additional details (Datadog seems only to store the message string, not full details).
  if (picked.message === "Response Error" && (picked as ResponseError).meta?.body?.error) {
    picked.message = `${picked.message}: ${(picked as ResponseError).meta.body.error}`;
  }
  // And wrap the whole thing in CIDError for better tracing.
  return CIDError.fromError(picked, { exposeStack: true });
}

/**
 * Wrapper function around elastic errors to only log warnings if the
 * error is related to user input. This should reduce the number of
 * false positive error results and unnecessary Jira tickets.
 */
// eslint-disable-next-line max-params
export function logElasticError(
  ctx: IContext,
  message: string,
  error: any,
  data: Record<string, unknown> = {},
): void {
  const errorType = getErrorType(error);
  if (
    errorType === "index_not_found_exception" ||
    (error.meta?.body?.error && /(?:index|alias) \[.+?\] missing/.test(error.meta.body.error))
  ) {
    // CV3-8818 don't log an error for an unknown index - let caller decide
  } else {
    data.error = formatElasticError(error);
    switch (getErrorCode(error)) {
      case 400:
      case 404:
        ctx.logger?.warn(message, { data });
        break;
      default:
        ctx.logger?.error(message, { data });
        break;
    }
  }
}
