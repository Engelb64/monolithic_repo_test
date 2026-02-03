/*jslint node: true */
import * as url from "url";
import _ from "lodash";
import * as querystring from "qs";

import { Utils } from "..";
import type { IPaginatedResponse } from "../interfaces/PaginatedResponse";
import type { IContext } from "../interfaces/Types";
import { protectValue, unprotectValue } from "../namespaces/Crypto";
import { CIDError } from "./Errors";

/**
 * When no defaultLimit is provided to pagination methods, this is the default-default.
 */
const DEFAULT_DEFAULT_LIMIT = 25;

// See https:// docs.aws.amazon.com/apigateway/latest/developerguide/set-up-lambda-proxy-integrations.html#api-gateway-simple-proxy-for-lambda-output-format
export type IApiResponse<T = any> = {
  body: T | null | undefined;
  statusCode: number;
  headers?: Record<string, string>;
  isApiResponse?: true;
  isBase64Encoded?: boolean;
  multiValueHeaders?: Record<string, string[]>;
};

export class ApiResponse<T = any> implements IApiResponse<T> {
  // Used to identify instances of this class when circular dependency
  // doesn't allow us to check the type directly.
  public isApiResponse = true as const;

  // eslint-disable-next-line max-params
  constructor(
    public statusCode: IApiResponse<T>["statusCode"],
    public body: IApiResponse<T>["body"] = undefined,
    public isBase64Encoded?: IApiResponse<T>["isBase64Encoded"],
    public headers?: IApiResponse<T>["headers"],
    public origError?: any,
  ) {}

  /**
   * Easy way to check if an error object is an ApiResponse object,
   * or (for now) an legacy IApiResponse POJO.
   */
  static isApiResponse(error: any): boolean {
    if (!error) return false;
    if (!_.isNil(error.isApiResponse)) {
      return Boolean(error.isApiResponse);
    }
    // This third check exists for compatibility with services/tests that throw an
    // IApiResponse POJO instead of the newer ApiResponse class. Delete it once the
    // block in ApiGateway.ts looking for legacy responses is also removed.
    // Note: DynamoDB errors also have statusCode so we need the extra check on
    // message to filter those out.
    if (
      error.statusCode >= 100 &&
      error.statusCode < 500 &&
      Object.prototype.hasOwnProperty.call(error, "statusCode") &&
      !Object.prototype.hasOwnProperty.call(error, "message")
    ) {
      return true;
    }
    return false;
  }

  /**
   * Quick check if a thrown error is eitner not an ApiResponse, or is a serverError.
   * This is mostly used as way to detect errors that we should log, or ApiRespose values
   * that have been thrown from an async handler but are safe to ignore (e.g. notFound).
   */
  static isUnexpectedError(error: any): boolean {
    return Boolean(
      !ApiResponse.isApiResponse(error) || (error?.statusCode && error.statusCode >= 500),
    );
  }

  /**
   * Wrap an external error (with a statusCode) in ApiResponse to make it friendlier for tracing.
   */
  static fromError(error: NonNullable<any>): ApiResponse<any> {
    // There is no need to nest an existing ApiReponse. Just return it as-is.
    if (error instanceof ApiResponse) {
      return error;
    }
    const statusCode = (error as { statusCode: number }).statusCode || 500;
    return new ApiResponse(
      statusCode,
      statusCode >= 500 ? "Internal server error." : error.body || error.message || String(error),
      undefined,
      undefined,
      error,
    );
  }

  static fromStatusCode(code: number, response?: any, origError?: any): ApiResponse<any> {
    switch (code) {
      case 200:
        return ApiResponse.ok(response);
      case 201:
        return ApiResponse.created(response);
      case 202:
        return ApiResponse.accepted();
      case 204:
        return ApiResponse.noContent();
      case 400:
        return ApiResponse.invalidRequest(response);
      case 403:
        return ApiResponse.forbidden();
      case 404:
        return ApiResponse.notFound(response);
      case 405:
        return ApiResponse.methodNotAllowed(response);
      case 409:
        return ApiResponse.conflict(response);
      case 426:
        return ApiResponse.upgradeRequired(response);
      case 451:
        return ApiResponse.unavailableForLegalReasons(response);
      default:
        return ApiResponse.serverError(origError);
    }
  }

