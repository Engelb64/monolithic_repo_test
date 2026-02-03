import axios, {
  type AxiosInstance,
  type AxiosRequestConfig,
  type AxiosResponse,
  type CreateAxiosDefaults,
} from "axios";
import { ProxyAgent } from "proxy-agent";

import type { IContext } from "../interfaces/Types";

// Re-export a number of types from axios so clients don't need it
// as a direct dependency. We haven't renamed these to "http" (yet)
// to avoid confusion with existing types like IHttpResponse,
export {
  isAxiosError,
  AxiosHeaders,
  type AxiosError,
  type AxiosRequestConfig,
  type AxiosResponse,
  type AxiosResponseHeaders,
  type Method as THttpMethod,
  type RawAxiosResponseHeaders,
} from "axios";

/**
 * Typing to enable MockHttpClient in unit tests.
 */
export type THttpClient = {
  delete: AxiosInstance["delete"];
  get: AxiosInstance["get"];
  head: AxiosInstance["head"];
  options: AxiosInstance["options"];
  patch: AxiosInstance["patch"];
  post: AxiosInstance["post"];
  put: AxiosInstance["put"];
  request: AxiosInstance["request"];

  setCtx?(ctx?: IContext): void;
};

/**
 * Wrapper that returns either the current ctx httpClient or a new instance.
 * Also activates HttpClient protections against using it in unit tests.
 */
export function getHttpClient(ctx?: IContext, config?: CreateAxiosDefaults) {
  let client = ctx?.params?.httpClient;
  if (!client) {
    const useConfig: CreateAxiosDefaults = config || {};

    // When in test context, we usually want to be able to check/debug 4xx responses,
    // so override the axios default so those responses can be returned to tests.
    if (!useConfig.validateStatus && (ctx?.params?.IsUnitTest || ctx?.params?.IsIntegrationTest)) {
      useConfig.validateStatus = (status) => status < 500;
    }

    client = new HttpClient(useConfig);
  }

  if (ctx && client.setCtx) {
    client.setCtx(ctx);
  }

  return client;
}

/**
 * Wrapper around axios.create to ensure we set Amex http proxy config.
 *
 * It is preferable to use HttpClient or getHttpClient() instead of this method,
 * however there are some third party libraries (like the SOAP library) that
 * require an actual axios instance, so we need this method to enable them to
 * work properly with the Amex HTTP proxy.
 *
 * Allowing it to detect the proxy settings from environment variables
 * does not properly encode the password for the authenticated proxy.
 *
 * The following Axios issues are not exact, but likely related:
 * - https://github.com/axios/axios/issues/4533
 * - https://github.com/axios/axios/issues/6330
 */
export function createAxios(config?: CreateAxiosDefaults): AxiosInstance {
  const proxyConfig: CreateAxiosDefaults = {};

  const httpsProxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  if (httpsProxy) {
    proxyConfig.httpsAgent = new ProxyAgent();
    proxyConfig.proxy = false; // Disable Axios auto-detect proxy handling
  }

  const httpProxy = process.env.HTTP_PROXY || process.env.http_proxy;
  if (httpProxy) {
    proxyConfig.httpAgent = new ProxyAgent();
    proxyConfig.proxy = false; // Disable Axios auto-detect proxy handling
  }

  return axios.create({ ...proxyConfig, ...config });
}

/**
 * Wrapper around AxiosInstance and its methods so we can pre-configure things
 * like the Amex HTTP proxy for developer workstations.
 */
export class HttpClient implements THttpClient {
  private _axios: AxiosInstance;

  constructor(config?: CreateAxiosDefaults) {
    this._axios = createAxios(config);
  }

  setCtx(ctx?: IContext) {
    if (ctx?.params?.IsUnitTest) {
      throw new Error("Misconfigured unit tests. HttpClient should not be used in unit tests.");
    }
  }

  public request<T = any, R = AxiosResponse<T>, D = any>(
    config: AxiosRequestConfig<D>,
  ): Promise<R> {
    return this._axios.request<T, R, D>(config);
  }

  public get<T = any, R = AxiosResponse<T>, D = any>(
    url: string,
    config?: AxiosRequestConfig<D>,
  ): Promise<R> {
    return this._axios.get<T, R, D>(url, config);
  }

  public delete<T = any, R = AxiosResponse<T>, D = any>(
    url: string,
    config?: AxiosRequestConfig<D>,
  ): Promise<R> {
    return this._axios.delete<T, R, D>(url, config);
  }

  public head<T = any, R = AxiosResponse<T>, D = any>(
    url: string,
    config?: AxiosRequestConfig<D>,
  ): Promise<R> {
    return this._axios.head<T, R, D>(url, config);
  }

  public options<T = any, R = AxiosResponse<T>, D = any>(
    url: string,
    config?: AxiosRequestConfig<D>,
  ): Promise<R> {
    return this._axios.options<T, R, D>(url, config);
  }

  public post<T = any, R = AxiosResponse<T>, D = any>(
    url: string,
    data?: D,
    config?: AxiosRequestConfig<D>,
  ): Promise<R> {
    return this._axios.post<T, R, D>(url, data, config);
  }

  public put<T = any, R = AxiosResponse<T>, D = any>(
    url: string,
    data?: D,
    config?: AxiosRequestConfig<D>,
  ): Promise<R> {
    return this._axios.put<T, R, D>(url, data, config);
  }

  public patch<T = any, R = AxiosResponse<T>, D = any>(
    url: string,
    data?: D,
    config?: AxiosRequestConfig<D>,
  ): Promise<R> {
    return this._axios.patch<T, R, D>(url, data, config);
  }
}
