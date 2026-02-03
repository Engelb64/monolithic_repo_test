import { promisify } from "util";
import type { AWSError, Lambda } from "aws-sdk";
import _ from "lodash";

import type { ILambdaServiceRequest } from "../interfaces/Lambda";
import type { IContext, IRequestMeta } from "../interfaces/Types";
import { ApiResponse } from "./ApiResponse";
import * as AWSUtils from "./AWSUtils";
import { CIDError } from "./Errors";
import { RoleCode } from "./Roles";
import { ServiceRequest } from "./ServiceRequest";
import * as Utils from "./Utils";

export class LambdaApiRequest extends ServiceRequest implements ILambdaServiceRequest {
  private options?: Lambda.ClientConfiguration;
  private meta: IRequestMeta = {};
  lambdaFunctionName: string;
  pathParams: Record<string, string> = {};
  queryParams: Record<string, string> = {};
  headers: Record<string, string> = { "content-type": "application/json" };
  resourcePath: string;
  checkOrg?: boolean;

  // eslint-disable-next-line max-params
  constructor(
    lambdaFunctionName: string,
    httpMethod: string,
    resourcePath: string,
    ctx: IContext,
    options?: Lambda.ClientConfiguration,
  ) {
    super(httpMethod, ctx);

    this.meta.timeout = 10000;
    this.meta.caller = ctx.service;
    this.meta.calledBy = [...(ctx.calledBy || []), this.meta.caller];
    this.options = options;

    if (!lambdaFunctionName) throw new Error("Missing parameter 'lambdaFunctionName'.");
    this.lambdaFunctionName = lambdaFunctionName;

    let alias = ":stable"; // default to stable if no alias provided
    if (_.isString(ctx.alias) && ctx.alias.length) {
      alias = `:${ctx.alias}`;
    }

    // handle lambda alias if not already provided
    if (!lambdaFunctionName.endsWith(alias)) {
      this.lambdaFunctionName = this.lambdaFunctionName + alias;
    }

    if (!resourcePath) throw new Error("Missing parameter 'resourcePath'.");
    this.resourcePath = resourcePath;
  }

  set timeout(timeout: number) {
    _.set(this, "options.httpOptions.timeout", timeout);
  }

  async send(done?: (err?: Error, result?: any) => void): Promise<any> {
    // eslint-disable-next-line @typescript-eslint/no-misused-promises
    if (!done) return promisify(this.send.bind(this))();

    if (this.body && this.httpMethod === "GET") {
      return done(new CIDError("You cannot pass a request body for a GET call."));
    }

    const event = this.lambdaEvent();

    const params: Lambda.InvocationRequest = {
      FunctionName: this.lambdaFunctionName,
      Payload: JSON.stringify(event),
    };

    this.invoke(params, (err: AWSError, data: Lambda.Types.InvocationResponse) => {
      if (err) {
        this.ctx.logger.error("Lambda invoke error", {
          service: this.lambdaFunctionName,
          httpMethod: event.httpMethod,
          path: event.path,
          error: CIDError.exposeErrorProperties(err),
        });
        return done(err);
      }

      let statusCode: number | undefined;

      try {
        const payload = Buffer.isBuffer(data.Payload)
          ? data.Payload.toString("utf8")
          : data.Payload;

        let response: any = Utils.jsonParse(payload);
        statusCode = response?.statusCode;
        const isValidStatusCode = statusCode && _.isFinite(statusCode);

        if (data.FunctionError || (isValidStatusCode && statusCode! >= 400)) {
          // Note: we'll log the metric below in the error handler
          throw ApiResponse.fromLambdaResponse(response);
        }

        if (isValidStatusCode) {
          response = response.body ? Utils.jsonParse(response.body) : null;
          this.ctx.logger.verbose(`Lambda ${this.lambdaFunctionName} returned proxied response.`, {
            response,
          });
        } else {
          this.ctx.logger.verbose(`Lambda ${this.lambdaFunctionName} returned mapped response.`, {
            response,
          });
        }

        return done(undefined, response);
      } catch (error) {
        statusCode = _.get(error, "statusCode");

        if (ApiResponse.isUnexpectedError(error)) {
          this.ctx.logger.error(`Error invoking Lambda ${this.lambdaFunctionName}`, {
            error: CIDError.exposeErrorProperties(error),
          });
        } else {
          this.ctx.logger.warn(`Response ${statusCode} from ${this.lambdaFunctionName}`, { error });
        }

        return done(error as any);
      }
    });
  }

  invoke(
    params: Lambda.InvocationRequest,
    done: (err: AWSError, response: Lambda.Types.InvocationResponse) => void,
  ) {
    const serviceLambda = AWSUtils.createLambda(this.ctx, this.options);
    return serviceLambda.invoke(params, done);
  }

  /**
   * Returns an object representing the Lambda event for api request to a NestJS service.
   * If the user is a CR user and the `orgid` query parameter is not present, the user's orgID is used as the default.
   * @returns An object representing the Lambda event for this service request.
   */
  lambdaEvent() {
    // LambdaAPI requires `orgid` queryParam for CR users
    // For service-to-service requests we can use user's orgID as default
    const isCR = !!this.ctx?.user?.hasRole(RoleCode.CR);
    if (isCR && !this.queryParams?.orgid) {
      this.queryParams = this.queryParams || {};
      this.queryParams.orgid = this.ctx.user.orgID;
    }

    const allowedForwardHeaders = new Set([
      "x-loglevel",
      // When configured properly and build with dd-trace/esbuild, the dd-trace library will inject these automatically"
      // "x-datadog-origin",
      // "x-datadog-parent-id",
      // "x-datadog-sampling-priority",
      // "x-datadog-tags",
      // "x-datadog-trace-id",
    ]);

    const forwardHeaders = _.pickBy(this.ctx.lambdaEventHeaders ?? {}, (_value, key) =>
      allowedForwardHeaders.has(key.toLowerCase()),
    );
    const requestID = this.ctx?.requestID || "UNSET-REQUESTID";
    const queryParams = _.mapValues(this.queryParams || {}, (value) => value?.toString());
    return {
      httpMethod: this.httpMethod,
      path: this.resourcePath,
      pathParameters: this.pathParams,
      pathParams: this.pathParams,
      queryStringParameters: queryParams,
      queryParams,
      //resource: this.resourcePath.slice(this.resourcePath.indexOf("/", 1)),
      headers: { ...forwardHeaders, ...this.headers },
      body: JSON.stringify(this.body || {}), //TODO: Should this be null? Need to test further.
      protectFields: false,
      checkOrg: this.checkOrg,
      originatingClient: this.ctx?.client || null,
      context: {
        principalID: this.ctx?.user?.ID || "UNSET-USERID",
        requestID,
        user: Utils.base64Encode(JSON.stringify(this.ctx.user)),
        timeout: this.meta.timeout,
        caller: this.meta.caller,
        calledBy: this.meta.calledBy,
      },
      requestContext: {},
    };
  }
}
