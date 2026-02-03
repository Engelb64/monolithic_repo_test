// FIXME: Refactor this whole file and remove these overrides:

import * as _ from "lodash";

import { Services, Utils, type IContext, type ILambdaContext } from "@core/common";
import type { IApiResponse, LambdaApi } from "@core/service";

import { LambdaContext } from ".";
import type { AllowedApiRequestTypes, IApiRequest, IHTTPResponse, TRequestOptions } from "../Types";

export class UnitTestRequest extends Services.ServiceRequest {
  showLogs = false;
  dryRun = false;
  headers: Record<string, string> = {};
  lambdaAPI: LambdaApi | null = null;
  pathParams: Record<string, string> = {};
  queryParams: NonNullable<IApiRequest["queryParams"]> = {};
  resourcePath: string | null = null;

  // eslint-disable-next-line max-params
  constructor(
    lambdaAPI: LambdaApi,
    httpMethod: string,
    resourcePath: string,
    ctx: IContext,
    { dryRun, showLogs }: TRequestOptions = {},
  ) {
    super(httpMethod, ctx);

    if (!lambdaAPI) throw new Error("Missing parameter 'lambdaAPI'.");
    this.lambdaAPI = lambdaAPI;

    if (!resourcePath) throw new Error("Missing parameter 'resourcePath'.");
    this.resourcePath = resourcePath;

    if (dryRun) {
      this.dryRun = true;
    }
    if (showLogs) {
      this.showLogs = true;
    }
  }

  async send() {
    if (this.body && this.httpMethod === "GET")
      throw new Error("You cannot pass a request body for a GET call.");

    const requestID = Utils.newID();

    //We are using the old unit test event format as the input to create the standard event we get from
    //API Gateway in proxy lambda mode. This event will then be evaluated and converted to our internal
    //request object for processing. This allows us to continue running our unit tests, and writing them
    //in the same fashion as before, but swap out the class.
    const event: any = {
      resource: this.resourcePath,
      path: this.resourcePath,
      httpMethod: this.httpMethod,
      headers: this.headers ?? ({} as Record<string, string>),
      queryStringParameters: this.queryParams ?? {},
      pathParameters: this.pathParams,
      requestContext: {
        path: this.resourcePath,
        accountId: this.ctx.accountID,
        requestId: requestID,
        identity: {},
        resourcePath: this.resourcePath,
        httpMethod: this.httpMethod,
        apiId: "mock",
      },
      body: this.body ? JSON.stringify(this.body) : null,
      isBase64Encoded: false,
      context: {
        principalID: this.ctx.user.ID,
        requestID,
        getRemainingTimeInMillis: () => {
          return 10000;
        },
        user: Utils.base64Encode(JSON.stringify(this.ctx.user)),
      },
    };

    //Simulate the Authorizer adding the user info into the request.
    if (this.ctx.user) {
      event.requestContext.authorizer = {
        principalId: this.ctx.user.ID,
        user: Utils.base64Encode(JSON.stringify(this.ctx.user)),
      };
    }

    event.headers["Accept"] = "application/json";

    event.headers["Content-Type"] = "application/json";

    event.headers["User-Agent"] = event.headers["User-Agent"] ?? "CID.Mocks.UnitTestRequest";
    if (this.dryRun) {
      event.headers["X-DryRun"] = true;
    }

    const lambdaContext: ILambdaContext = {
      ...LambdaContext,
      awsRequestId: requestID,

      functionName: this.lambdaAPI?.packageJSON?.name,
    };

    const response = (await this.lambdaAPI?.invoke(event, lambdaContext)) as IApiResponse;

    if (
      response?.body &&
      _.isString(response?.body) &&
      response?.headers?.["Content-Type"] !== "text/html"
    ) {
      response.body = JSON.parse(response.body);
    }

    if (this.showLogs) {
      console.log();
      console.log("RESPONSE:");
      console.log(JSON.stringify(response, null, 4));
      console.log();
    }

    return response;
  }

  // FIXME: replace T=any with T=unknown
  // eslint-disable-next-line max-params
  static async callAPI<T = any, Q = AllowedApiRequestTypes>(
    api: LambdaApi,
    options: IApiRequest<Q>,
    ctx: IContext,
    requestOptions: TRequestOptions = {},
  ): Promise<IHTTPResponse<T>> {
    // If this is an older test ctx that didn't come from getMockContext (which adds its own queryConfig),
    // create a queryConfig that resolves the localhost mongodb.
    if (!ctx.params?.mockConfigs) {
      ctx.queryConfig = <CT = unknown>(configName: string): Promise<CT> => {
        switch (configName) {
          case "mongodb":
          case "mongodb.json":
            return Promise.resolve({
              privateEndpoint: "mongodb://localhost:27017",
            } as CT);

          default:
            throw new Error("No such config in ctx Mock");
        }
      };
    }

    const request = new UnitTestRequest(api, options.httpMethod, options.url, ctx, requestOptions);
    if (options.showLogs !== undefined) {
      request.showLogs = options.showLogs;
    }

    if (options.queryParams) request.queryParams = options.queryParams;
    if (options.pathParams) request.pathParams = options.pathParams;
    if (options.body) request.body = options.body;
    if (options.headers) request.headers = options.headers;

    return (await request.send()) as IHTTPResponse<T>;
  }
}