  /**
   * Parse a response from Lambda (see LambdaServiceRequest.send), which is presumably
   * an error, and
   */
  static fromLambdaResponse(response: any): ApiResponse<any> {
    if (!response) {
      return ApiResponse.serverError(new CIDError("empty response from lambda"));
    }

    let { statusCode } = response as { statusCode?: number };
    if (!statusCode || !_.isNumber(statusCode)) {
      statusCode = 500;
    }

    // The response body is probably encoded as a JSON string, which will could end up
    // double-encoded if we don't decode it here first.
    const parsedBody = Utils.parseIfJSON(response.body) as IApiResponse<unknown>["body"];

    const { isBase64Encoded, headers } = response as {
      headers?: Record<string, string>;
      isBase64Encoded?: boolean;
    };
    return new ApiResponse(
      statusCode,
      (parsedBody as { errorMessage?: string })?.errorMessage || parsedBody || response,
      isBase64Encoded,
      headers,
      statusCode >= 400 ? response : undefined,
    );
  }

  static accepted(id?: string): ApiResponse<{ ID: string } | string> {
    return id ? new ApiResponse(202, { ID: id }) : new ApiResponse(202, "Accepted.");
  }

  static created<T = any>(response: T): ApiResponse<T> {
    return new ApiResponse<T>(201, response);
  }

  static conflict(message?: string): ApiResponse<string> {
    // operation not possible because of conflict in state
    return new ApiResponse(409, message ? "Conflict. " + message : "Conflict.");
  }

  static movedPermanently(location: string): ApiResponse<undefined> {
    return new ApiResponse(301, undefined, undefined, { Location: location });
  }

  static found(location: string): ApiResponse<undefined> {
    return new ApiResponse(302, undefined, undefined, { Location: location });
  }

  static dryRunSuccessful(): ApiResponse<string> {
    return ApiResponse.ok("Dry run completed successfully.");
  }

  static forbidden(
    message?: string,
    { useExactMessage = false }: { useExactMessage?: boolean } = {},
  ): ApiResponse<string> {
    return new ApiResponse(
      403,
      message ? (useExactMessage ? message : "Forbidden. " + message) : "Forbidden.",
    );
  }

  static notFound(message?: string): ApiResponse<string> {
    return new ApiResponse(404, message ? "Not found. " + message : "Not found.");
  }

  static invalidLimit(maxLimit: number): ApiResponse<string> {
    return new ApiResponse(400, `If provided, limit must be an integer between 1 and ${maxLimit}.`);
  }

  static invalidParameter(parameter: string): ApiResponse<string> {
    return ApiResponse.invalidRequest(
      `Parameter "${parameter}" is invalid.`,
    ) as ApiResponse<string>;
  }

  static parameterRequired(parameter: string): ApiResponse<string> {
    return ApiResponse.invalidRequest(
      "Missing required parameter '" + parameter + "'.",
    ) as ApiResponse<string>;
  }

  static requestBodyRequired(): ApiResponse<string> {
    return ApiResponse.invalidRequest("Missing request body.") as ApiResponse<string>;
  }

  static requestURITooLong(): ApiResponse<string> {
    return new ApiResponse(414, "Request URI too long.");
  }

  static serverError(err?: any): ApiResponse<string> {
    // There is no need to nest an existing serverError. Just return it as-is.
    if (err instanceof ApiResponse && err.statusCode === 500) {
      return err as ApiResponse<string>;
    }
    if (err instanceof Error && !(err instanceof CIDError)) {
      // We don't necessarily want to expose the stack here (caller should
      // wrap in CIDError to get that), but let's at least expose the message.
      CIDError.exposeErrorProperties(err, false);
    }
    return new ApiResponse(500, "Internal server error.", undefined, undefined, err);
  }

