import _ from "lodash";

import type { CardStatus } from "@core/cards-sdk";
import type { AxiosRequestConfig, IUserExternal } from "@core/common";

import { API } from "./API";

export class Cards extends API {
  constructor(environment: string, apiVersion: string, accessToken: string) {
    super(environment, apiVersion, "cards", accessToken);
  }

  async orderCard(userID: string, cardProgramID: string, orgID: string) {
    const body =
      this.version == "v2.0"
        ? {
            programID: cardProgramID,
            userID,
          }
        : {
            cardProgramInstanceID: cardProgramID,
            userID,
          };

    const options: AxiosRequestConfig = {
      method: "POST",
      url: String(this.resourceURI),
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
      data: body,
    };

    // CR calling?
    if (orgID) {
      options.params = { orgid: orgID };
    }

    return this.sendRequest(options);
  }

  getCard(cardID: string) {
    const url = `${this.resourceURI}/${cardID}`;
    const options = {
      method: "GET",
      url,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    return this.sendRequest(options);
  }

  getCardStatus(cardID: string) {
    const url = `${this.resourceURI}/${cardID}/status`;
    const options = {
      method: "GET",
      url,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    return this.sendRequest(options);
  }

  getCards(cardIDList: string[]) {
    let url = String(this.resourceURI);

    if (!_.isEmpty(cardIDList)) {
      const ids: string = cardIDList.join(",");
      url = url + `?cardids=${ids}`;
    }

    const options = {
      method: "GET",
      url,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    return this.sendRequest(options);
  }

  getCardsMe() {
    const url = `${this.resourceURI}/me`;

    const options = {
      method: "GET",
      url,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    return this.sendRequest(options);
  }

  getCardsByOrgID(cardIDList: string[], orgID: string) {
    let url = String(this.resourceURI);

    if (!_.isEmpty(cardIDList)) {
      const ids: string = cardIDList.join(",");
      url = url + `?cardids=${ids}`;
      if (orgID) {
        url = url + `&orgid=${orgID}`;
      }
    } else if (orgID) {
      url = url + `?orgid=${orgID}`;
    }

    const options: any = {
      method: "GET",
      url,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    return this.sendRequest(options);
  }

  getActivity(cardID: string, noCache: boolean) {
    let url = `${this.resourceURI}/${cardID}/activity`;
    if (noCache) {
      url = url + "?nocache=true";
    }
    const options = {
      method: "GET",
      url,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    return this.sendRequest(options);
  }

  getActivityQuery(cardID: string, queryParams: string) {
    const url = `${this.resourceURI}/${cardID}/activity`;

    const options = {
      method: "GET",
      url,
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

  getCardSpent(cardID: string) {
    const url = `${this.resourceURI}/${cardID}/spent`;

    const options = {
      method: "GET",
      url,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };

    return this.sendRequest(options);
  }

  setPin(user: IUserExternal, cardID: string) {
    const options = {
      method: "POST",
      url: `${this.resourceURI}/${cardID}/pin`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
      data: {
        pin: "9999",
        userID: user.ID,
      },
    };

    return this.sendRequest(options);
  }

  activateCard(user: IUserExternal, lastFour: string, cardID: string) {
    const options = {
      method: "POST",
      url: `${this.resourceURI}/${cardID}/activation`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
      data: {
        last4: lastFour,
        pin: "9999",
        userID: user.ID,
      },
    };

    return this.sendRequest(options);
  }

  setCardStatus(cardID: string, statusCode: CardStatus) {
    const options = {
      method: "PUT",
      url: `${this.resourceURI}/${cardID}/status`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
      data: {
        statusCode,
      },
    };

    return this.sendRequest(options);
  }

  setCardLimit(cardID: string, limit: number) {
    const options = {
      method: "PUT",
      url: `${this.resourceURI}/${cardID}/limit`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
      data: {
        limit,
      },
    };

    return this.sendRequest(options);
  }
}
