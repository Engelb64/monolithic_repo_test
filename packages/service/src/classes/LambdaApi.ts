import { UAParser } from "@amplitude/ua-parser-js";
import type {
  APIGatewayAuthorizerResult,
  SNSEvent,
  SNSMessage,
  SQSBatchResponse,
  SQSEvent,
  SQSRecord,
} from "aws-lambda";
import _ from "lodash";
import * as SwaggerValidator from "swagger-object-validator";
import type { IValidatorConfig } from "swagger-object-validator";
import * as uuid from "uuid";

import { AccessChecker, RoleCode, type AccessData } from "@core/access-checker";
import { User, Users } from "@core/center-sdk";
import {
  ApiResponse,
  AWSUtils,
  CIDError,
  Crypto,
  FeatureTogglesV2,
  Utils,
  type Api,
  type IApiResponse,
  type IContext,
  type IUser,
  type Lambda,
} from "@core/common";
import { Trace } from "@core/logger";

import * as ApiGateway from "./ApiGateway";
import { MicroService } from "./MicroService";
import { RouteHandler, type ApiHandler, type HttpMethod, type RouteOptions } from "./RouteHandler";

export abstract class LambdaApi extends MicroService {
  instanceID: string | null = null;
  protectIDFields = true;
  routeHandlers: RouteHandler[] = [];
  started = false;
  checkOrg = true;

  //Convert the lambda context user into a fully-realized IUser
  async buildUser(context: Api.IEventContext, ctx: IContext): Promise<IUser> {
    //Get calling user info from event. This is where the authorizer puts it.
    const userProfile = JSON.parse(Utils.base64Decode(context.user));
    if (!userProfile.toggles && userProfile.orgID) {
      userProfile.toggles = await FeatureTogglesV2.getForOrg(userProfile.orgID, ctx);
    }
    const user: IUser = new User(userProfile);
    return user;
  }

  async invoke(
    event: any,
    context: Lambda.ILambdaContext,
  ): Promise<IApiResponse | SQSBatchResponse | APIGatewayAuthorizerResult | void> {
    // add try catch
    const eventType = Utils.getEventType(event);

    const ctx: IContext = this.getContext(event, context);

    const remainingTime: number | undefined = context.getRemainingTimeInMillis?.();
    const logMsgPrefix = `${context.functionName} with ${remainingTime}ms remaining`;
    if (this.started) {
      ctx.logger.verbose(`${logMsgPrefix} instance ${this.instanceID} is already started.`);
    } else {
      this.started = true;
      this.instanceID = Utils.newID();
      ctx.logger.verbose(`${logMsgPrefix} instance ${this.instanceID} started successfully.`);
    }

    if (eventType != "Kickstart") {
      ctx.logger.verbose(`Event received of type ${eventType}.`, {
        path: event.path,
        httpMethod: event.httpMethod,
        body: event.body,
        headers: _.omitBy(event.headers, (value, key: string): boolean => {
          const prefixes = ["X-", "CloudFront-", "Authorization", "Via"];
          return _.some(prefixes, (prefix: string) => {
            return key.startsWith(prefix);
          });
        }),
      });
    }

    ctx.logger.verbose(`Received event type: ${eventType}`, event);
    let response: any;
    let invokedError: any;
    try {
      await this.beforeInvoke(ctx, event);
      Trace.setTag("event_type", eventType);
      switch (eventType) {
        case "API":
          response = await this.invokeAPI(event, ctx);
          break;
        case "Authorizer":
          // Should be processed in the authorizer lambda
          break;
        case "EventBusEvent":
          response = await this.invokeEventBusEvent(event, ctx);
          break;
        case "EventBridgeEvent":
          response = await this.invokeEventBridgeEvent(event, ctx);
          break;
        case "QueuedMessageEvent":
          response = await this.onQueuedMessagesEvent(event, ctx);
          break;
        case "Kickstart":
          // ignore these
          break;
        default:
          ctx.logger.error("Unknown event received.", { event });
          response = await this.invokeDefaultEventType(event, ctx);
          break;
      }
    } catch (err) {
      invokedError = err;
      throw err;
    } finally {
      await this.afterInvoke(ctx, event, response, invokedError);
    }
    return response;
  }