  static notImplemented(): ApiResponse<string> {
    return new ApiResponse(501, "Not implemented.");
  }

  static serviceUnavailable(err?: any): ApiResponse<string> {
    return new ApiResponse(503, "Service unavailable. " + err, undefined, undefined, err);
  }

  static unauthorized(err?: any, authURL?: string): ApiResponse<string> {
    const headers = authURL ? { "WWW-Authenticate": authURL } : undefined;
    return new ApiResponse(401, "Unauthorized. " + err, undefined, headers, err);
  }

  static contentTooLarge(errorMessage?: string): ApiResponse<{ errorMessage: string }> {
    return new ApiResponse(413, {
      errorMessage: errorMessage || "Content Too Large",
    });
  }

  static upgradeRequired(errorMessage?: string): ApiResponse<{ errorMessage: string }> {
    return new ApiResponse(426, {
      errorMessage: errorMessage || "Upgrade is required",
    });
  }

  static unavailableForLegalReasons(errorMessage?: string): ApiResponse<{ errorMessage: string }> {
    return new ApiResponse(451, {
      errorMessage: errorMessage || "Unavailable for Legal Reasons",
    });
  }

  static invalidProtection(): ApiResponse<string> {
    return new ApiResponse(486, "Execute order 486.");
  }

  static invalidRequest(
    message: string | object,
    hasReturnObject?: boolean,
  ): ApiResponse<string | object> {
    if (hasReturnObject) {
      return new ApiResponse(400, message);
    }
    const isString = typeof message === "string";
    if (!message || (isString && message.length < 1)) {
      throw new CIDError("InvalidRequest caller must provide message");
    }
    return new ApiResponse(
      400,
      "Invalid request. " + (isString ? message : JSON.stringify(message)),
    );
  }

  static methodNotAllowed(method: string): ApiResponse<string> {
    return new ApiResponse(405, `The "${method.toUpperCase()}" method is not allowed.`);
  }

  static ok<T = any>(response: T): ApiResponse<T> {
    return new ApiResponse<T>(200, response);
  }

  static noContent(): ApiResponse<undefined> {
    return new ApiResponse(204);
  }

