import type { AxiosRequestConfig, IAddress, IUserExternal } from "@core/common";

import { Expect } from "./Expect";
import { HTTPRequest } from "./HTTPRequest";

export class Users extends HTTPRequest {
  accessToken = "";
  resourceURI = "";
  version = "";

  constructor(environment: string, apiVersion: string, accessToken: string) {
    super(environment);
    this.accessToken = accessToken;
    this.version = apiVersion;

    this.resourceURI = apiVersion === "v2.0" ? `/${this.version}/users` : `/users/${this.version}`;
  }

  // eslint-disable-next-line max-params
  createUser(
    orgID: string,
    firstName: string,
    lastName: string,
    loginID: string,
    defaultCostCenter: string,
    costCenters: string[],
    address: IAddress,
    password?: string,
  ) {
    const options = {
      method: "POST",
      url: String(this.resourceURI),
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
      },
      data: {
        orgID,
        roles: ["SP"],
        emailAddress: loginID,
        loginID,
        firstName,
        lastName,
        billingAddress: address,
        costCenterIDs: costCenters,
        defaultCostCenterID: defaultCostCenter,
      },
    };

    if (password) {
      options.data["password"] = password;
    }

    return this.sendRequest(options);
  }

  // eslint-disable-next-line max-params
  createUserWithRoles(
    orgID: string,
    firstName: string,
    lastName: string,
    loginID: string,
    defaultCostCenter: string,
    costCenters: string[],
    roles: string[],
    insightsViewerOf: any,
    address: IAddress,
  ) {
    const options = {
      method: "POST",
      url: String(this.resourceURI),
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
      },
      data: {
        orgID,
        roles,
        emailAddress: loginID,
        loginID,
        firstName,
        lastName,
        billingAddress: address,
        costCenterIDs: costCenters,
        defaultCostCenterID: defaultCostCenter,
        insightsViewerOf,
      },
    };

    return this.sendRequest(options);
  }

  // eslint-disable-next-line max-params
  createFM(
    orgID: string,
    firstName: string,
    lastName: string,
    loginID: string,
    defaultCostCenter: string,
    costCenters: string[],
    password: string,
    address: IAddress,
  ) {
    const options = {
      method: "POST",
      url: String(this.resourceURI),
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
      },
      data: {
        orgID,
        roles: ["SP", "FM"],
        emailAddress: loginID,
        loginID,
        firstName,
        lastName,
        billingAddress: address,
        password,
        costCenterIDs: costCenters,
        defaultCostCenterID: defaultCostCenter,
      },
      params: { nowelcomeemail: true },
    };

    // CR calling?
    if (orgID) {
      options.params["orgid"] = orgID;
    }

    return this.sendRequest(options);
  }

  get(ID: string, orgID?: string) {
    const options: AxiosRequestConfig = {
      method: "GET",
      url: `${this.resourceURI}/${ID}`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
      },
    };

    // CR calling?
    if (orgID) {
      options.params = { orgid: orgID };
    }

    return this.sendRequest(options);
  }

  getAll(orgID: string, archived?: boolean) {
    let url = `${this.resourceURI}/?orgid=${orgID}`;

    if (archived != null) {
      url = `${url}&archived=${archived}`;
    }

    const options = {
      method: "GET",
      url,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
      },
    };

    return this.sendRequest(options);
  }

  getByLoginID(loginID: string, orgID?: string) {
    const encodedLoginID = encodeURIComponent(loginID);

    let urlString = `/users/${this.version}/?loginid=${encodedLoginID}`;
    if (orgID) {
      urlString = `/users/${this.version}/?loginid=${encodedLoginID}&orgid=${orgID}`;
    }

    const options = {
      method: "GET",
      url: urlString,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
      },
    };

    return this.sendRequest(options);
  }

  async getMe() {
    const options = {
      method: "GET",
      url: `${this.resourceURI}/me`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
      },
    };

    const response = await this.sendRequest(options);
    if (response?.status > 299) {
      throw { status: response.status, errorMessage: response.statusText };
    }
    return response.data as IUserExternal;
  }

  put(userID: string, update: any) {
    const options = {
      method: "PUT",
      url: `${this.resourceURI}/${userID}`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
      },
      data: update,
    };

    return this.sendRequest(options);
  }

  delete(userID: string) {
    const options = {
      method: "DELETE",
      url: `${this.resourceURI}/${userID}`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
      },
    };

    return this.sendRequest(options);
  }

  setPassword(userID: string, password: string) {
    const options = {
      method: "PUT",
      url: `${this.resourceURI}/${userID}/password`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
      },
      data: {
        password,
      },
    };

    return this.sendRequest(options);
  }

  resetPasswordEmail(loginID: string) {
    const options = {
      method: "POST",
      url: `${this.resourceURI}/passwordresetemail`,
      headers: {
        "Content-Type": "application/json",
      },
      data: {
        loginID,
      },
    };

    return this.sendRequest(options);
  }

  resetPassword(loginID: string) {
    const options = {
      method: "POST",
      url: `${this.resourceURI}/passwordresetemail`,
      headers: {
        "Content-Type": "application/json",
      },
      data: {
        loginID,
      },
    };

    return this.sendRequest(options);
  }

  static getMe(environment: string, apiVersion: string, token: string) {
    const api = new Users(environment, apiVersion, token);
    return api.getMe();
  }

  // eslint-disable-next-line max-params
  static async getByID(
    environment: string,
    apiVersion: string,
    id: string,
    token: string,
    orgID?: string,
  ) {
    const api = new Users(environment, apiVersion, token);
    const response = await api.get(id, orgID);
    Expect.axiosSuccess<IUserExternal>(response);
    return response.data;
  }

  // eslint-disable-next-line max-params
  static async getByLoginID(
    environment: string,
    apiVersion: string,
    loginID: string,
    token: string,
    orgID?: string,
  ) {
    const api = new Users(environment, apiVersion, token);
    const response = await api.getByLoginID(loginID, orgID);
    Expect.axiosSuccess<IUserExternal>(response);
    return response.data;
  }
}