  /**
   * Lifecycle event that runs before invoke.
   * Override this function in your derived class if you want perform an action on all
   * events before the actual event handler is called.
   *
   */
  beforeInvoke(_ctx: IContext, _event: any): Promise<void> {
    return Promise.resolve();
  }

  /**
   * Lifecycle event that runs after invoke, even if an exception is thrown.
   * Override this function in your derived class if you want perform an
   * action (e.g. close a database connection) on all events after the actual
   * event handler is called.
   */
  // eslint-disable-next-line max-params
  afterInvoke(_ctx: IContext, _event: any, _response: any, _error: any): Promise<void> {
    return Promise.resolve();
  }

  invokeDefaultEventType(event: any, ctx: IContext): Promise<void> {
    ctx.logger.error("Unknown event received.", { event });
    return Promise.resolve();
  }

  async invokeAPI(event: any, ctx: IContext): Promise<IApiResponse> {
    //Start timing the lambda processing time.
    const startTime = Date.now();
    try {
      // * checkSiteOnline
      //TODO: Make an API call to determine if the site is online or not.
      const siteOnline = true;

      if (!siteOnline) {
        throw ApiResponse.serviceUnavailable("The site is offline for maintenance.");
      }

      // * apiGatewayEvent (just event)
      const errReqTemplate = "Check your request template in API Gateway.";

      if (ApiGateway.isProxyEvent(event)) {
        // eslint-disable-next-line no-param-reassign
        event = ApiGateway.convertEvent(event);

        //If we get a status code, that means the JSON wasn't parsable, and we need to return
        //a 400 to the client.
        if (Object.prototype.hasOwnProperty.call(event, "statusCode")) throw event;

        if (_.isString(event.requestBody)) {
          try {
            event.requestBody = JSON.parse(event.requestBody);
          } catch (err) {
            const contentType =
              ApiGateway.getHeaderValue(event.headers, "Content-Type") || "application/json";
            ctx.logger.warn(`Error parsing event.requestBody of content type: ${contentType}`, err);
            if (contentType.includes("application/json")) {
              // expected json - throw
              throw ApiResponse.invalidRequest(err as Error);
            }
            // expected non-json - continue
          }
        }
      }

      // Make sure we got a valid event from API Gateway.
      if (!event.httpMethod) {
        ctx.logger.error("Missing event.httpMethod. " + errReqTemplate);
        throw "CONFIG";
      }

      if (!event.resourcePath) {
        ctx.logger.error("Missing event.resourcePath. " + errReqTemplate);
        throw "CONFIG";
      }
    } catch (err) {
      ctx.logger.verbose("lambda response exit", {
        lambdaRemainingMS: ctx.lambdaContext?.getRemainingTimeInMillis?.(),
      });

      return ApiGateway.formatProxiedError(startTime, event, ApiResponse.fromError(err), ctx);
    }

    return await Trace.span(
      { name: `API: ${event.httpMethod} ${event.resourcePath}` },
      async () => {
        // Prepare a copy of the proxied response so we can capture stats about it before returning
        let proxiedResponse: IApiResponse | undefined;

        Trace.setTags({
          request_id: ctx.requestID,
          alias: ctx.alias,
          service: ctx.service,
          http_method: event.httpMethod,
          resource_path: event.resourcePath,
        });

        try {
          // * context
          //A few endpoints will not have a user associated with them, such as OAuth, password reset email, etc.
          if (event?.context?.user) {
            ctx.user = await this.buildUser(event.context, ctx);
            Trace.setUser(ctx.user);
            ctx.logger.set({ userid: ctx.user.loginID });
          }

          //Make sure the dryRun property is a boolean.
          //Then set this value on the context so it can be evaluated in DBEventSource.
          //This way we don't need to think about checking the value in the APIs anymore.
          ctx.dryRun = !!event.dryRun;

          // * cryptoMode
          // 	Crypto.getCryptoMode(ctx, (err, cryptoMode) => {
          // 		ctx.cryptoMode = cryptoMode;
          // 		done();
          // 	});

          // * enableProtection
          //Field protection no longer in use
          const enableProtection = false;

          try {
            // * logOriginalRequest
            const actualURI = replaceParamsWithValues(event);
            const masked = this.maskedRequest(event);
            const userAgent = [
              masked?.headers?.["User-Agent"],
              masked?.headers?.["x-amz-user-agent"],
              masked?.headers?.["x-center-user-agent"],
            ]
              .filter(Boolean)
              .join(". ");

            const data: Record<string, unknown> = {
              lambdaRemainingMS: ctx.lambdaContext?.getRemainingTimeInMillis?.(),
              userAgent,
              body: masked.requestBody,
              dryRun: ctx.dryRun,
            };

            injectParsedUserAgent(ctx, userAgent, data);

            if (!ctx.client && event.originatingClient) {
              // if we didn't have a userAgent of our own, use one passed through
              ctx.client = event.originatingClient;
            }
            ctx.logger.verbose("requesting client", { client: ctx.client });

            ctx.logger.info(`REST-API: ${event.httpMethod} ${actualURI}`, { data });
          } catch (err) {
            ctx.logger.error(`Error parsing event: ${err as string}`, { event, error: err });
          }

          // * request
          //If field protection is enabled, then un-protect the ID fields in the request.
          if (enableProtection) {
            //We don't need to consider the crypto mode during unprotection because the function
            //will try to unprotect values encrypted in AES 256 GCM mode first, and then try CTR mode
            //if GCM mode failed.
            // eslint-disable-next-line no-param-reassign
            event = LambdaApi.unprotectRequest(event, ctx);
            if (!event) throw ApiResponse.invalidProtection();
          }

          // * logUnprotectedRequest
          //If field protection is enabled, then protect the ID fields in the response.
          _.set(ctx, "params.protection", enableProtection);

          // * addRequestURI
          if (!event.requestURI || event.requestURI === "Unset") {
            // Omitting constructing path params for now
            const query = new URLSearchParams(event.queryParams).toString();

            event.requestURI = `https://api.centercard.com${event.resourcePath}${
              query ? `?${query}` : ""
            }`;
            ctx.logger.verbose("Request doesn't have a requestURI. Constructed a custom one.", {
              requestURI: event.requestURI,
            });
          }

          // * handler
          //Properly format the method here so we don't do it every time a route is evaluated.
          const method = event.httpMethod.trim().toUpperCase();
          const resourcePath = event.resourcePath.trim();

          // Find the first route handler that matches the request resourcePath.
          // If we don't find one, then throw an error so we can identify/fix the mis-configured route.
          const handler = _.find(this.routeHandlers, (routeHandler: RouteHandler) => {
            return routeHandler.match(method, resourcePath);
          });
          if (!handler) {
            throw new Error(`Route handler not found for ${method} ${resourcePath}.`);
          }

          // * validateRequest
          if (handler.requestModel && event.requestBody) {
            const validatorConfig: IValidatorConfig = {
              allowAdditionalProperties: true,
              allowXNullable: true,
            };
            const validator = new SwaggerValidator.Handler(ctx.params?.OpenAPI, validatorConfig);
            const validationResult = await validator.validateModel(
              event.requestBody,
              handler.requestModel,
            );
            if (validationResult?.errors) {
              const message = "Request object validation failed.";
              ctx.logger.error(message, {
                error: validationResult.humanReadable(),
              });
              if (ctx.env !== "prod") {
                throw ApiResponse.invalidRequest(message);
              }
            }
          }

          // * invoke
          //Invoke the endpoint handler.
          if (event.checkOrg ?? handler.checkOrg ?? this.checkOrg) {
            await LambdaApi.getOrgID(event, ctx);
          }

          const accessAllowed = AccessChecker.callerHasAccess(
            ctx.user as AccessData,
            handler.accessRequirements,
          );

          if (!accessAllowed) {
            throw ApiResponse.forbidden();
          }

          // This needs a default value for typescript. There should be no scenario where
          // notImplemented() does not get reassigned inside of the Trace.span below.
          let response: IApiResponse = ApiResponse.notImplemented();
          await Trace.span(
            { name: `API.handler: ${event.httpMethod} ${event.resourcePath}` },
            async () => {
              response = await handler.handler(event, ctx);
            },
          );

          // * validateResponse
          if (handler.responseModel && response.body) {
            const validatorConfig: IValidatorConfig = {
              allowAdditionalProperties: true,
              allowXNullable: true,
            };
            const validator = new SwaggerValidator.Handler(ctx.params?.OpenAPI, validatorConfig);
            const validationResult = await validator.validateModel(
              response.body,
              handler.responseModel,
            );
            if (validationResult?.errors) {
              const message = "Response object validation failed.";
              ctx.logger.error(message, {
                error: validationResult.humanReadable(),
              });
              if (ctx.env !== "prod") {
                throw ApiResponse.serverError(new Error(message));
              }
            }
          }

          // * protectedResponse
          // If field protection is enabled, then protect the ID fields in the response.
          if (enableProtection) {
            if (response.statusCode && response.body) {
              response.body = LambdaApi.protectResponse(event.resourcePath, response.body, ctx);
            } else {
              response = LambdaApi.protectResponse(event.resourcePath, response, ctx);
            }
          }

          proxiedResponse = ApiGateway.formatProxiedResponse(startTime, event, response, ctx);
        } catch (err) {
          proxiedResponse = ApiGateway.formatProxiedError(
            startTime,
            event,
            ApiResponse.fromError(err),
            ctx,
          );
        }

        // Datadog doesn't seem to have a way to track content-length of responses,
        // but we can approximate it here.
        Trace.setTag("response_body_length", proxiedResponse.body?.length ?? 0);

        ctx.logger.verbose("lambda response exit", {
          lambdaRemainingMS: ctx.lambdaContext?.getRemainingTimeInMillis?.(),
        });

        if (!proxiedResponse) {
          // Don't just return an error here, but be loud if a developer misconfigured things
          // and didn't assign proxiedResponse above.
          throw new Error("Error: proxiedResponse should never be unset.");
        }
        return proxiedResponse;
      },
    );
  }

