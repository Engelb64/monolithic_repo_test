import { promisify } from "util";
import type { AWSError, Lambda } from "aws-sdk";
import _ from "lodash";

import type { IRequest } from "../interfaces/Api";
import type { ILambdaServiceRequest } from "../interfaces/Lambda";
import type { IContext, ILambdaServiceRequestClass, IRequestMeta } from "../interfaces/Types";
import { ApiResponse } from "./ApiResponse";
import * as AWSUtils from "./AWSUtils";
import { CIDError } from "./Errors";
import { RoleCode } from "./Roles";
import { ServiceRequest } from "./ServiceRequest";
import * as Utils from "./Utils";

export const LambdaServiceRequest: ILambdaServiceRequestClass = class
  extends ServiceRequest
  implements ILambdaServiceRequest
{
  private options?: Lambda.ClientConfiguration;
  private meta: IRequestMeta = {};
  lambdaFunctionName: string;
  pathParams: Record<string, string> = {};
  queryParams: Record<string, string> = {};
  headers: Record<string, string> = {};
  resourcePath: string;
  checkOrg?: boolean;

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

  // This method will retry any Lambda request provided to it. All subsequent requests will be identical to the first one
  static async retryToSelf(request: IRequest, ctx: IContext) {
    ctx.logger.info("Retrying request");

    const lambdaRequest = new LambdaServiceRequest(
      _.get(process.env, "AWS_LAMBDA_FUNCTION_NAME", "AWS_LAMBDA_FUNCTION_NAME"),
      request.httpMethod,
      request.resourcePath || "",
      ctx,
    );

    // We must delete delegate query param since the info of user being delegated already applied to the current context
    _.set(request, "queryParams.delegateof", null);

    lambdaRequest.pathParams = request.pathParams || {};
    lambdaRequest.queryParams = request.queryParams || {};
    lambdaRequest.headers = request.headers || {};
    lambdaRequest.body = request.requestBody;

    LambdaServiceRequest.decrementRetryCount?.(lambdaRequest);

    return await lambdaRequest.send();
  }

  static decrementRetryCount(request: IRequest | ILambdaServiceRequest) {
    let retryCount = _.get(request, "queryParams.retrycount") as number | undefined;

    if (retryCount === undefined) {
      retryCount = 30;
    } else if (retryCount === 0) {
      // Let's fail
      throw new Error("Exhausted number of retries!");
    } else {
      retryCount = retryCount - 1;
    }
    _.set(request, "queryParams.retrycount", retryCount);
  }

  set maxRetries(retries: number) {
    _.set(this, "options.maxRetries", retries);
  }

  set timeout(timeout: number) {
    _.set(this, "options.httpOptions.timeout", timeout);
  }

  async send(done?: (err?: Error, result?: any) => void): Promise<any> {
    if (!done) return promisify(this.send.bind(this))();

    if (this.body && this.httpMethod === "GET") {
      return done(new CIDError("You cannot pass a request body for a GET call."));
    }

    //Start timing the Lambda call from the client.
    const startTime = Date.now();

    // CV3-17826 This caused too many regressions - not all receiving services care about the ctx.orgID
    // // orgID should be a valid uuid
    // const orgID = isCR ? this.queryParams?.orgid : this.ctx.user.orgID;
    // if (!this.ctx.params?.IsUnitTest && !uuid.validate(orgID) && (!isCR || orgID !== '*')) {
    // 	return done(new Error(`orgid parameter is invalid: ${orgID}`));
    // }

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
          resourcePath: event.resourcePath,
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
          // CV3-9878: If it is retryToSelf we just want raw response
          const retryCount = _.get(this, "queryParams.retrycount");
          if (!retryCount) {
            response = response.body ? Utils.jsonParse(response.body) : null;
          }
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
   * Returns an object representing the Lambda event for this service request.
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

    return {
      httpMethod: this.httpMethod,
      resourcePath: this.resourcePath,
      pathParams: this.pathParams,
      queryParams: _.mapValues(this.queryParams || {}, (value) => value?.toString()),
      headers: { ...forwardHeaders, ...this.headers },
      requestBody: this.body || {}, //TODO: Should this be null? Need to test further.
      protectFields: false,
      checkOrg: this.checkOrg,
      originatingClient: this.ctx?.client || null,
      context: {
        principalID: this.ctx?.user?.ID || "UNSET-USERID",
        requestID: this.ctx?.requestID || "UNSET-REQUESTID",
        user: Utils.base64Encode(JSON.stringify(this.ctx.user)),
        timeout: this.meta.timeout,
        caller: this.meta.caller,
        calledBy: this.meta.calledBy,
      },
    };
  }
};
