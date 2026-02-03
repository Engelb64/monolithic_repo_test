import fs from "fs";
import type { SQSBatchResponse } from "aws-lambda";
import { Lambda } from "aws-sdk";
import type { InvocationRequest, InvokeAsyncRequest } from "aws-sdk/clients/lambda";
import _ from "lodash";
import { DateTime } from "luxon";
import * as uuid from "uuid";

import { Trace } from "@core/logger";

import { CIDError } from "..";
import type { ILambdaServiceRequest } from "../interfaces/Lambda";
import type { IContext } from "../interfaces/Types";

export function base64Encode(value: string): string {
  return Buffer.from(value).toString("base64");
}

export function base64Decode(value: string): any {
  return Buffer.from(value, "base64").toString("utf8");
}

export function dumpJSON(o: any, caption?: string): void {
  if (caption) {
    console.log();
    console.log(caption);
  }

  console.log(stringify(o));
}

// eslint-disable-next-line max-params
export function getLambdaServiceRequest(
  shortName: string,
  majorVersion: number,
  minorVersion: number,
  httpMethod: string,
  requestURI: string,
  ctx: IContext,
  options?: Lambda.ClientConfiguration,
): ILambdaServiceRequest {
  const serviceFullName = `${shortName}-v${majorVersion}-${minorVersion}-${ctx.env.toLowerCase()}`;
  const lambdaRequestClass = ctx.params?.LambdaServiceRequest;
  if (!lambdaRequestClass) {
    throw "Unable to resolve LambdaServiceRequest dependency";
  }
  return new lambdaRequestClass(serviceFullName, httpMethod, requestURI, ctx, options);
}

// eslint-disable-next-line max-params
export function getLambdaApiRequest(
  shortName: string,
  majorVersion: number,
  minorVersion: number,
  httpMethod: string,
  path: string,
  ctx: IContext,
  options?: Lambda.ClientConfiguration,
): ILambdaServiceRequest {
  const serviceFullName = `${shortName}-v${majorVersion}-${minorVersion}-${ctx.env.toLowerCase()}`;
  const requestURI = `/${shortName}${path}`;
  const lambdaRequestClass = ctx.params?.LambdaApiRequest;
  if (!lambdaRequestClass) {
    throw "Unable to resolve LambdaApiRequest dependency";
  }
  return new lambdaRequestClass(serviceFullName, httpMethod, requestURI, ctx, options);
}

export function findByID(collection: any[], itemID: string): any {
  if (!collection || collection.length === 0) return null;
  return _.find(collection, (item: any) => {
    return item.ID === itemID;
  });
}

export function jsonParse(value: string | any): any {
  return _.attempt(JSON.parse.bind(null, value));
}

export function parseIfJSON(value: string | any): any {
  try {
    return typeof value === "string" ? JSON.parse(value) : value;
  } catch {
    return value;
  }
}

export function stringify(o: any): string {
  return JSON.stringify(o, null, 4);
}

export function parseHashStringToObject(input): Record<string, string> {
  const parts = input.split("#"); // Split the string by "#"
  const result = {};

  for (let i = 0; i < parts.length; i += 2) {
    const key = parts[i];
    const value = parts[i + 1];
    if (key && value !== undefined) {
      result[key] = value;
    }
  }

  return result;
}

