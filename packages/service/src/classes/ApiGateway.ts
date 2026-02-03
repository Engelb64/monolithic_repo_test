import _ from "lodash";
import * as querystring from "qs";

import {
  ApiResponse,
  CIDError,
  Utils,
  type Api,
  type IApiResponse,
  type IContext,
  type Lambda,
} from "@core/common";
import { Trace } from "@core/logger";

import { replaceParamsWithValues } from "./LambdaApi";

export type IAuthorizerEvent = {
  authorizationToken: string | undefined;
  headers: Record<string, string>;
  methodArn: string;
  path: string;
  type: string;
};

export function convertEvent(originalEvent: any): any {
  //This allows for kickstart requests, which have no body.
  if (!originalEvent) return null;

  //If the event is the output of request-mapping template, then do nothing.
  if (isProxyEvent(originalEvent)) {
    //Convert the event into our internal model.
    const event: Record<string, any> = {
      httpMethod: originalEvent.httpMethod,
      requestURI: "Unset",
      requestPath: originalEvent.path,
      resourcePath: _.get(originalEvent, "requestContext.resourcePath"),
      pathParams: originalEvent.pathParameters ?? {},
      queryParams: originalEvent.queryStringParameters ?? {},
      headers: originalEvent.headers ?? {},
      requestBody: originalEvent.body,
      debug: false,
      dryRun: false,
      context: {
        requestID: _.get(originalEvent, "requestContext.requestId"),
        caller: "API Gateway",
        calledBy: ["API Gateway"],
        timeout: 29000,
      },
    };

    //Derive the full requested URL, including query params.
    //We can use this for paginated responses, new resource URLs, etc.
    //NOTE: This is only used for v3+ services.
    const host = _.get(event, "headers.Host");
    if (host) {
      let requestURI = `https://${host}${event.requestPath}`;

      if (event.queryParams && !_.isEmpty(event.queryParams)) {
        requestURI += "?" + querystring.stringify(event.queryParams);
      }

      event.requestURI = requestURI;
    }

    //Get values from special header in case they are needed later.
    if (originalEvent.headers) {
      event.authorization = getHeaderValue(originalEvent.headers, "Authorization");
      event.debug = getHeaderValue(originalEvent.headers, "X-Debug");
      event.dryRun = getHeaderValue(originalEvent.headers, "X-DryRun");
      event.logLevel = getHeaderValue(originalEvent.headers, "X-LogLevel");
    }

    //Get the user info from the authorizer.
    const authorizerContext: any = _.get(originalEvent, "requestContext.authorizer");
    if (authorizerContext) {
      event.context.principalID = authorizerContext.principalId;
      event.context.user = authorizerContext.user;
    }

    return event;
  } else {
    return originalEvent;
  }
}

/**
 * Returns the value for the specified header name, regardless of header string case (html headers are case insensitive).
 * Returns undefined if there is no match.
 */
export function getHeaderValue(
  headers: Record<string, string | undefined>,
  key: string,
): string | undefined {
  if (headers) {
    const keyToMatch = key.toLowerCase();
    for (const [headerKey, headerValue] of Object.entries(headers)) {
      if (headerKey.toLowerCase() === keyToMatch) {
        return headerValue;
      }
    }
  }
  return undefined;
}

export function getRequestIDs(event: any, context: Lambda.ILambdaContext): string[] {
  let ids: string[] = [];

  // If we have one, use the SNS message id as the primary request id
  const messageID = _.get(event, "Records[0].Sns.MessageId");
  if (messageID) {
    ids.push(messageID);
  }

  // Request ID was passed as part of the body to the proxy.
  let requestID = _.get(event, "requestBody.requestID");
  if (requestID) {
    ids.push(requestID);
  }

  // Request ID is in the context for mapped requests (old style in API Gateway).
  requestID = _.get(event, "context.requestID");
  if (requestID) {
    ids.push(requestID);
  }

  // event received from API Gateway proxy mode
  if (isProxyEvent(event)) {
    requestID = _.get(event, "requestContext.requestId");
    if (requestID) {
      ids.push(requestID);
    }
  }

  requestID = _.get(context, "awsRequestId");
  if (requestID) {
    ids.push(requestID);
  }

  // I don't know how we get null ids through the checks above, but some manage to appear.
  ids = ids.filter(Boolean);

  // If for some reason we still haven't found an id, let's generate one.
  if (ids.length == 0) {
    ids.push(Utils.newID());
  }

  // Ensure we have something unique at the beginning of the list to better trace "cronjob" requests
  if (ids[0] == "cronjob") {
    ids.unshift(Utils.newID());
  }

  return ids;
}

