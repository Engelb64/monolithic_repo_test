import type { AxiosRequestConfig } from "@core/common";

import { API } from "./API";

export class CostCenters extends API {
  constructor(environment: string, apiVersion: string, accessToken: string) {
    super(environment, apiVersion, "costcenters", accessToken);
  }

  // eslint-disable-next-line max-params
  create(name: string, externalID: string | null, parentCostCenterID: string, orgID?: string) {
    const options: AxiosRequestConfig = {
      method: "POST",
      url: String(this.resourceURI),
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
      data: {
        name,
        externalID,
        parentCostCenterID,
      },
    };

    // CR calling?
    if (orgID) {
      options.url += `?orgid=${orgID}`;
    }

    return this.sendRequest(options);
  }

  getCostCenter(id: string, orgID?: string) {
    const options = {
      method: "GET",
      url: `${this.resourceURI}/${id}`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    // CR calling?
    if (orgID) {
      options.url += `?orgid=${orgID}`;
    }

    return this.sendRequest(options);
  }

  getCostCenters(orgID?: string) {
    const url = String(this.resourceURI);
    const options = {
      method: "GET",
      url,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    // CR calling?
    if (orgID) {
      options.url += `?orgid=${orgID}`;
    }

    return this.sendRequest(options);
  }

  delete = async (costCenterID: string) => {
    const options: any = {
      method: "DELETE",
      url: `${this.resourceURI}/${costCenterID}`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    return this.sendRequest(options);
  };

  patch = async (costCenterID: string, body: unknown) => {
    const options: AxiosRequestConfig = {
      method: "PATCH",
      url: `${this.resourceURI}/${costCenterID}`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
      data: body,
    };

    return this.sendRequest(options);
  };
}
