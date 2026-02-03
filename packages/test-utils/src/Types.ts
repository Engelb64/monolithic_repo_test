import type { TypeCheckContext } from "vitest/node";

import type {
  AxiosResponse,
  AxiosResponseHeaders,
  IContext,
  RawAxiosResponseHeaders,
} from "@core/common";
import type { LambdaApi } from "@core/service";

// FIXME: replace T=any with T=unknown
export type IHTTPResponse<T = any> = {
  statusCode: number;
  ID?: string;
  body?: T;
  headers?: RawAxiosResponseHeaders | AxiosResponseHeaders;
  statusMessage?: string;
};

export type ITypedHTTPResponse<T> = Omit<IHTTPResponse, "body"> & {
  body: NonNullable<T>;
};

export type TRequestOptions = {
  dryRun?: boolean;
  showLogs?: boolean;
};

export type APICallback = (err?: any, response?: AxiosResponse, body?: any) => void;

/**
 * This is the format that API errors are returned in.
 * Provide it to IHTTPResponse for tests that need to validate an error message.
 */
export type ILambdaErrorBody = { errorMessage: string };

export type IApiRequest<T = object | object[] | string | string[] | number | number[] | undefined> =
  {
    httpMethod: string;
    url: string;
    body?: T;
    dryRun?: boolean;
    headers?: Record<string, string>;
    pathParams?: Record<string, string>;
    // FIXME: this should be Record<Lowercase<string>, ...> but we have a lot of tests (and api code!) that do not comply with the spec
    queryParams?: Record<string, string | number | boolean | null | undefined>;
    showLogs?: boolean | undefined;
  };

export type AllowedApiRequestTypes = object | object[] | string | number | undefined;

/**
 * This is the type used by the `callAPI` function used throughout several tests.
 * It is not yet deprecated, but is under consideration for removal and replacement with vitest mocks
 */
export type IApiCaller = <T = unknown, Q = AllowedApiRequestTypes>(
  request: IApiRequest<Q>,
  requestOptions?: TRequestOptions,
) => Promise<IHTTPResponse<T>>;

/**
 * Base context type for vitest that ensures at least ctx is available
 */
export type BaseTestContext = TypeCheckContext & {
  ctx: IContext;
};

/**
 * Base context type for vitest that include ctx and API interaction types
 */
export type BaseAPITestContext<API extends LambdaApi = LambdaApi> = BaseTestContext & {
  api: API;
  callAPI: IApiCaller;
};