export function isProxyEvent(event: any): boolean {
  return (
    _.isObject(event) &&
    Object.prototype.hasOwnProperty.call(event, "resource") &&
    Object.prototype.hasOwnProperty.call(event, "path")
  );
}

function proxiedApiError(err: any): IApiResponse {
  if (_.isString(err.body)) err.body = { errorMessage: err.body };
  return convertApiResponse(err);
}

// eslint-disable-next-line max-params
export function formatProxiedError(
  startTime: number,
  request: Api.IRequest,
  origErr: unknown,
  ctx: IContext,
): IApiResponse {
  let err: any = origErr;

  // A kickstart will result in a WARMUP error response, so we can break out of the Async task list.
  // The response will not be proxied through API Gateway since it wasn't invoked from it.
  if (err === "WARMUP") {
    ctx.logger.verbose("LAMBDA WARMUP");
    return ApiResponse.noContent();
  }

  if (err === "CONFIG") {
    // An event configuration error will result in a CONFIG error response, so we can break out of the Async task list.
    err = ApiResponse.serverError();
  } else if (ApiResponse.isApiResponse(err)) {
    if (_.isNil(err.isApiResponse)) {
      // This block exists for compatibility with services/tests that throw an
      // IApiResponse POJO instead of the newer ApiResponse class (or a compatible
      // object e.g. in LambdaServiceRequest). Thus, we log the handled error and
      // make sure we trace this so we can fix it.
      // TODO: get everything to a point where we can remove this block.
      const tracedError = new Error(
        `Handled legacy non-ApiResponse; statusCode: ${err.statusCode}`,
      );
      ctx.logger.error(String(tracedError), { error: CIDError.exposeErrorProperties(err) });
      Trace.exception(tracedError, { extra: { origError: err } });
    }
    // If we got an error in IApiResponse format. Log it and return
    if (err.statusCode < 500) {
      ctx.logger.warn(`statusCode: ${err.statusCode}`, {
        error: CIDError.exposeErrorProperties(err),
      });
    } else {
      Trace.exception(err);
      ctx.logger.error(`statusCode: ${err.statusCode}`, {
        error: CIDError.exposeErrorProperties(err),
      });
    }
  } else {
    // We got an unexpected error, not in IApiResponse format. Log it and return Internal Server Error instead.
    Trace.exception(err);
    ctx.logger.error("Unexpected error.", { error: CIDError.exposeErrorProperties(err) });
    err = ApiResponse.serverError(err);
  }

  // Inject CORS headers into the response (yes, errors get them, too)
  injectCORSHeaders(err, ctx, request);

  return proxiedApiError(err);
}

