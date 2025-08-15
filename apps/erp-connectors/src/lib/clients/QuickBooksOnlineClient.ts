import assert from "assert";
import type { AxiosRequestConfig } from "axios";
import _ from "lodash";

import type { IContext } from "@core/common";

import { Connector } from "../connectors/base/Connector";
import type { IAccessToken } from "../connectors/base/IAccessToken";

type CallAPIInput = {
  params: AxiosRequestConfig;
  token: IAccessToken;
  suppressLogging?: boolean;
};

export class QuickBooksOnlineClient {
  apiBaseURI: string;
  companyID: string | undefined;

  constructor(apiBaseURI: string, companyID?: string) {
    assert(apiBaseURI, "Missing apiBaseURI.");
    this.apiBaseURI = apiBaseURI;

    //Company ID is specific to QBO for now. If other ERPs require this from us,
    //then we can move this logic to the base class.
    if (companyID) this.companyID = companyID;
  }

  public async callAPI(ctx: IContext, { params, token, suppressLogging = false }: CallAPIInput) {
    //When an API call is retried, the params.url will already contain the base URL.
    //If the base URL isn't in the URL, then add it.
    if (!params.url?.includes(this.apiBaseURI)) params.url = this.apiBaseURI + params.url;

    _.set(params, "headers.authorization", `bearer ${token.access_token}`);

    return await Connector.callAPI(params, ctx, suppressLogging);
  }

  public static getVendorName(displayName: string): string {
    return `${displayName} (Vendor)`.trim();
  }
}