  getContext(event: any, context: Lambda.ILambdaContext): IContext {
    // If the user passed the X-LogLevel header, then set the log level for this request.
    const logLevelForRequest = ApiGateway.getHeaderValue(event.headers, "X-LogLevel");
    let logLevel: string | undefined;
    if (
      logLevelForRequest &&
      _.includes(["verbose", "info", "warn", "error"], logLevelForRequest)
    ) {
      logLevel = logLevelForRequest;
    }

    const ctx = this.createCIDContext(context, logLevel);

    ctx.lambdaEventHeaders = event.headers || {};

    const requestMeta = this.getRequestMeta(event);
    const requestIDs = ApiGateway.getRequestIDs(event, context);
    ctx.requestID = requestIDs[0]!;
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.logger.set({ requestIDs });
    ctx.logger.set({ requestmeta: requestMeta });
    Trace.setTag("request_id", ctx.requestID);

    ctx.calledBy = requestMeta.calledBy;

    const [, accessToken] = event.headers?.Authorization?.split(" ") ?? [];
    ctx.accessToken = accessToken;

    // forward X-Forwarded-For IP addresses for Auth0 use
    const forwardedFor = _.get(event, "headers.X-Forwarded-For") as string | undefined;
    if (forwardedFor) {
      const ips = forwardedFor.split(",");
      if (ips.length) {
        ctx.forwardedFor = ips;
      }
    }

    if (logLevel) {
      ctx.logger.info(`Log level set to "${logLevel}" for this request.`);
    } else if (logLevelForRequest) {
      ctx.logger.warn(
        'Value for X-LogLevel must be one of "error", "warn", "info", or "verbose".',
        { logLevelForRequest },
      );
    }

    return ctx;
  }