export function loadJSON(filePath: string): any {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function zeroPad(number: number, length: number) {
  return ("0".repeat(length) + number).slice(-length);
}

export function penniesToDollarString(val: number): string {
  if (_.isNumber(val) && _.isInteger(val)) {
    // internal value is an integer in pennies
    let amount = (val / 100).toString();

    // append zero's if even amount
    const decimalIndex = amount.indexOf(".");
    if (decimalIndex < 0) {
      amount = amount + ".00";
    } else if (amount.length - decimalIndex == 2) {
      amount = amount + "0";
    }
    return amount;
  } else {
    return null as any;
  }
}

/**
 * Returns true if the provided string is a valid UUID string.
 */
export function isUUID(id: string): boolean {
  if (!id) {
    return false;
  }
  return (
    id.match(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/) !==
    null
  );
}

export function newID(): string {
  return uuid.v4();
}

export function mapToArray(map: any): any[] {
  if (!map) throw new CIDError("map is missing.");

  const result: any[] = [];
  _.forEach(map, (item: any) => {
    result.push(item);
  });

  return result;
}

export function insertColumnToArr(array: string[], newItem: string, existingItem: string): void {
  const index = array.indexOf(existingItem);
  if (index !== -1) {
    array.splice(index, 0, newItem);
  }
}

export function toUSD(valueInCents: number, prependCurrencySymbol = true) {
  return (prependCurrencySymbol ? "$" : "") + (valueInCents * 0.01).toFixed(2);
}

export function getEventType(event: any) {
  if (!event || Object.keys(event).length === 0) return "Kickstart";
  const type = _.get(event, "type");
  if ((type === "TOKEN" || type === "REQUEST") && _.get(event, "methodArn") !== null)
    return "Authorizer";
  if (_.get(event, "httpMethod")) return "API";
  if (_.get(event, "Records[0].eventSource") === "aws:dynamodb") return "DynamoStream";
  if (_.get(event, "Records[0].eventSource") === "aws:sqs") return "QueuedMessageEvent";
  if (_.get(event, "Records[0].EventSource") === "aws:sns") return "EventBusEvent";
  if (
    _.get(event, "resources[0]", "").startsWith("arn:aws:events") ||
    _.get(event, "source", "") === "EventBridge"
  )
    return "EventBridgeEvent";
}

/**
 * We often receive email and/or loginID as a pathParam that needs to be normalized to retrieve info from
 * our databases.
 *
 * This also attempts to decode URL-encoded characters, which are injected by sources like the CORS proxy.
 * See FS-228 for details.
 */
export function decodeEmailPathParam(emailToDecode: string | undefined): string | undefined {
  const email = emailToDecode?.trim().toLowerCase();
  if (email?.includes("%")) {
    try {
      return decodeURIComponent(email);
    } catch {
      // Ignore this error and fall through to return the un-decoded (or more likely already-decoded) email.
    }
  }
  return email;
}

// some code needs to behave differently in prod/non-prod environments
export function isProductionEnvironment(ctx: any): boolean {
  return ctx.env.toUpperCase() === "PROD";
}

// convert a string to a real boolean
// prevent if ("false") matches
export function asBool(value: string | number | boolean | undefined): boolean {
  if (_.isString(value)) {
    switch (value.toUpperCase()) {
      case "1":
      case "T":
      case "TRUE":
        return true;
      default:
        return false;
    }
  }
  return !!value;
}

/**
 * Returns a normalized SNS or SQS topic name parsed out of the message ARN.
 * Basically, it strips off the `_${env}` and/or .fifo suffixes if they exist.
 *
 * Returns undefined if ARN is not from SNS or SQS.
 */
export function normalizeTopicARN(arn: string | null | undefined): string | undefined {
  const { service, resourceID } = parseARN(arn);
  return service == "sns" || service == "sqs"
    ? resourceID.replace(/(?:_(?:dev|stag(?:e|ing)|prod(?:uction)?))?(?:\.fifo)?$/i, "")
    : undefined;
}

/**
 * Parses an ARN and returns its component parts.
 * - ARN comes in 3 formats: https://docs.aws.amazon.com/managedservices/latest/userguide/find-arn.html
 * - We also add the alias (slot) as an optional end segment
 * - Any missing parts will be returned as empty strings
 */
export function parseARN(arn: string | null | undefined): {
  accountID: string;
  /** AKA slot. Defaults to $LATEST */
  alias: string;
  region: string;
  /** lambda service name, SNS/SQS topic name, etc */
  resourceID: string;
  resourceType: string;
  /** AWS service (e.g. lambda or dynamodb) NOT Center service name */
  service: string;
} {
  const segments = (arn ?? "").split(":");

  const parsed = {
    accountID: segments[4] ?? "",
    alias: "$LATEST", // default
    service: segments[2] ?? "",
    region: segments[3] ?? "",
    resourceType: segments[5] ?? "",
    resourceID: "",
  };

  // Account for the ARN version with a slash between resource type/id
  const splitResource = parsed.resourceType.split("/");
  if (parsed.service == "dynamodb" && splitResource[0] == "table" && splitResource[2] == "stream") {
    // dynamodb stream ARNs get special handling because they include an ISO date that confuses
    // the rest of the parse algorithm. There also isn't really a resource type for "stream" so
    // we will make up one of our own
    parsed.resourceType = "table-stream";
    parsed.resourceID = segments.slice(5).join(":").slice(6);
  } else if (splitResource.length == 2) {
    parsed.resourceType = splitResource[0] ?? "";
    parsed.resourceID = splitResource[1] ?? "";
    if (segments[6]) {
      // eslint-disable-next-line prefer-destructuring
      parsed.alias = segments[6];
    }
  } else if (segments[6]) {
    parsed.resourceID = segments[6] ?? "";
    if (segments[7]) {
      // eslint-disable-next-line prefer-destructuring
      parsed.alias = segments[7];
    }
  } else {
    // This is the variant with no resource-type, commonly seen as SNS topics
    // (this also means it has no alias).
    parsed.resourceID = parsed.resourceType;
    parsed.resourceType = "";
  }

  return parsed;
}

export const wait = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(() => resolve(), milliseconds));