// eslint-disable-next-line max-params
export function formatProxiedResponse(
  startTime: number,
  request: Api.IRequest,
  origResponse: IApiResponse,
  ctx: IContext,
): IApiResponse {
  let response: IApiResponse = origResponse;
  // Do we need to wrap or re-write the response?
  if (!response) {
    response = ApiResponse.noContent();
  } else if (!response.body && !response.statusCode) {
    response = ApiResponse.ok(response);
  } else if (!response.body && response.statusCode !== 204 && response.statusCode < 300) {
    // While we want to allow empty-body redirect responses, others really should have
    // been mapped to noContent by the originating code. If we don't see any of these
    // traced exceptions, this whole check can just be removed.
    Trace.exception(new Error("malformed/remapped 204 response should be fixed"), {
      extra: { origResponse: response },
      level: "warning",
    });
    response = ApiResponse.noContent();
  } else if (!Object.prototype.hasOwnProperty.call(response, "statusCode")) {
    response = ApiResponse.ok(response);
  } else if (response.statusCode >= 400) {
    // Some services will return an error instead of throwing it.
    // Let's make sure those get routed/logged properly.
    return formatProxiedError(startTime, request, response, ctx);
  }

  // Inject CORS headers into the response (if it doesn't already have them)
  injectCORSHeaders(response, ctx, request);

  response = convertApiResponse(response);

  ctx.logger.verbose("Response for API Gateway", { response });

  return response;
}

/** Convert our ApiResponse to the format required by API Gateway in Proxy mode. */
export function convertApiResponse(response: IApiResponse): IApiResponse {
  if (!response.isBase64Encoded) response.isBase64Encoded = false;
  if (!response.headers) response.headers = {};
  let contentType = _.get(response, "headers.Content-Type");
  if (!contentType) {
    contentType = "application/json";
    _.set(response, "headers.Content-Type", contentType);
  }

  if (response.body && contentType !== "text/html") {
    response.body = JSON.stringify(response.body);
  }

  // TRAV-1700 API Gateway returns a 502 if we don't filter out unknown properties
  return {
    statusCode: response.statusCode,
    body: response.body,
    isBase64Encoded: response.isBase64Encoded,
    headers: response.headers,
    multiValueHeaders: response.multiValueHeaders,
  };
}

/**
 * If the response does not already contain CORS headers (we don't want to override nonstandard
 * special cases), this function adds appropriate CORS headers to the provided response object.
 */