  async invokeEventBusEvent(event: SNSEvent, ctx: IContext): Promise<void> {
    const redirectResponse = await Utils.redirectEvent(ctx, event);
    if (redirectResponse !== false) {
      return;
    }

    const sns = event.Records[0]!.Sns;
    const { resourceID: topic } = Utils.parseARN(sns.TopicArn);

    return await Trace.span({ name: `SNS: ${topic}` }, async () => {
      Trace.setTags({
        alias: ctx.alias,
        service: ctx.service,
        sns_topic: topic,
      });

      if (!topic.startsWith("eventbus-")) {
        // To support events on other SNS topics, services should override
        // invokeEventBusEvent with their own version. See `expenses`
        // service for an example.
        ctx.logger.error(`invokeEventBusEvent invoked via off-topic event: '${topic}'.`);
        // We could simply return (or even throw an exception) but that
        // might risk breaking existing code that handles compatible
        // messages. Instead, let's just keep an eye on the logs for awhile.
        // return;
      }

      // Parse the message from the payload. It should be a string but check it just
      // in case unit tests or another context have already decoded it for us.
      const message = _.isString(sns.Message) ? JSON.parse(sns.Message) : sns.Message;

      const { entityType, eventType, key: orgID, data } = message;

      // Eventbus events are supposed arrive with the orgID as the event key.
      // If this is an inter-service call, make sure to also update the ctx user's orgID
      // for mongodb and other libs that look at this value.
      if (!ctx.user?.orgID || ctx.user?.orgID === "synthetic") {
        ctx.user.orgID = orgID;
      } else {
        ctx.logger.warn("Received event bus notification with mismatched event and user orgID", {
          messageID: sns.MessageId,
          orgID,
          ctxOrgID: ctx.user.orgID,
        });
      }

      // messageID should have already been placed into ctx.requestID but
      // let's be explicit here in case something unexpected happened.
      ctx.logger.info(`Received event bus notification: ${entityType}-${eventType}`, {
        orgID,
        messageID: sns.MessageId,
      });

      // Activate any toggles for the org.
      if (_.has(this, "createUserToggles")) {
        await this.createUserToggles(orgID, ctx);
      }
      try {
        await this.onEventBusEvent(entityType, eventType, data, orgID, ctx);
        return;
      } catch (err) {
        if (ApiResponse.isUnexpectedError(err)) {
          ctx.logger.error("Unhandled onEventBusEvent error", {
            error: CIDError.exposeErrorProperties(err),
          });
          throw err;
        }
        // Any "expected" ApiResponse value like notFound should now be safe to ignore.
      }
    });
  }

