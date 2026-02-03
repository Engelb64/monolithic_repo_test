import minimist from "minimist";

import { Env, getHttpClient, type AxiosRequestConfig, type AxiosResponse } from "@core/common";

const cloudSlot = process.env.TSID_SLOT;

export class HTTPRequest {
  environment: Env.stage | Env.prod;
  showLogs = false;
  dryRun = false;
  slot: string = cloudSlot ? `${cloudSlot}-` : "";

  constructor(environment: string) {
    switch (environment.trim().toLowerCase()) {
      case "stage":
        this.environment = Env.stage;
        break;
      case "prod":
        this.environment = Env.prod;
        break;
      default:
        throw new Error(`You must specify a valid environment: ${Env.stage}, ${Env.prod}`);
    }

    const argv = minimist(process.argv.slice(2));
    this.showLogs = argv.showlogs;
  }

  async sendRequest(options: AxiosRequestConfig): Promise<AxiosResponse> {
    try {
      switch (this.environment) {
        case Env.prod:
          options.url = `https://${this.slot}api.centercard.com${options.url}`;
          break;

        case Env.stage:
          // TODO: remove this clause when we complete migration of stage to new aws account with simpler routing
          options.url =
            this.slot === ""
              ? `https://${this.slot}${this.environment}2-api.centercard.com${options.url}`
              : `https://${this.slot}${this.environment}-api.centercard.com${options.url}`;
          break;

        // Dev should no longer be used, but let's keep the URLs here just in case we ever need to reactivate it.
        // case Env.dev:
        //   options.url = this.slot
        //     ? `https://${this.slot}-${this.environment}-api.centercard.com${options.url}`
        //     : `https://${this.environment}2-api.centercard.com${options.url}`;
        //   break;
      }

      options.headers ??= {};
      options.headers["Accept"] = "application/json";
      options.headers["Content-Type"] = "application/json";
      options.headers["User-Agent"] = "CID Integration Test Client/1.0";
      // passing false still enables dryrun so don't pass header if false
      if (this.dryRun) options.headers["X-DryRun"] = true;
      options.validateStatus = (status) => status < 500;

      const startTime = Date.now();
      const response = await getHttpClient().request(options);

      //Show the request once we get a response. This will make it easier to see the request and response
      //together, rather than in random sequence when multiple endpoints are called in parallel.
      if (this.showLogs) {
        console.log(`${options.method} ${options.url}`);
        console.log(`Accept: ${options.headers["Accept"]}`);

        if (options.headers.Authorization) {
          console.log(`Authorization: ${options.headers.Authorization.slice(0, 20)}...`);
        }

        console.log(`Content-Type: ${options.headers["Content-Type"]}`);

        if (options.data) {
          console.log(`${JSON.stringify(options.data, null, 4)}\n`);
        }

        //If logging is enabled, then show the response.
        if (response) {
          console.log(`${response.status} ${response.statusText} (${Date.now() - startTime}ms)`);
        }

        if (response?.headers?.["x-amzn-requestid"]) {
          console.log(`x-amzn-requestid: ${response.headers["x-amzn-requestid"]}`);
        }

        if (response.data) {
          console.log(`${JSON.stringify(response.data, null, 4)}\n`);
        }
      }

      return response;
    } catch (err) {
      if (this.showLogs) {
        console.log("ERROR:");
        console.log(`${JSON.stringify(err, null, 4)}\n`);
      }

      throw err;
    }
  }
}
