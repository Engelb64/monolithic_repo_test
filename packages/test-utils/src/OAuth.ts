import { HTTPRequest } from "./HTTPRequest";

/**
 * This class is no longer exported for other libraries to use.
 * Use the functions in Credentials.ts for access to test-user auth.
 */
export class OAuth extends HTTPRequest {
  version = "";

  constructor(environment: string, apiVersion: string) {
    super(environment);
    this.version = apiVersion;
  }

  // eslint-disable-next-line max-params
  static async getToken(
    environment: string,
    apiVersion: string,
    loginID: string,
    password: string,
  ) {
    const service = new OAuth(environment, apiVersion);
    const response = await service.getToken(loginID, password);
    return response.data as {
      access_token: string;
      expires_in: number;
      refresh_token: string;
      token_type: "Bearer";
    };
  }

  async getToken(loginID: string, password: string) {
    //Base64-encode the credentials...
    const credentials = Buffer.from(loginID + ":" + password).toString("base64");

    const request = {
      method: "POST",
      url: "/v2.0/oauth/token",
      headers: {
        Authorization: `Basic ${credentials}`,
      },
    };

    if (this.version !== "v2.0") request.url = `/oauth/${this.version}/token`;

    return this.sendRequest(request);
  }
}