  async invokeEventBridgeEvent(event: any, ctx: IContext): Promise<void> {
    const redirectResponse = await Utils.redirectEvent(ctx, event);
    if (redirectResponse !== false) {
      return;
    }

    return await Trace.span({ name: `EventBridge: ${event.action ?? "unknown"}` }, async () => {
      ctx.logger.set({ requestid: event.id });
      ctx.logger.info("Received eventBridge event", { event });

      Trace.setTags({
        alias: ctx.alias,
        service: ctx.service,
        request_id: event.id,
        eventbridge_event_id: event.id,
      });

      try {
        await this.onEventBridgeEvent(event, ctx);
        return;
      } catch (err) {
        if (ApiResponse.isUnexpectedError(err)) {
          ctx.logger.error("Unhandled onEventBridgeEvent error", {
            error: CIDError.exposeErrorProperties(err),
          });
          throw err;
        }
        // Any "expected" ApiResponse value like notFound should now be safe to ignore.
      }
    });
  }

  maskedRequest(event: Api.IRequest): Api.IRequest {
    const masked: any = _.cloneDeep(event);

    //Remove sensitive info.
    if (masked.context) delete masked.context;
    if (masked.authorization) delete masked.authorization;

    //TODO: Add fields here that you don't want logged.
    if (masked.requestBody?.pin) masked.requestBody.pin = "****";
    if (masked.requestBody?.password) masked.requestBody.password = "****";

    return masked;
  }

  /** Adds a route to the route table. */
  // eslint-disable-next-line max-params
  on(method: HttpMethod, path: string, handler: ApiHandler, routeOptions?: RouteOptions) {
    const options = routeOptions || {};
    const route = new RouteHandler(method, path, handler, options);
    this.routeHandlers.push(route);
  }

