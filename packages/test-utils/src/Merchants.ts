import _ from "lodash";

import { API } from "./API";

export class Merchants extends API {
  constructor(environment: string, apiVersion: string, accessToken: string) {
    super(environment, apiVersion, "merchants", accessToken);
  }

  /************************
   * async versions
   *************************/

  /** @deprecated use center-sdk */
  static async asyncGetMerchants(environment: string, apiVersion: string, token: string) {
    const service = new Merchants(environment, apiVersion, token);
    const options = {
      method: "GET",
      url: String(service.resourceURI),
      headers: {
        Authorization: `Bearer ${service.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    return service.sendRequest(options);
  }

  /** @deprecated use center-sdk */
  // eslint-disable-next-line max-params
  static async asyncPostQuery(
    environment: string,
    apiVersion: string,
    query: object,
    token: string,
    queryParams?: string,
  ) {
    const service = new Merchants(environment, apiVersion, token);
    const options = {
      method: "POST",
      url: `${service.resourceURI}/search`,
      headers: {
        Authorization: `Bearer ${service.accessToken}`,
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
      data: query,
    };

    if (queryParams) {
      options.url = options.url + "?" + queryParams;
    }

    return service.sendRequest(options);
  }
}