  /**
   * format an existing page as a Paged Collection (don't call with full collection)
   * @param requestURI
   * @param deleteExtra - indicates whether we need to delete an extra item used to detect last page
   * @param items - array of items in this page
   * @param offset - new offset (pass for next page)
   * @param defaultLimit - page size
   * @param totalCount - complete collection length - if known
   * @param backOffset - offset of the previous ID to start from
   */
  // eslint-disable-next-line max-params
  static formatPagedCollection<T = any>(
    requestURI: string,
    deleteExtra: boolean,
    items: T[],
    offset: string | null,
    defaultLimit: number,
    totalCount?: number,
    backOffset?: string,
  ): ApiResponse {
    // this is the previous offset (if any)
    let previousID: string | qs.ParsedQs | string[] | qs.ParsedQs[] | undefined | null = null;
    let previousOffset: string | null = null;
    let next: string | null = null;
    let previous: string | null = null;
    let totalItems = totalCount;

    function buildURI(
      u: url.UrlWithStringQuery,
      requestOffset: string | null,
      limit: string | null,
    ) {
      // let u = url.parse(requestURI);
      const queryParams = querystring.parse(u.query!);
      const qs = _.clone(queryParams);

      if (backOffset) {
        previousID = backOffset;
      } else if (deleteExtra) {
        previousID = qs.offset;
      }

      if (limit) {
        qs.limit = limit;
      } else {
        delete qs.limit;
      }
      if (requestOffset) {
        qs.offset = requestOffset;
      } else {
        delete qs.offset;
      }

      return _.isEmpty(qs)
        ? `${u.protocol}//${u.host}${u.pathname}`
        : `${u.protocol}//${u.host}${u.pathname}?${querystring.stringify(qs)}`;
    }

    if (items && !_.isArray(items)) throw new Error("Items must be an array.");

    // Get the requested offset and limit.
    const u = url.parse(requestURI);
    const queryParams = querystring.parse(u.query!);

    // If no limit was specified in the query, then use the default.
    let limit: any = _.get(queryParams, "limit");
    let first: string;

    if (limit) {
      limit = Number.parseInt(limit);
      // Include limit in the first URL if passed in from the client.
      first = buildURI(u, null, limit);
    } else {
      limit = defaultLimit || DEFAULT_DEFAULT_LIMIT;
      first = buildURI(u, null, null);
    }

    let pageCount = -1;
    if (_.isNumber(totalItems)) {
      pageCount = Math.ceil(totalItems / limit);
    } else {
      totalItems = -1; // -1 means unknown
    }

    if (_.isString(offset)) {
      next = buildURI(u, offset, limit);
    }

    if (_.isString(previousID)) {
      // Adding a separator and reversed key to be able to differentiate between forward and backward offsets
      // when receiving request with any of them
      previousOffset = `${previousID as string}|reversed`;
      previous = buildURI(u, previousOffset, limit);
    }

    const body: IPaginatedResponse<T> = {
      items: [],
      pagination: {
        first: null,
        next,
        offset,
        pages: pageCount,
        previous, // TODO: deprecate ?
        previousOffset,
        limit,
        totalItems,
      },
    };

    if (totalItems === 0) {
      // If there are no items in the collection, then set the first page URI so it can be queried again in the future.
      // But leave everything else empty.
      body.pagination.first = requestURI;
    } else {
      // The first page is queried by not specifying an offset, but an optional limit.
      body.pagination.first = first;

      if (limit < -1) {
        return ApiResponse.invalidRequest({ items: [] }, true);
      } else if (limit === -1) {
        body.items = items;

        // all records
        body.pagination.next = null;
        body.pagination.pages = 1;
        body.pagination.offset = null;
        body.pagination.previousOffset = null;
      } else if (pageCount > 0) {
        // Check that the request is the last page
        // Case when last page has items.length === limit is handled by offset being null already
        if (items.length < limit) {
          body.items = items;
          body.pagination.next = null;

          if (deleteExtra) {
            body.pagination.offset = null;
          }
        } else {
          body.items = deleteExtra // remove the extra item that was being used to determine the last page
            ? _.dropRight(items)
            : items;
        }
      }
    }

    return ApiResponse.ok(body);
  }