export function injectCORSHeaders(
  response: IApiResponse,
  ctx: IContext,
  request: Api.IRequest,
): void {
  // Don't modify CORS headers if the handler already injected its own custom ones.
  if (!_.isEmpty(response.headers?.["Access-Control-Allow-Origin"])) {
    return;
  }

  // Don't return CORS headers if the client did not request them (i.e. not a browser)
  let origin = getHeaderValue(request.headers, "origin");
  if (!origin) {
    return;
  }

  // Get/validate the proxied path. If no OpenAPI spec is defined, then we should assume
  // the endpoint is not enabled for CORS, and no headers will be added.
  const apiPath = ctx.params?.OpenAPI?.paths?.[request.resourcePath];
  if (!apiPath) {
    return;
  }

  const pathMethods = new Set(Object.keys(apiPath).map((s) => s.toUpperCase()));
  pathMethods.add("OPTIONS");

  // If this is an OPTIONS request, we need to parse the API to find others that might match
  if (pathMethods.size == 1 || request.httpMethod === "OPTIONS") {
    // First, render the current path into something we can compare with the possible parameters
    // in the other API paths.
    const pathParts = replaceParamsWithValues(request, false).split("/");

    for (const [resourcePath, pathConfig] of Object.entries(ctx.params!.OpenAPI.paths)) {
      // No idea why pathConfig should be blank, but let's check just in case.
      if (!pathConfig) {
        continue;
      }
      // Skip the current path pattern, since we've already examined it.
      if (resourcePath === request.resourcePath) {
        continue;
      }
      // Parse the parts to see if the current requestPath would match the parameters.
      let match = true;
      for (const [i, part] of resourcePath.split("/").entries()) {
        if (part.startsWith("{")) {
          if (part.endsWith("+}")) {
            break; // Greedy param means we should be able to just break out of the loop
          } else if (part.endsWith("}")) {
            continue; // Otherwise, we can skip comparing just this one parameter
          }
        }
        if (part !== pathParts[i]) {
          match = false;
          break;
        }
      }
      if (match) {
        Object.keys(pathConfig as Record<string, any>).map((s) => pathMethods.add(s.toUpperCase()));
      }
    }

    // Did we truly not find an existing API resource to match this OPTIONS request?
    // if (pathMethods.size == 1 && request.httpMethod === 'OPTIONS') {
    // 	This block is left in place as a reminder that CORS preflight handling seems
    // 	to prefer that we do NOT send 404 for missing endpoints because the browser
    // 	will be able to infer that via Access-Control-Allow-Methods.
    // }
  }

  if (origin) {
    origin = origin.toLowerCase();
    if (origin.endsWith("/localhost") || origin.endsWith("/localhost:3000")) {
      // Localhost is ok for web development
    } else if (origin.startsWith("https://")) {
      if (origin.endsWith(".app-center.com") || origin.endsWith(".center.sh")) {
        // Various web clients (admin, dev, stage, f1, etc,)
      } else if (origin.endsWith(".touchstoneid.com")) {
        // e.g. travel.touchstoneid.com (Gant travel test portal)
      } else if (origin.endsWith(".centercard.com")) {
        // Not sure why our API servers would need CORS headers, but let's allow it
      } else {
        // Note: "dev mother duck" used to exist at "https://dp7thadc13dfa.cloudfront.net"
        //       but has been removed as it should no longer be used.
        // Unrecognized domain: fall back to default
        origin = undefined;
      }
    } else {
      // Require HTTPS: fall back to default
      origin = undefined;
    }
  }
  // If no valid origin was provided, default to the production web app
  if (!origin) {
    origin = "https://my.app-center.com";
  }

  if (!response.headers) {
    response.headers = {};
  }

  response.headers["Timing-Allow-Origin"] = origin;
  response.headers["Access-Control-Allow-Origin"] = origin;
  response.headers.Vary = "Origin";

  // It appears to be acceptable to just return all possible methods, rather than trying
  // to validate the requests's Access-Control-Request-Method against this list.
  // Also: sort this so unit tests can expect something consistent.
  response.headers["Access-Control-Allow-Methods"] = [...pathMethods].sort().join(",");

  // Request headers client is allowed to send to this endpoint
  response.headers["Access-Control-Allow-Headers"] = [
    // Automatically allowed. Don't need to explicitly expose, but it doesn't hurt.
    // https://developer.mozilla.org/en-US/docs/Glossary/CORS-safelisted_request_header
    "accept",
    "accept-language",
    "content-language",
    "content-type",
    // Other headers we choose to allow:
    "authorization",
    "user-agent",
    "x-amz-date",
    "x-amz-security-token",
    "x-api-key",
    "x-datadog-origin",
    "x-datadog-parent-id",
    "x-datadog-sampling-priority",
    "x-datadog-tags",
    "x-datadog-trace-id",
  ].join(",");

  // Response headers the browser is allowed to share to client javascript
  // This list is the "default safe headers" plus a few more.
  response.headers["Access-Control-Expose-Headers"] = [
    // Automatically allowed. Don't need to explicitly expose, but it doesn't hurt.
    // https://developer.mozilla.org/en-US/docs/Glossary/CORS-safelisted_response_header
    "cache-control",
    "content-language",
    "content-length",
    "content-type",
    "expires",
    "last-modified",
    "pragma",
    // Other headers we choose to allow:
    "connection",
    "content-encoding",
    "date",
    "via",
    "x-amz-apigw-id",
    "x-amz-cf-id",
    "x-amz-cf-pop",
    "x-amzn-requestod",
    "x-amzn-trace-id",
    "x-cache",
    "x-datadog-origin",
    "x-datadog-parent-id",
    "x-datadog-sampling-priority",
    "x-datadog-tags",
    "x-datadog-trace-id",
    "x-final-url",
  ].join(",");

  // We don't use cookies, so we don't need to provide this header. Any endpoint that
  // needs to provide CORS-safe cookies should inject its own Access-Control-Allow-Origin
  // header to cause this entire method to be bypassed.
  // response.headers["Access-Control-Allow-Credentials"] = 'true';
}