/*
Usage example:
await Utils.retry(async () => {
	const snapshot = getByID(ID);
	const event = createEvent(...params);
	await writeEventAndSnapshot(snapshot, event, ctx);
}, error => isRetryableError(error));
*/
export const retry = async <T = any>(
  action: (error?: any) => Promise<T>,
  isRetryable: (error?: any) => any,
  retryCount = 10,
  error?: any,
  // eslint-disable-next-line max-params
): Promise<T> => {
  try {
    return await action(error);
  } catch (thisError) {
    if (retryCount > 0 && (await isRetryable(thisError))) {
      return await retry(action, isRetryable, retryCount - 1, thisError);
    }
    throw thisError;
  }
};

/**
 * Retry a function until it returns a truthy result, then return that result.
 */
export async function retryWithDelay<T extends object | string | number | boolean>(
  retryFunc: () => Promise<T | null>,
  throwError = false,
  maxRetries = 4,
): Promise<T | null> {
  const startTime = DateTime.now().toMillis();
  for (let retryCount = 0; retryCount < maxRetries; retryCount++) {
    const result = await retryFunc();
    if (result) {
      return result;
    }

    const delay = retryCount + 1;
    const jitter = _.random(0.1, 2);
    const waitTime = (delay + jitter) * 1000;
    // console.debug(`retry ${retryCount} wait ${waitTime}`);
    await wait(waitTime);
  }

  if (throwError) {
    const duration = DateTime.now().toMillis() - startTime;
    throw new CIDError(`Gave up retries after ${duration} ms`);
  }

  return null;
}

/**
 * Redirects SNS/SQS event to another slot (if specified in message attributes)
 */
export async function redirectEvent(
  ctx: IContext,
  event: any,
): Promise<SQSBatchResponse | boolean> {
  const functionName = ctx.lambdaContext?.functionName;
  if (!functionName || ctx.params?.IsUnitTest) {
    // Bail quickly if we are not actually in a lambda (e.g. unit test)
    return false;
  }

  const currentSlot = ctx.alias;
  const eventType = getEventType(event);

  // Extract the selectedSlot from the message, and determine if this should
  // be a sync or async redirect.
  let selectedSlot;
  let invokeAsync = true;
  switch (eventType) {
    case "EventBusEvent":
      selectedSlot = _.get(event.Records[0].Sns, "MessageAttributes.slot.Value", "stable");
      break;
    case "EventBridgeEvent":
      selectedSlot = _.get(event, "slot", "stable");
      break;
    case "QueuedMessageEvent":
      {
        // The case should match `SQSRecord` from `@types/aws-lambda`, which is
        // camelCase, but just in case we also check for PascalCase that matches
        // `SQS.Types.SendMessageRequest` from `aws-sdk`.
        const [message] = event.Records;
        selectedSlot = _.get(
          message,
          "messageAttributes.slot.stringValue",
          _.get(message, "MessageAttributes.slot.StringValue", "stable"),
        );
      }
      // SQS expects a response so we can't use invokeAsync
      invokeAsync = false;
      break;
    default:
      ctx.logger.warn(`Unable to redirect event: unsupported eventType - ${eventType}.`);
      return false;
  }

  // No need to redirect if we're on the correct slot.
  if (currentSlot === selectedSlot) {
    return false;
  }

  // Verify that the slot configuration is valid.
  if (currentSlot !== selectedSlot && currentSlot !== "stable") {
    // Don't throw an error, but log it so we can track it.
    ctx.logger.error(
      `Misconfigured ${eventType} handler sending events to slot '${currentSlot}' instead of 'stable'. Check ./pulumi/*/index.ts`,
      {
        error: new CIDError(`Misconfigured ${eventType} handler sending to wrong slot.`),
      },
    );
  }
  if (ctx.alias === "$LATEST") {
    const error = new CIDError(`Misconfigured ${ctx.service} service does not have an alias.`);
    ctx.logger.error(`${error.message} Fix endpoint configuration in Pulumi config.`, { error });
    if (isProductionEnvironment(ctx)) {
      Trace.exception(error);
    } else {
      throw error;
    }
  }
  ctx.logger.verbose(`Received ${eventType} event on slot ${currentSlot} for slot ${selectedSlot}`);

  const serviceLambda = new Lambda({ region: "us-west-2" });
  const functionAndSlot = `${functionName}:${selectedSlot}`;

  try {
    ctx.logger.info(
      `Redirecting ${eventType} event from ${currentSlot} to ${selectedSlot}`,
      functionAndSlot,
    );
    if (invokeAsync) {
      const invokeParams: InvokeAsyncRequest = {
        FunctionName: functionAndSlot,
        InvokeArgs: Buffer.from(JSON.stringify(event)),
      };
      await serviceLambda.invokeAsync(invokeParams).promise();
      return true;
    } else {
      const invokeParams: InvocationRequest = {
        FunctionName: functionName,
        InvocationType: "RequestResponse",
        Payload: Buffer.from(JSON.stringify(event)),
        Qualifier: selectedSlot,
      };

      const response = await serviceLambda.invoke(invokeParams).promise();
      if (!response.StatusCode || response.StatusCode >= 300) {
        const errStr = `Failed to invoke ${functionAndSlot}`;
        ctx.logger.error(errStr, {
          error: new CIDError(errStr),
          statusCode: response.StatusCode,
          invokeParams,
        });
        return false;
      }
      let responseBody = response.Payload;
      if (_.isString(responseBody)) {
        try {
          responseBody = JSON.parse(responseBody);
        } catch (error) {
          // Log an error, but do our best
          ctx.logger.error(`Failed to parse response from ${functionAndSlot}`, {
            error,
            response: response.Payload,
          });
          responseBody = response.Payload;
        }
      }
      return (responseBody as SQSBatchResponse) || { batchItemFailures: [] };
    }
  } catch (error) {
    // if event cannot be redirected (invocation error),
    // it should be processed by `stable` instead of being thrown away
    ctx.logger.error(`Unable to redirect ${eventType} to ${functionAndSlot}`, {
      error: CIDError.fromError(error),
    });
    return false;
  }
}

