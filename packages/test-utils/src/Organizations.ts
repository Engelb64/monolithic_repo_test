import { API } from "./API";

export class Organizations extends API {
  constructor(environment: string, apiVersion: string, accessToken: string) {
    super(environment, apiVersion, "organizations", accessToken);
  }

  /************************
   * async versions
   *************************/

  // eslint-disable-next-line max-params
  static async get(environment: string, apiVersion: string, orgID: string, token: string) {
    const service = new Organizations(environment, apiVersion, token);
    const options = {
      method: "GET",
      url: `${service.resourceURI}/${orgID}`,
      headers: {
        Authorization: `Bearer ${service.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    const response = await service.sendRequest(options);

    if (response && response.status > 299) {
      throw { status: response.status, error: response.data };
    }
    return response?.data;
  }

  static getAll(environment: string, apiVersion: string, token: string) {
    const service = new Organizations(environment, apiVersion, token);
    const options = {
      method: "GET",
      url: String(service.resourceURI),
      headers: {
        Authorization: `Bearer ${service.accessToken}`,
      },
    };

    return service.sendRequest(options);
  }

  // eslint-disable-next-line max-params
  static async getCardPrograms(
    environment: string,
    apiVersion: string,
    orgID: string,
    token: string,
  ) {
    const service = new Organizations(environment, apiVersion, token);
    const options: any = {
      method: "GET",
      url: `${service.resourceURI}/${orgID}/cardprograms`,
      headers: {
        Authorization: `Bearer ${service.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    const response = await service.sendRequest(options);
    if (response?.status > 299) {
      throw { status: response.status, error: response.data };
    }
    return response?.data;
  }

  // eslint-disable-next-line max-params
  static async addCardProgram(
    environment: string,
    apiVersion: string,
    orgID: string,
    programID: string,
    comdataID: { accountCode: string; customerID: string },
    token: string,
  ) {
    const service = new Organizations(environment, apiVersion, token);
    const request = {
      method: "POST",
      url: `${service.resourceURI}/${orgID}/cardprograms`,
      params: { orgid: orgID },
      headers: {
        Authorization: `Bearer ${service.accessToken}`,
      },
      data: {
        programID,
        active: false,
        issueCards: false,
        name: "test card program",
        type: "credit",
        comdataID,
      },
    };

    const response = await service.sendRequest(request);
    if (response?.status > 299) {
      throw { status: response.status, error: response.data };
    }
    return response?.data;
  }

  // eslint-disable-next-line max-params
  static async getEventSourceState(
    environment: string,
    apiVersion: string,
    orgID: string,
    sequenceIndex: number,
    token: string,
  ) {
    const service = new Organizations(environment, apiVersion, token);
    const options = {
      method: "GET",
      url: `${service.resourceURI}/eventsource/entity/${orgID}/project/${sequenceIndex}`,
      headers: {
        Authorization: `Bearer ${service.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    const response = await service.sendRequest(options);
    if (response?.status > 299) {
      throw { status: response.status, error: response.data };
    }
    return response?.data;
  }

  // eslint-disable-next-line max-params
  static async put(
    environment: string,
    apiVersion: string,
    orgID: string,
    org: any,
    token: string,
  ) {
    const service = new Organizations(environment, apiVersion, token);
    const request = {
      method: "PUT",
      url: `${service.resourceURI}/${orgID}`,
      headers: {
        Authorization: `Bearer ${service.accessToken}`,
      },
      data: org,
    };

    const response = await service.sendRequest(request);
    if (response?.status > 299) {
      throw { status: response.status, error: response.data };
    }
    return response?.data;
  }

  // eslint-disable-next-line max-params
  static async post(
    environment: string,
    apiVersion: string,
    name: string,
    adminEmailAddress: string,
    fiscalYearStartDate: string,
    token: string,
  ) {
    const service = new Organizations(environment, apiVersion, token);
    const request = {
      method: "POST",
      url: String(service.resourceURI),
      headers: {
        Authorization: `Bearer ${service.accessToken}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      data: {
        currencyCode: "USD",
        name,
        email: adminEmailAddress,
        fiscalYearStartDate,
        logoUrl: null,
        timeZone: "America/Los_Angeles",
      },
    };

    const response = await service.sendRequest(request);
    if (response?.status > 299) {
      throw { status: response.status, error: response.data };
    }
    return response?.data;
  }

  static async delete(environment: string, apiVersion: string, orgID: string, token: string) {
    const service = new Organizations(environment, apiVersion, token);
    const request = {
      method: "DELETE",
      url: `${service.resourceURI}/${orgID}`,
      headers: {
        Authorization: `Bearer ${service.accessToken}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
    };

    const response = await service.sendRequest(request);
    if (response?.status > 299) {
      throw { status: response.status, error: response.data };
    }
    return response?.data;
  }

  static async putKYC(environment: string, apiVersion: string, orgID: string, token: string) {
    const service = new Organizations(environment, apiVersion, token);
    const options = {
      method: "PUT",
      url: `${service.resourceURI}/${orgID}/verification`,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    const response = await service.sendRequest(options);
    if (response?.status > 299) {
      throw { status: response.status, error: response.data };
    }
    return response?.data;
  }
}
