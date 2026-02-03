import _ from "lodash";

import { HTTPRequest } from "./HTTPRequest";

export class EventBus extends HTTPRequest {
  accessToken = "";
  version = "";

  constructor(environment: string, apiVersion: string, accessToken: string) {
    super(environment);
    this.accessToken = accessToken;
    this.version = apiVersion;
  }

  getTopics() {
    const request = {
      method: "GET",
      url: `/eventbus/${this.version}/topics`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
      },
    };

    return this.sendRequest(request);
  }
}