  private static async getOrgID(request: Api.IRequest, ctx: IContext) {
    if (ctx.user?.hasRole(RoleCode.CR)) {
      ctx.logger.info("Endpoint invoked by CR...");
      const orgID = _.get(request, "queryParams.orgid", null);

      if (!orgID) {
        throw ApiResponse.invalidParameter("orgid parameter is required for CR");
      }

      // orgID should be a valid uuid
      const standardOrgID = "0000";
      if (!ctx.params?.IsUnitTest && !uuid.validate(orgID) && orgID !== standardOrgID) {
        throw ApiResponse.invalidParameter("orgid");
      }

      _.set(ctx, "user.orgID", orgID);
      ctx.user.toggles = (await FeatureTogglesV2.getForOrg(orgID, ctx)) as string[];
    }
    if (!ctx.user?.orgID) throw ApiResponse.parameterRequired("orgid");
    return ctx.user.orgID;
  }

  /**
   * Return value matches what is expected for SQSHandler in aws-lambda.
   * Wrapper around onQueuedMessageEvent supporting batch events (including partial failures).
   */
  private async onQueuedMessagesEvent(event: SQSEvent, ctx: IContext): Promise<SQSBatchResponse> {
    const redirectResponse = await Utils.redirectEvent(ctx, event);
    if (!_.isBoolean(redirectResponse)) {
      return redirectResponse;
    } else if (redirectResponse === true) {
      // Something went wrong here. redirectEvent should not have treated this as SNS.
    }

    const response: SQSBatchResponse = { batchItemFailures: [] };

    // TRAV-1587 This was originally set to process everything in parallel, collected
    // into Promise.all(), but that creates some concurrency issues with the shared
    // ctx and the shared params within ctx (e.g. Logger, DynamoDB).
    Trace.setTag("sns_records_received", event.Records.length);
    for (const record of event.Records) {
      // Start a new trace span for each individual record handled record
      const { resourceID: topic } = Utils.parseARN(record.eventSourceARN);
      await Trace.span({ name: `SQS: ${topic}` }, async () => {
        Trace.setTags({
          alias: ctx.alias,
          service: ctx.service,
          event_source_arn: record.eventSourceARN,
          message_id: record.messageId,
        });
        // Track if a result is returned or thrown, so we can adjust error messaging
        let isReturnedResult = false;
        try {
          // Does this message come from a properly-named SNS->SQS redirect queue?
          if (record.eventSourceARN.endsWith("-sns-redirect")) {
            // Extract the original SNS event from the message body. If the cloudformation
            // config is set up properly, this can be passed straight into the SNS processor.
            const snsEvent: SNSMessage = _.isString(record.body)
              ? JSON.parse(record.body)
              : record.body;
            // We lose some data value in the SNS redirect, so let's reconstruct something invokeEventBusEvent can use
            const rebuiltSnsEvent: SNSEvent = {
              Records: [
                {
                  Sns: snsEvent,
                  EventVersion: "1.0",
                  EventSource: "aws:sns",
                  // There is no subscription for this SNS message, so let's use the ARN for the SQS queue.
                  // Thankfully shouldn't matter because we don't currently rely on this value for anything.
                  EventSubscriptionArn: record.eventSourceARN,
                },
              ],
            };
            // The SNS handler was never designed to return a value, so it will either throw
            // an error, or just return void and we can go on to the next message.
            await this.invokeEventBusEvent(rebuiltSnsEvent, ctx);
          } else {
            const result = await this.onQueuedMessageEvent(record, ctx);
            // We expect result to be a returned ApiResponse, but there are enough
            // services sharing SQS and REST code that might still throw an ApiResponse.
            // In order to avoid duplicate handler code, let's just throw this and
            // handle everything in one spot below.
            isReturnedResult = true;
            throw result;
          }
        } catch (error) {
          if (ApiResponse.isUnexpectedError(error)) {
            const errData: any = {
              error,
              messageID: record.messageId,
              eventSource: record.eventSource,
              eventSourceARN: record.eventSourceARN,
            };
            if (isReturnedResult) {
              errData.resultNote =
                "unexpected result returned by onQueuedMessageEvent has no statusCode";
            }
            ctx.logger.error(String(error), { error, ...errData });
            Trace.exception(error, { extra: errData });
            response.batchItemFailures.push({ itemIdentifier: record.messageId });
          }
          // Any "expected" ApiResponse value like notFound should now be safe to ignore.
        }
      });
    }

    return response;
  }

