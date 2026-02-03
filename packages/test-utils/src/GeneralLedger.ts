import type { AxiosRequestConfig } from "@core/common";

import { API } from "./API";

export class GeneralLedger extends API {
  constructor(environment: string, apiVersion: string, accessToken: string) {
    super(environment, apiVersion, "generalledger", accessToken);
  }

  addEntry(name: string, code: string, orgID?: string) {
    const options: AxiosRequestConfig = {
      method: "POST",
      url: String(this.resourceURI),
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
      data: { name, code },
    };

    // CR calling?
    if (orgID) {
      options.params = { orgid: orgID };
    }

    return this.sendRequest(options);
  }

  getOne(id: string) {
    const options = {
      method: "GET",
      url: `${this.resourceURI}/${id}`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    return this.sendRequest(options);
  }

  getQuery() {
    const options = {
      method: "GET",
      url: String(this.resourceURI),
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    return this.sendRequest(options);
  }

  deleteEntry(glAccountID: string, orgID?: string) {
    const options: AxiosRequestConfig = {
      method: "DELETE",
      url: `${this.resourceURI}/${glAccountID}`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    // CR calling?
    if (orgID) {
      options.params = options.params || {};
      options.params["orgid"] = orgID;
      options.url = `${options.url}?orgid=${orgID}`;
    }

    return this.sendRequest(options);
  }
}