export function getEnumByValue<T, K extends string | number>(
  enumObj: { [key in K]: T },
  value: string | number,
): T | null {
  return _.find(enumObj, (k) => k === (value as any)) ?? null;
}

export async function forEachBatch(array: any[], callback: any, length = 1000) {
  const count = Math.ceil(array.length / length);
  let handledCount = 0;
  while (handledCount < count) {
    const items = array.slice(handledCount * length, (handledCount + 1) * length);
    await callback(items);
    handledCount += 1;
  }
}

export function arrayToChunks<T>(arr: T[], size: number): T[][] {
  const length = Math.ceil(arr.length / size);
  return Array.from({ length }, (x, i) => arr.slice(i * size, (i + 1) * size));
}

/**
 * Returns true if the provided value is a string that meets the basic requirements for email
 * address formatting. This method is nowhere near enough to fully validate an email address
 * (see https://en.wikipedia.org/wiki/Email_address), but it's a good balance of performance
 * and accuracy, and we can rely on other tools like our auth provider to do further verification.
 *
 * The source here is a refactored version of the public domain code at:
 * https://github.com/manishsaraan/email-validator
 *
 * Upstream author adds thanks for several sources explaining how
 *  - http://fightingforalostcause.net/misc/2006/compare-email-regex.php
 *  - http://thedailywtf.com/Articles/Validating_Email_Addresses.aspx
 *  - http://stackoverflow.com/questions/201323/what-is-the-best-regular-expression-for-validating-email-addresses/201378#201378
 *  - https://en.wikipedia.org/wiki/Email_address
 */
export function isValidEmail(email: string): boolean {
  if (!email) {
    return false;
  }

  // See details in links above. The format of an email address is local-part@domain, where the
  // local part may be up to 64 octets long and the domain may have a maximum of 255 octets.

  try {
    const emailParts = email.split("@");
    if (emailParts.length !== 2) {
      return false;
    }

    const [localPart, domainPart] = emailParts;

    if (!localPart || localPart.length > 64) {
      return false;
    }
    if (!domainPart || domainPart.length > 255) {
      return false;
    }

    const domainSegments = domainPart.split(".");
    if (!domainSegments || domainSegments.some((part) => !part || part.length > 63)) {
      return false;
    }
  } catch {
    // The only reason this should happen is if some legacy code passed in an `any` value that isn't a string
    // Since it's not a string, it also can't be an email address.
    return false;
  }

  // Regex from email-validator; see the links in method docstring for its inspiration.
  // It isn't complete, but passes every address we've seen in use so far.
  return /^[-!#$%&'*+/0-9=?A-Z^_a-z`{|}~](\.?[-!#$%&'*+/0-9=?A-Z^_a-z`{|}~])*@[a-zA-Z0-9](-*\.?[a-zA-Z0-9])*\.[a-zA-Z](-?[a-zA-Z0-9])+$/.test(
    email,
  );
}

/**
 * Validates whether the input date is in ISO 8601 format YYY-MM-ddThh:mm:ss.nnn
 * @param date
 * @returns true if date is a valid date, otherwise false
 */
export function isValidDateTime(date: string | null | undefined): boolean {
  if (!date) {
    return false;
  }
  try {
    const dateObject = new Date(date);
    return dateObject.toString() !== "Invalid Date";
  } catch {
    return false;
  }
}