  /**
   * Override this function in your derived class if you want to handle SQS events.
   */
  protected onQueuedMessageEvent(record: SQSRecord, ctx: IContext): Promise<IApiResponse> {
    ctx.logger.warn("No event handler implemented in service class.");
    return Promise.resolve(ApiResponse.notImplemented());
  }

  // Override this function in your derived class if you want to handle events
  // from the event bus. When doing so, don't forget to return
  // ApiResponse.ok() and also add SNS topic creation and permissions to your
  // service's cloudformation.json in order to create the topic and subscribe
  // to it so that SNS notifications are received.
  // eslint-disable-next-line max-params
  protected onEventBusEvent(
    entityType: string,
    eventType: string,
    data: any,
    orgID: string,
    ctx: IContext,
  ): Promise<ApiResponse | void> {
    ctx.logger.warn("No event handler implemented in service class.");
    return Promise.resolve();
  }

  protected onEventBridgeEvent(event: any, ctx: IContext): Promise<IApiResponse> {
    ctx.logger.warn("No event handler implemented in service class.");
    return Promise.resolve(ApiResponse.notImplemented());
  }

  /**
   * This is a generic handler for an OPTIONS request, to be used in the constructor method
   * of any API that extends from this class, e.g.:
   *
   * this.on("OPTIONS", "{proxy+}", this.handleOptionsRequest);
   *
   * This is intended for injecting CORS headers into preflight requests, but since we also
   * need to inject those headers for simple requests, the actual headers will be injected
   *
   * for
   * The official spec is at https://fetch.spec.whatwg.org/#http-cors-protocol but there doesn't
   * doesn't seem to be an actual standard for how servers respond to invalid CORS requests
   * (e.g. unsupported method or origin URL). Instead, servers mostly seem to just return a list
   * of the supported methods and default origin URL. See:
   * https://stackoverflow.com/questions/14015118/what-is-the-expected-response-to-an-invalid-cors-request
   */
  public static handleOptionsRequest(
    this: void,
    request: Api.IRequest,
    ctx: IContext,
  ): IApiResponse {
    const response = ((): ApiResponse => {
      // We can't determine CORS headers if there isn't a swagger.json. Just return an empty response.
      if (!ctx.params?.OpenAPI) {
        return ApiResponse.notFound("no swagger defined?!");
      }

      // Get/validate the proxied path
      const path = ctx.params.OpenAPI.paths[request.resourcePath];
      if (!path) {
        // If the swagger is configured with a wildcard path configured for OPTIONS, it's possible
        // that ApiGateway would route here even if the queried-about endpoint itself doesn't exist.
        return ApiResponse.notFound();
      }

      // CORS headers will be injected elsewhere.
      return ApiResponse.noContent();
    })();

    // Let's tell browsers/CDNs it's ok to cache OPTIONS longer than the default 5 seconds.
    // See https://httptoolkit.com/blog/cache-your-cors/
    const cacheSeconds = 5 * 60;
    _.set(response, "headers.Access-Control-Max-Age", cacheSeconds);
    _.set(response, "headers.Cache-Control", `public, max-age=${cacheSeconds}`);
    _.set(response, "headers.Vary", "Origin");

    return response;
  }

  static protectResponse(resourcePath: string, response: any, ctx: IContext): any {
    return Crypto.protect(resourcePath, response, ctx);
  }

  static unprotectRequest(request: any, ctx: any): any {
    try {
      return Crypto.unprotect(request.resourcePath, request, ctx);
    } catch (err) {
      ctx.logger.warn("Error un-protecting request.", {
        error: CIDError.exposeErrorProperties(err),
      });
      return null;
    }
  }

  static async getFileFromS3(bucketName: string, fileName: string, ctx: IContext) {
    const params = {
      Bucket: bucketName,
      Key: fileName,
    };
    const s3 = AWSUtils.createS3(ctx);
    const data = await s3.getObject(params).promise();

    ctx.logger.verbose(`${fileName} loaded successfully.`);

    return data;
  }