  // eslint-disable-next-line max-params
  static pagedCollection(
    requestURI: string,
    items: any[],
    defaultLimit: number,
    ctx: IContext,
  ): ApiResponse {
    const protectionEnabled = (_.get(ctx, "params.protection", false) as boolean) === true;

    function buildURI(initialURI: string, offset: string | null, limit: string | null) {
      const u = url.parse(initialURI);
      const qs = structuredClone(querystring.parse(u.query!));

      if (limit) {
        qs.limit = limit;
      } else {
        delete qs.limit;
      }
      if (offset) {
        qs.offset = protectionEnabled && ctx.user?.ID ? protectValue(offset, ctx.user.ID) : offset;
      } else {
        delete qs.offset;
      }

      return _.isEmpty(queryParams)
        ? `${u.protocol}//${u.host}${u.pathname}`
        : `${u.protocol}//${u.host}${u.pathname}?${querystring.stringify(qs)}`;
    }

    if (items && !_.isArray(items)) {
      throw new Error("Items must be an array.");
    }

    const count = items.length;
    let inPage = false;

    // Get the requested offset and limit.
    const u = url.parse(requestURI);
    const queryParams = querystring.parse(u.query!);

    // If no requested offset specified, then use the ID of the first item. This starts us at the first page.
    let requestedOffset = _.get(queryParams, "offset");
    if (requestedOffset) {
      // Because it comes from the original request URL, the offset is not unprotected.
      // We need to unprotect it here if needed.
      if (_.get(ctx, "params.protection") === true) {
        ctx.logger.verbose("params.protection is on, unprotecting requestedOffset");
        requestedOffset =
          protectionEnabled && ctx.user?.ID
            ? unprotectValue(requestedOffset as string, ctx.user.ID)
            : requestedOffset;
      } else {
        ctx.logger.verbose("params.protection is off");
      }
    } else {
      requestedOffset = count === 0 ? null : items[0].ID;
      inPage = true;
    }

    // If no limit was specified in the query, then use the default.
    let limit: any = _.get(queryParams, "limit");
    limit = limit ? Number.parseInt(limit) : defaultLimit || DEFAULT_DEFAULT_LIMIT;

    const body: IPaginatedResponse<unknown> = {
      items: [],
      pagination: {
        first: null,
        next: null,
        offset: requestedOffset as string,
        pages: Math.ceil(items.length / limit),
        previous: null,
        previousOffset: null,
        limit,
        totalItems: count || 0,
      },
    };

    if (count === 0) {
      // If there are no items in the collection, then set the first page URI so it can be queried again
      // in the future. But leave everything else empty.
      body.pagination.first = requestURI;
      body.pagination.offset = requestedOffset as string;
    } else {
      // The first page is queried by not specifying an offset, but an optional limit.
      body.pagination.first = buildURI(requestURI, null, null);

      if (limit < -1) {
        return ApiResponse.invalidRequest({ items: [] }, true);
      } else if (limit === -1) {
        body.pagination.previous = null;
        body.pagination.next = null;
        body.pagination.pages = 1;
        body.pagination.totalItems = count;
        body.pagination.offset = null;

        body.items = items;
      } else {
        let previousID = null;

        // The last page can be determined by calculating the beginning of the last page and subtracting one.
        let lastPageIndex = (body.pagination.pages - 1) * limit;
        if (lastPageIndex <= 0) lastPageIndex = 1; // We'll subtract 1 in the next line to put us at 0.

        for (let i = 0; i < count; i++) {
          const item = items[i];

          // If the user didn't specify an offset, or the previous ID matches the requested offset,
          // then start adding items at the first.
          // If the previous ID was the requested offset, then start adding items to the collection.
          if (!inPage && previousID == requestedOffset) inPage = true;

          if (inPage) {
            body.items.push(item);

            // Once we have entered the requested page, set the URL for the previous page.
            if (!body.pagination.previous) {
              const offsetForPreviousPage = i - limit - 1;

              if (offsetForPreviousPage < 0) {
                body.pagination.previous = body.pagination.first;
                body.pagination.previousOffset = null;
              } else {
                body.pagination.previous = buildURI(
                  requestURI,
                  items[offsetForPreviousPage].ID,
                  limit,
                );
                body.pagination.previousOffset = items[offsetForPreviousPage].ID;
              }
            }

            if (body.items.length === limit) {
              // The offset for the next page should be the ID of the last record in the collection being returned.
              body.pagination.next = buildURI(requestURI, items[i].ID, limit);
              body.pagination.offset = items[i].ID;

              // If we're on the first page, then make sure there is no previous URI.
              if (i <= limit) {
                body.pagination.previous = null;
              }

              // If we added the last item from the original array, then disable forward pagination.
              // We are on the last page and there is nothing more to get.
              if (i === count - 1) {
                body.pagination.next = null;
                body.pagination.offset = null;
              }

              break;
            }

            // If we added the last item from the original array, then disable forward pagination.
            // We are on the last page and there is nothing more to get.
            if (i === count - 1) {
              body.pagination.next = null;
              body.pagination.offset = null;
              break;
            }
          }

          // Remember this ID as the previous ID, which we'll evaluate during the next loop.
          previousID = item.ID;
        }
      }
    }

    return ApiResponse.ok(body);
  }

  public getError(): any {
    return this.origError;
  }

  public toString(): string {
    const bodyAsStr = String(this.body);
    if (bodyAsStr != "[object Object]") {
      return bodyAsStr;
    }
    return `ApiResponse: ${this.statusCode}`;
  }

  public toJSON(): IApiResponse {
    return {
      statusCode: this.statusCode,
      body: this.body,
      isBase64Encoded: this.isBase64Encoded,
      headers: this.headers,
    };
  }
}
