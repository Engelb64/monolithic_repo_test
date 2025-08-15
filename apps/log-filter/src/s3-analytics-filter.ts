import AWS from "aws-sdk";
import flattenJSON from "flat";
import { get } from "lodash";

import { loadConfig, S3UtilsV2, type IContext } from "@core/common";

import { SlackReporter } from "./Slack";

type TCondition = "and" | "or";
type TFilter = { key: string; operator: string; value: any };

const CONFIG_FILE_NAME = "metrics-filter.json";
const CONFIG_FILE_PATH = "/log-filter";

type IFilterConfig = {
  name: string;
  condition?: TCondition;
  filters?: TFilter[];
};

type IFullFilterConfig = {
  criteria: IFilterConfig[];
  metrics: any[];
};

export class S3AnalyticsFilter {
  private static filters: IFullFilterConfig | undefined;

  static async processData(ctx: IContext, data): Promise<void> {
    await S3AnalyticsFilter.getConfig(ctx);

    if (!S3AnalyticsFilter.filters) {
      return;
    }

    // limit number of concurrent uploads
    const concurrency = 5;

    const allFilteredEvents = data.logEvents
      .map((event) => {
        const message = SlackReporter.parseEvent(event);
        const result = S3AnalyticsFilter.filterLogs(message);

        if (!result) {
          return undefined;
        }

        return {
          name: result.name,
          targetBucket: result.targetBucket,
          message,
        };
      })
      .filter(Boolean);

    while (allFilteredEvents.length) {
      const batch = allFilteredEvents.splice(0, concurrency);
      const promises: Promise<void>[] = [];

      batch.forEach((log) => promises.push(S3AnalyticsFilter.storeToS3(ctx, log)));

      await Promise.all(promises);
    }
  }

  protected static async getConfig(ctx: IContext): Promise<IFullFilterConfig | undefined> {
    if (!S3AnalyticsFilter.filters) {
      const config = loadConfig(ctx.env);
      const s3 = new S3UtilsV2(ctx);

      //config only points to general bucket, but we need specific "folder"
      const dir = config.buckets?.config + CONFIG_FILE_PATH;
      try {
        S3AnalyticsFilter.setConfig(await s3.readJSONFile(dir, CONFIG_FILE_NAME));
      } catch (err) {
        ctx.logger.error("Error occurred while reading" + CONFIG_FILE_NAME, err);
      }
    }

    return S3AnalyticsFilter.filters;
  }

  // Extracted out for dependency injection
  public static setConfig(config: IFullFilterConfig) {
    S3AnalyticsFilter.filters = config;
  }

  private static filterLogs(data): any {
    if (!S3AnalyticsFilter.filters) {
      return;
    }

    for (const metric of S3AnalyticsFilter.filters.metrics) {
      let pass = 0;
      let fail = 0;

      metric.filters.forEach((filter) => {
        const { key, value, operator } = filter;

        if (SlackReporter.compareItems(get(data, key), operator, value)) {
          pass++;
        } else {
          fail++;
        }
      });

      const info = {
        targetBucket: metric.bucket,
        name: metric.name,
      };

      if (metric.condition === "and" && fail == 0 && pass > 0) {
        return info;
      } else if (metric.condition === "or" && pass > 0) {
        return info;
      }
    }
  }

  private static async storeToS3(ctx: IContext, log) {
    const S3 = new AWS.S3({ region: ctx.config?.region });
    const date = new Date();
    const fileName = "logs-" + date.getTime();
    const key =
      "lambda-sub-filter/" +
      ctx.env +
      "/" +
      log.name +
      "/" +
      date.getUTCFullYear() +
      "/" +
      (date.getUTCMonth() + 1) +
      "/" +
      date.getUTCDate() +
      "/" +
      fileName;

    const params = {
      Bucket: log.targetBucket,
      Key: key,
      Body: JSON.stringify(flattenJSON(log.message, { delimiter: "_" })),
      ContentType: "JSON",
    };

    try {
      await S3.upload(params).promise();
    } catch (error) {
      ctx.logger.error("failed s3 storage", { error });
    }
  }
}
