import { config as awsConfig } from "aws-sdk";
import _ from "lodash";

import {
  FeatureTogglesV2,
  getCtx,
  loadConfig,
  Utils,
  type IContext,
  type IDependencies,
  type IRequestMeta,
  type Lambda,
} from "@core/common";
import { CenterLogger as Logger, Trace, type ILogger } from "@core/logger";

export abstract class MicroService {
  params?: IDependencies;
  packageJSON: any = null;

  //
  //packageJSON (required)    The reference from the actual package.json file
  //params (optional)         Any dependencies you wish to inject into the service.
  //                          They will be attached to the context objects as ctx.params so you
  //                          can use them in your route handlers as you wish.
  //
  constructor(packageJSON: any, params?: any) {
    if (
      !Object.prototype.hasOwnProperty.call(packageJSON, "name") ||
      !packageJSON?.name ||
      !Object.prototype.hasOwnProperty.call(packageJSON, "description") ||
      !packageJSON?.description ||
      !Object.prototype.hasOwnProperty.call(packageJSON, "version") ||
      !packageJSON?.version
    ) {
      throw new Error("You must pass a reference to package.json.");
    }

    this.packageJSON = packageJSON;
    this.params = params ?? {};

    // We could enable this but it adds up to 400ms to execution time for no
    // current benefit. We can restore it if we determine there is a real need,
    // but the performance impact is significant enough to warrant leaving the
    // commented-out code here along with this warning.
    // autoBind(this);
  }

  createCIDContext(context: Lambda.ILambdaContext, logLevel?: string): IContext {
    // Create a new logger instance for this request
    const logger: ILogger = new Logger(this.packageJSON.name, this.packageJSON.version, logLevel);

    //Create a new context object for this request.
    const ctx: IContext = getCtx(undefined, logger, loadConfig());
    ctx.lambdaContext = context;

    const lambdaDetails = Utils.parseARN(context.invokedFunctionArn);
    ctx.accountID = lambdaDetails.accountID;
    ctx.alias = lambdaDetails.alias;
    ctx.logger.set("alias", ctx.alias); // make sure this gets logged by default
    ctx.service = lambdaDetails.resourceID;
    Trace.setTags({
      alias: ctx.alias,
      service: ctx.service,
    });

    //Environment is derived from the AWS account, which is included in invokedFunctionArn.
    //Once the context is built, the env property will be dev, stage, or prod.
    ctx.logger.set({ env: ctx.env });

    // AWS messages can get noisy (expensive). We only want to log those when verbose logs are turned on.
    if (logLevel?.toLowerCase() == "verbose") {
      /*
        Regex for interpreting AWS logs. This uses named capturing groups for easier retrieval of relevant properties.

        "[AWS dynamodb 200 0.005s 0 retries] batchGetItem({\n RequestItems..."
          => {service: 'dynamodb', statusCode: '200', operation: 'batchGetItem'}

        "[AWS lambda 200 0.044s 0 retries] invoke({\n FunctionName: 'forms-v3-0-prod:stable'""
          => {service:'lambda', statusCode: '200', operation: 'invoke'}

        "[AWS s3 200 0.018s 0 retries] getObject({\n Bucket: 'tsid-prod-config-bucket-cd665cef-e301-4cad-92df-ad1468cb3ec4',"
          => {service: 's3', statusCode: '200', operation: 'getObject'}
      */
      const awsLogRegex =
        /\[AWS (?<service>[a-z0-9]+)\s(?<statusCode>[0-9]+)\s(?:[0-9.]+s)\s(?:[0-9]+\sretries)\]\s+(?<operation>[a-zA-Z]+)\(/;

      // We will log the following operations even with a "success" status
      const alwaysLogOperations = new Set([
        "transactWriteItems",
        "batchWriteItem",
        "copyObject",
        "deleteObject",
      ]);

      // CV3-10365 log sdk messages
      awsConfig.logger = {
        log: (...messages: string[]) => {
          if (!messages?.length) {
            return;
          }

          // For now, we can ignore any other messages passed to the logger
          let [msg] = messages;
          if (!msg || !_.isString(msg)) {
            return;
          }

          const match = msg.match(awsLogRegex);
          if (!match?.groups) {
            return;
          }
          const { statusCode, operation } = match.groups;

          // Select which log function should be used
          let logFunction = ctx.logger.error;
          if (statusCode == "200") {
            // Only log certain successful operations, and make sure to redirect to the verbose logger to save costs
            if (!alwaysLogOperations.has(operation!)) {
              return;
            }
            logFunction = ctx.logger.verbose;
          }

          // AWS logs can contain a lot of messy indented whitespace and stringified \n characters
          // that we don't need to log, so let's consolidate it and save a bit of space.
          msg = msg.replace(/(?:\\n|\s)+/g, " ");

          // Cloudwatch really doesn't like it when we send messages longer than 256k, so let's
          // break this up into smaller chunks (with allowance for other log details).
          const chunkSize = 200_000;
          const numParts = Math.ceil(msg.length / chunkSize);
          let logPart = 1;
          for (let i = 0, msgLength = msg.length; i < msgLength; i += chunkSize) {
            logFunction(`${match[0]}...); part ${logPart} of ${numParts}`, {
              logPart: msg.slice(i, i + chunkSize),
            });
            logPart++;
          }
        },
      };
    } else {
      // This empty function may not be necessary but we really don't want to log when verbose logs are disabled.
      awsConfig.logger = {
        // eslint-disable-next-line @typescript-eslint/no-empty-function
        log: () => {},
      };
    }

    // Inject any dependencies into the context.params property.
    ctx.mergeParams(this.params);

    return ctx;
  }

  // Not all service calls have a user (e.g. SNS or EventBus), but they may still want access to feature toggles.
  // This helper function will give the ctx organization level feature toggles.
  async createUserToggles(orgID: string, ctx: IContext): Promise<void> {
    _.set(ctx, "user.toggles", await (FeatureTogglesV2.getForOrg(orgID, ctx) as Promise<string[]>));
    _.set(ctx, "user.hasToggle", (toggleName: string): boolean => {
      return _.includes(ctx.user?.toggles, toggleName);
    });
  }

  getRequestMeta(event: any): IRequestMeta {
    const meta: IRequestMeta = {};

    const eventType = Utils.getEventType(event);

    switch (eventType) {
      case "EventBusEvent":
        {
          const { resourceID: topic } = Utils.parseARN(event.Records?.[0]?.Sns?.TopicArn);
          const caller = topic || "SNS Event";
          meta.caller = caller;
          meta.calledBy = [caller];
        }
        break;

      case "API":
        meta.caller = event.context?.caller || "API Gateway";
        meta.calledBy = event.context?.calledBy || ["API Gateway"];
        meta.timeout = event.context?.timeout;
        break;

      default:
        meta.caller = event.context?.caller || "Unknown caller";
        meta.calledBy = event.context?.calledBy || ["Unknown caller"];
        break;
    }

    return meta;
  }

  public injectDependency<T>(name: string, value: T): void {
    if (!this.params) {
      this.params = {};
    }
    this.params[name] = value;
  }

  abstract invoke(event: any, context: Lambda.ILambdaContext): Promise<unknown>;
}