  static async applyUserContext(request: any, ctx: IContext): Promise<IContext> {
    const delegateOfID = _.get(request, "queryParams.delegateof");

    if (delegateOfID && delegateOfID !== ctx.user?.ID) {
      if (!ctx.user.hasRole(RoleCode.expenseDelegate)) {
        throw ApiResponse.forbidden("User does not have the expense delegate role.");
      }

      if (!ctx?.user?.delegateOf?.some((x) => x.ID === delegateOfID)) {
        throw ApiResponse.forbidden("Current user is not a delegate of the specified user.");
      }

      const delegateOf = await Users.getByID_private(delegateOfID, ctx);
      if (!delegateOf) {
        throw ApiResponse.notFound("User not found.");
      }

      if (!delegateOf.hasRole(RoleCode.SP)) {
        throw ApiResponse.invalidRequest("User is not a spender.");
      }

      ctx.logger.info(`Switching context from ${ctx.user.ID} to ${delegateOf.ID}`);
      ctx.user = delegateOf;
    }
    return ctx;
  }
}

export function replaceParamsWithValues(request: Api.IRequest, includeQueryString = true): string {
  let uri = "";

  //Replace path parameters first.
  const parts = request.resourcePath.split("/");
  for (let part of parts) {
    if (part.startsWith("{")) {
      let paramName;
      if (part.endsWith("+}")) {
        paramName = part.slice(1, -2);
      } else if (part.endsWith("}")) {
        paramName = part.slice(1, -1);
      }
      if (paramName && request.pathParams?.[paramName]) {
        part = request.pathParams[paramName]!;
      }
    }
    if (part) {
      uri += "/" + part;
    }
  }

  // Append query parameters...
  if (includeQueryString && request.queryParams) {
    let first = true;
    for (const [key, queryParam] of Object.entries(request.queryParams)) {
      uri += (first ? "?" : "&") + encodeURIComponent(key) + "=" + encodeURIComponent(queryParam);
      first = false;
    }
  }

  return uri;
}

export function injectParsedUserAgent(ctx: IContext, userAgent: string, data: any) {
  if (!userAgent) {
    return;
  }

  if (ctx.user) {
    if (ctx.user.orgID) {
      _.set(data, "orgID", ctx.user.orgID);
    }

    if (ctx.user.ID) {
      _.set(data, "userID", ctx.user.ID);
    }

    if (ctx.user.loginID) {
      _.set(data, "loginID", ctx.user.loginID);
    }
  }

  let isNative = false;

  const ios = userAgent.match(
    /^(CIDSpendEureka(STAG|PROD)?){1}\/([\d.?]+(.[\S]*)?){1} iOS\/([\d.]+){1}/,
  );

  const android = userAgent.match(/^CenterCard\/([\d.]+) Android\/([\d.]+)/);
  if (ios) {
    isNative = true;
    const browser = {
      name: "CenterCard",
      version: ios[3],
    };

    const os = {
      name: "iOS",
      version: ios[5],
    };

    _.set(data, "os", os);
    _.set(data, "browser", browser);
  } else if (android) {
    isNative = true;
    const browser = {
      name: "CenterCard",
      version: android[1],
    };

    const os = {
      name: "Android",
      version: android[2],
    };

    _.set(data, "os", os);
    _.set(data, "browser", browser);
  }
  if ((userAgent && !data.os) || !data.browser) {
    const parsedUserAgent = UAParser(userAgent);

    if (parsedUserAgent) {
      if (parsedUserAgent.os) {
        _.set(data, "os", parsedUserAgent.os);
      }

      if (parsedUserAgent.engine) {
        _.set(data, "engine", parsedUserAgent.engine);
      }

      if (parsedUserAgent.browser) {
        _.set(data, "browser", parsedUserAgent.browser);
      }
    }
  }

  ctx.client = {
    userAgent: {
      os: data.os,
      engine: data.engine,
      browser: data.browser,
      isNative,
    },
  };
}
