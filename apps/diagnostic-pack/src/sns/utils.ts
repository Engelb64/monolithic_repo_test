import { APIGateway } from "aws-sdk";

import { createAxios } from "@core/common";
import type { ILogger } from "@core/logger";

import {
  CloudWatchQuery,
  type ICloudWatchQuery,
  type ICloudWatchQueryParams,
} from "../lib/classes";

export class Utils {
  private service = "";
  private cwq: ICloudWatchQuery;
  private apigw: APIGateway;
  private slackWebHook: string;
  private slackEmailDeliveryHook: string;
  private logger: ILogger;

  constructor(logger: ILogger) {
    this.logger = logger;
    this.cwq = new CloudWatchQuery();
    this.apigw = new APIGateway({ apiVersion: "2015-07-09" });
    this.slackWebHook = process.env.CID_SLACK_WEB_HOOK ?? "";
    this.slackEmailDeliveryHook = process.env.CID_SLACK_EDF_HOOK ?? "";
  }

  private async getApiID(): Promise<string> {
    const apis = await this.apigw.getRestApis({ limit: 500 }).promise();
    const alarmApi = apis.items?.find((item) => item.name === this.service);

    if (!alarmApi?.id) {
      throw new Error(`API ${this.service} not found`);
    }

    return alarmApi.id;
  }

  private async getLogGroups(): Promise<{ api: string; service: string }> {
    const apiID = await this.getApiID();
    return {
      api: `API-Gateway-Execution-Logs_${apiID}/stable`,
      service: `/aws/lambda/${this.service.toLowerCase()}`,
    };
  }

  private formatApiEvent(event: any[]): Record<string, unknown> {
    const allowedFields = new Set(["reqID_err", "reqID_5xx", "error", "status"]);
    const result: Record<string, unknown> = {};
    event.forEach((item) => {
      if (allowedFields.has(item.field)) {
        if (item.field === "reqID_err" || item.field === "reqID_5xx") {
          result.reqID = item.value;
        } else if (item.field === "error" || item.field === "status") {
          result.reason = item.value;
        } else {
          result.reqID = item.value;
        }
      }
    });

    return result;
  }

  private async getErrorEvent() {
    const logGroups = await this.getLogGroups();
    const params: ICloudWatchQueryParams = {
      queryString:
        'parse "(*) Execution failed due to *" as reqID_err, error ' +
        '| parse "(*) Method completed with status: *" as reqID_5xx, status ' +
        "| filter not isempty(error) or status >= 500",
      endTime: Date.now(),
      startTime: Date.now() - 1000 * 60 * 10,
      limit: 100,
      logGroupNames: [logGroups.api],
    };

    const logs = await this.cwq.getLogs(params);
    const apiLogs = logs?.map((log) => this.formatApiEvent(log)) ?? [];

    if (apiLogs.length === 0) {
      // logs can come to cw with delay, so reject and retry in a minute or two (as described in delivery policy)
      throw new Error(`Logs not found in "${logGroups.api}" log group`);
    }

    const lastErrorEvent: any = apiLogs.pop();
    const requestId = lastErrorEvent.reqID;
    const { reason } = lastErrorEvent;
    const endTime = Date.now();
    const startTime = endTime - 1000 * 60 * 30;
    const start = new Date(startTime).toISOString();
    const end = new Date(endTime).toISOString();
    const logGroupsList = [logGroups.api, logGroups.service];

    const link = `https://us-west-2.console.aws.amazon.com/cloudwatch/home?region=us-west-2#logsV2:logs-insights$3FqueryDetail$3D$257E$2528end$257E$2527${end}$257Estart$257E$2527${start}$257EtimeType$257E$2527ABSOLUTE$257Etz$257E$2527UTC$257EeditorString$257E$2527fields*20*40timestamp*2c*20*40message*0a*7c*20filter*20*40message*20like*20*27${requestId}*27*0a*7c*20sort*20*40timestamp*20desc$257EisLiveTail$257Efalse$257EqueryId$257E$2527d3375868-0373-4e9a-8fd0-7c679429e410$257Esource$257E$2528$257E$2527${logGroupsList.join(
      "$257E$2527",
    )}$2529$2529`;
    return {
      requestId,
      logGroups,
      reason,
      link,
    };
  }

  private parseFailureEvent(event: any) {
    if (event.notificationType === "Bounce") {
      const { bounce, mail } = event;
      return [
        { title: "Type", short: true, value: "Bounce" },
        { title: "Bounce Type", short: true, value: bounce.bounceType },
        { title: "From", short: true, value: mail.source },
        { title: "Source", short: true, value: mail.sourceArn },
        {
          title: "Recipients",
          short: false,
          value: JSON.stringify(
            bounce.bouncedRecipients.map((r) => ({
              email: r.emailAddress,
              status: r.action,
              reason: r.diagnosticCode,
            })),
            null,
            " ",
          ),
        },
      ];
    }

    return [{ title: "Message", short: false, value: JSON.stringify(event, null, " ") }];
  }

  async processEmailFailureEvent(event: any) {
    if (!this.slackEmailDeliveryHook) {
      return null;
    }

    const textMessage = "Email Delivery Failure";
    const message = {
      username: "AWS Error Reporter",
      icon_emoji: ":inbox_tray:",
      attachments: [
        {
          color: "#87000a",
          fallback: textMessage,
          text: textMessage,
          fields: this.parseFailureEvent(event),
        },
      ],
    };

    return createAxios().post(this.slackEmailDeliveryHook, message);
  }

  async processAlarm(trigger: any) {
    if (!this.slackWebHook) {
      return null;
    }

    const { MetricName, Namespace, Dimensions } = trigger;

    const service = Dimensions?.find((d) => d.name === "ApiName");

    if (!service?.value || MetricName !== "5XXError" || Namespace !== "AWS/ApiGateway") {
      this.logger.error(`Unknown alert type - ${MetricName} of ${Namespace}`);
      return null;
    }

    this.service = service.value;

    const errorEvent = await this.getErrorEvent();

    const textMessage = `:scream: ${this.service} - ${MetricName} Alert`;
    const link = `(<${errorEvent.link}|Details>)`;
    const message = {
      username: "AWS Error Reporter",
      icon_emoji: ":scream:",
      attachments: [
        {
          color: "#87000a",
          fallback: textMessage,
          text: `${textMessage} ${link}`,
          fields: [
            { title: "Service", value: this.service, short: true },
            { title: "Reason", value: errorEvent.reason, short: true },
            { title: "RequestID", value: errorEvent.requestId, short: false },
          ],
        },
      ],
    };

    return createAxios().post(this.slackWebHook, message);
  }
}
