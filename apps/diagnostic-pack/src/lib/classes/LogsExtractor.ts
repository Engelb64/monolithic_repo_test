import type { ILogger } from "@core/logger";

import {
  CloudWatchQuery,
  type ICloudWatchQuery,
  type ICloudWatchQueryParams,
} from "./CloudWatchQuery";

type GetLogsInput = {
  services: string[];
  endTime?: number;
  limit?: number;
  startTime?: number;
};

type FormatEventInput = {
  endTime: number;
  event: any[];
  startTime: number;
  services?: string[];
};

export type ILogsExtractor = {
  getLogs(input: GetLogsInput): Promise<any>;
  setQuery(query: string): void;
};

export class LogsExtractor implements ILogsExtractor {
  readonly logger: ILogger;
  readonly env: string = "dev";
  private query: string | null = null;
  private cwq: ICloudWatchQuery;
  private creditProxyLogGroup: string =
    process.env.CRETID_PROXY_LOG_GROUP || "/aws/containerinsights/prod_convey/application";

  constructor(logger: ILogger, env?: string) {
    this.logger = logger;
    this.cwq = new CloudWatchQuery();
    this.env = env || process.env.TSID_ENVIRONMENT || "dev";
  }

  private formatEvent({
    event,
    services = ["users", "expenses"],
    startTime,
    endTime,
  }: FormatEventInput): any {
    const allowedFields = new Set(["@timestamp", "endpoint", "loginID", "requestid", "service"]);
    const logGroups = services.map((service) => `${service}-v3-0-${this.env}`);

    // AWS encodes ':' as '*3a' in CW Insights URLs, so we do the same to generate valid link
    const start = new Date(startTime).toISOString().replace(/:/g, "*3a");
    const end = new Date(endTime).toISOString().replace(/:/g, "*3a");
    const result: Record<string, unknown> = {};
    event.forEach((item) => {
      if (allowedFields.has(item.field)) {
        result[item.field] = item.value;
      }
    });

    if (result.requestid) {
      const region = "us-west-2";
      // get link to CloudWatch Insights query (filter @message like requestID)
      result.link = `https://${region}.console.aws.amazon.com/cloudwatch/home?region=${region}#logsV2:logs-insights$3FqueryDetail$3D$257E$2528end$257E$2527${end}$257Estart$257E$2527${start}$257EtimeType$257E$2527ABSOLUTE$257Eunit$257E$2527seconds$257EeditorString$257E$2527fields*20*40timestamp*2c*20*40message*0a*7c*20filter*20*40message*20like*20*27${
        result.requestid as string
      }*27*0a*7c*20sort*20*40timestamp*20desc$257EisLiveTail$257Efalse$257EqueryId$257E$2527d3375868-0373-4e9a-8fd0-7c679429e410$257Esource$257E$2528$257E$2527*2faws*2flambda*2f${logGroups.join(
        "$257E$2527*2faws*2flambda*2f",
      )}$2529$2529`;
    }

    return result;
  }

  setQuery(query: string): void {
    this.query = query;
  }

  private async getCreditProxyLog(event: any, startTime: number, endTime: number): Promise<any> {
    if (event?.service && event.service === "Cards") {
      const params = {
        queryString: `fields @message | filter @message like '${event.requestid}' and @message like 'ERROR'`,
        endTime: endTime || Date.now(),
        startTime: startTime || Date.now() - 1000 * 60 * 60 * 12,
        limit: 10,
        logGroupNames: [this.creditProxyLogGroup],
      };

      const logs = await this.cwq.getLogs(params);
      event.creditProxyErrors = logs
        ?.map((log) => {
          try {
            const logValue = log[0]?.value;
            if (!logValue) {
              return null;
            }

            const data = JSON.parse(logValue);
            const logObject = JSON.parse(data.log);
            return logObject.meta?.message || null;
          } catch {
            return null;
          }
        })
        .filter((message) => !!message);

      return event;
    }

    return event;
  }

  async getLogs({ services, startTime, endTime, limit }: GetLogsInput): Promise<any[]> {
    const logGroups = services.map((service) => `/aws/lambda/${service}-v3-0-${this.env}`);
    if (!this.query) {
      throw new Error("Query is not set");
    }

    const params: ICloudWatchQueryParams = {
      queryString: this.query,
      endTime: endTime || Date.now(),
      startTime: startTime || Date.now() - 1000 * 60 * 60 * 12,
      limit: limit || 100,
      logGroupNames: logGroups,
    };

    const logs = await this.cwq.getLogs(params);
    const processed =
      logs?.map((log) =>
        this.formatEvent({
          event: log,
          services,
          startTime: params.startTime,
          endTime: params.endTime,
        }),
      ) ?? [];

    return Promise.all(
      processed.map((event) => this.getCreditProxyLog(event, params.startTime, params.endTime)),
    );
  }
}
