import { API } from "./API";

export class MasterFundingAccount extends API {
  constructor(environment: string, apiVersion: string, accessToken: string) {
    super(environment, apiVersion, "masterfundingaccount", accessToken);
  }

  getMFABalance(cardProgramID: string) {
    const options = {
      method: "GET",
      url: `${this.resourceURI}/${cardProgramID}/balance`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    return this.sendRequest(options);
  }

  getMFAActivity(cardProgramID: string, queryParams: string) {
    const options = {
      method: "GET",
      url: `${this.resourceURI}/${cardProgramID}/activity`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    if (queryParams) {
      options.url = options.url + "?" + queryParams;
    }

    return this.sendRequest(options);
  }
}
