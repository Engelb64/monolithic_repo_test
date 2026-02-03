import type { AxiosRequestConfig, AxiosResponse, THttpClient } from "@core/common";

/**
 * Mock of HttpClient for use in unit tests, to prevent live internet access.
 */
export class MockHttpClient implements THttpClient {
  public request<T = any, R = AxiosResponse<T>, D = any>(
    _config: AxiosRequestConfig<D>,
  ): Promise<R> {
    throw new Error("You must mock this method in your tests.");
  }

  public get<T = any, R = AxiosResponse<T>, D = any>(
    _url: string,
    _config?: AxiosRequestConfig<D>,
  ): Promise<R> {
    throw new Error("You must mock this method in your tests.");
  }

  public delete<T = any, R = AxiosResponse<T>, D = any>(
    _url: string,
    _config?: AxiosRequestConfig<D>,
  ): Promise<R> {
    throw new Error("You must mock this method in your tests.");
  }

  public head<T = any, R = AxiosResponse<T>, D = any>(
    _url: string,
    _config?: AxiosRequestConfig<D>,
  ): Promise<R> {
    throw new Error("You must mock this method in your tests.");
  }

  public options<T = any, R = AxiosResponse<T>, D = any>(
    _url: string,
    _config?: AxiosRequestConfig<D>,
  ): Promise<R> {
    throw new Error("You must mock this method in your tests.");
  }

  public post<T = any, R = AxiosResponse<T>, D = any>(
    _url: string,
    _data?: D,
    _config?: AxiosRequestConfig<D>,
  ): Promise<R> {
    throw new Error("You must mock this method in your tests.");
  }

  public put<T = any, R = AxiosResponse<T>, D = any>(
    _url: string,
    _data?: D,
    _config?: AxiosRequestConfig<D>,
  ): Promise<R> {
    throw new Error("You must mock this method in your tests.");
  }

  public patch<T = any, R = AxiosResponse<T>, D = any>(
    _url: string,
    _data?: D,
    _config?: AxiosRequestConfig<D>,
  ): Promise<R> {
    throw new Error("You must mock this method in your tests.");
  }
}
