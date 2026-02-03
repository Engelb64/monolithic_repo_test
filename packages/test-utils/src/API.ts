import { HTTPRequest } from "./HTTPRequest";
import type { APICallback } from "./Types";

export abstract class API extends HTTPRequest {
  accessToken = "";
  resourceName = "";
  resourceURI = "";
  version = "";

  // eslint-disable-next-line max-params
  constructor(environment: string, version: string, resourceName: string, accessToken: string) {
    super(environment);

    this.accessToken = accessToken;
    this.resourceName = resourceName;
    this.version = version;

    this.resourceURI =
      version === "v2.0"
        ? `/${this.version}/${this.resourceName}`
        : `/${this.resourceName}/${this.version}`;
  }
}
