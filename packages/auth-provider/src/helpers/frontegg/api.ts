import { FronteggAuthenticator, HttpClient } from "@frontegg/client";

export class FronteggApi {
  private _httpClient?: HttpClient;

  private readonly clientID: string;
  private readonly secret: string;

  public constructor(clientID?: string, secret?: string) {
    if (!clientID || !secret) {
      throw new Error("Frontegg clientID and secret are required.");
    }

    // Frontegg's SDK defaults to https://api.frontegg.com/ for the API Gateway URL, however our account is in different region,
    // so we need to override this value as per https://docs.frontegg.com/reference/getting-started-with-frontegg-apis
    // The only way to override this value is by setting the environment variable FRONTEGG_API_GATEWAY_URL
    if (!process.env.FRONTEGG_API_GATEWAY_URL) {
      throw new Error("FRONTEGG_API_GATEWAY_URL environment variable is not set.");
    }

    this.clientID = clientID;
    this.secret = secret;
  }

  public async getHttpClient(): Promise<HttpClient> {
    if (this._httpClient) {
      return this._httpClient;
    }

    // Note: This does not work with http proxy.
    // See https://github.com/frontegg/nodejs-sdk/issues/199
    const authenticator = new FronteggAuthenticator();
    await authenticator.init(this.clientID, this.secret);

    // Invoke the shutdown function to disable the internal timer that refreshes the token in order to avoid memory leaks.
    // HttpClient will automatically re-authenticate (if needed) before making the next request.
    await authenticator.shutdown();

    this._httpClient = new HttpClient(authenticator, {
      baseURL: process.env.FRONTEGG_API_GATEWAY_URL,
      validateStatus: () => true,
    });

    return this._httpClient;
  }
}
