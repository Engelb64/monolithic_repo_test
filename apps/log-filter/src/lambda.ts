import zlib from "zlib";

import type { IContext } from "@core/common";
import { CenterLogger as Logger, type ILogger } from "@core/logger";

import packageJSON from "../package.json";
import { S3AnalyticsFilter } from "./s3-analytics-filter";
import { SlackReporter } from "./Slack";

const env = process.env.TSID_ENVIRONMENT;
const logger: ILogger = new Logger(packageJSON.name, packageJSON.version);
const ctx = {
  config: {
    region: "us-west-2",
  },
  env,
  logger,
} as IContext;
ctx.logger.set({ env });

exports.handler = async function (event) {
  if (!env) throw new Error("No TSID_ENVIRONMENT specified.");

  const payload = Buffer.from(event.awslogs.data, "base64");

  const unzip = zlib.gunzipSync(payload);
  const parse = JSON.parse(unzip.toString("utf8"));
  ctx.logger.info("Sending logs to slack...");
  try {
    await SlackReporter.processEvent(ctx, parse);
  } catch (error) {
    ctx.logger.error("Error occurred while sending event to Slack: ", {
      error,
      input: parse,
    });
  }
  try {
    await S3AnalyticsFilter.processData(ctx, parse);
  } catch (error) {
    ctx.logger.error("Error occurred while sending data to S3", { error });
  }
  return "Successfully processed " + parse.logEvents.length + " log events.";
};
