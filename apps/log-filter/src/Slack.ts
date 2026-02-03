import _ from "lodash";

import { getHttpClient, loadConfig, S3UtilsV2, type IContext } from "@core/common";

import { Jira } from "./Jira";

type TCondition = "and" | "or";
export type TFilter = { key: string; operator: string; value: any };
const CONFIG_FILE_PATH = "/log-filter";
const CONFIG_FILE_NAME = "slack-error-reporting.json";

type ILogsQueryParams = {
  fields?: string[];
  filter?: string;
  limit?: number;
  timeOffset?: number;
  timeOffsetEnd?: number;
  timeOffsetStart?: number;
};

type ITemplateParams = {
  env: string;
  logGroup: string;
  logTimestamp: number;
  region: string;
  requestid: string;
};

export type IHookConfig = {
  hook: string | string[];
  name: string;
  autoCreateJira?: boolean;
  color?: string;
  condition?: TCondition;
  filters?: TFilter[];
  linkTemplate?: string;
  logsQueryParams?: ILogsQueryParams;
  projection?: ISlackProjection;
  status?: number;
};

export type ISlackProjection = Record<string, string>;

export type ISlackConfig = {
  hooks: IHookConfig[];
};

const isEnabled = process.env.CID_SLACK_ENABLED === "true";

type Field = { short: boolean; title: string; value: string };

export class SlackReporter {
  private static reporterConfig: ISlackConfig;
  private static processedRequests: string[] = [];

  private static defaultProjection: ISlackProjection = {
    Service: "service",
    Time: "logTime",
    User: "userid",
    RequestID: "requestid",
    LogBody: "logBody",
  };

  private static async getConfig(ctx: IContext): Promise<ISlackConfig> {
    if (!SlackReporter.reporterConfig) {
      const config = loadConfig(ctx.env);
      const dir = config.buckets?.config + CONFIG_FILE_PATH;
      const s3 = new S3UtilsV2(ctx);

      try {
        SlackReporter.setReporterConfig(await s3.readJSONFile(dir, CONFIG_FILE_NAME));
      } catch (error) {
        ctx.logger.error("Error occurred while reading" + CONFIG_FILE_NAME, { error });
      }
    }

    return SlackReporter.reporterConfig;
  }

  // Extracted out for dependency injection
  public static setReporterConfig(config: ISlackConfig) {
    SlackReporter.reporterConfig = config;
  }

  private static generateTemplate(hook: any, data: any, projection: ISlackProjection) {
    const text = hook.name
      .replace("{{status}}", data.status || "0")
      .replace("{{service}}", data.service || "Unknown Service");

    const template: { data: Field[]; text: string } = {
      text: `:scream: ${text}`,
      data: [],
    };

    for (const title in projection) {
      const path = projection[title] ?? "";
      const value = _.get(data, path, "unknown");

      template.data.push({ title, value, short: value.length < 35 });
    }

    return template;
  }

  private static async sendReport(ctx: IContext, event): Promise<void> {
    const { region } = ctx.config;

    const { service, logTime, requestid, status, toHook, logGroup, meta } = event;

    for (const hook of toHook) {
      const eventId = `${hook.name}::${requestid || "no-request-id"}::${logGroup}`;
      const projection = hook.projection || SlackReporter.defaultProjection;

      if (!SlackReporter.processedRequests.includes(eventId)) {
        SlackReporter.processedRequests.push(eventId);

        const message: {
          attachments: { color: string; fallback: string; fields: Field[]; text: string }[];
          icon_emoji: string;
          username: string;
        } = {
          username: "AWS Error Reporter",
          icon_emoji: ":scream:",
          attachments: [],
        };

        const text = hook.name
          .replace("{{status}}", status || "0")
          .replace("{{service}}", service || "Unknown Service");

        const template = SlackReporter.generateTemplate(hook, event, projection);

        if (meta) {
          // omit jobMetrics, requestIDs and response objects before adding content of meta to slack notification
          meta.jobMetrics = null;
          meta.requestIDs = null;
          meta.response = null;
          delete meta.jobMetrics;
          delete meta.requestIDs;
          delete meta.response;

          for (const name in meta) {
            if (name in meta) {
              const value =
                typeof meta[name] === "object" ? JSON.stringify(meta[name], null, " ") : meta[name];
              const short = value.toString().length < 25;
              template.data.push({ title: `Meta.${name}`, value, short });
            }
          }
        }

        if (meta?.message) {
          const { message: msg, messageCode = "" } = meta;
          template.data.push({
            title: "Message",
            value: `${msg}. ${messageCode}`,
            short: false,
          });
        }

        const logTimestamp = new Date(logTime).getTime();

        const templateParams: ITemplateParams = {
          region,
          logTimestamp,
          logGroup,
          requestid,
          env: ctx.env,
        };
        const link = SlackReporter.getLinkTemplate(hook, templateParams);
        const details = `(<${link}|Details>)`;

        let messageText = `${template.text} ${details}`;

        if (hook.autoCreateJira) {
          try {
            const summary = `${text} at ${logTime}`;

            let description = template.data
              .map((field) => {
                const v =
                  field.value.length > 255 ? `${field.value.slice(0, 255)}...` : field.value;
                return `*${field.title}*: ${v}`;
              })
              .join("\r\n");

            description += `\r\n*Details*: ${link}`;

            const issueUrl = await Jira.createIssue(ctx, summary, description);

            messageText += ` (<${issueUrl}|Jira>)`;
          } catch (error) {
            ctx.logger.error("Error occurred while creating jira", error);
          }
        }

        message.attachments.push({
          color: hook.color || "#87000a",
          fallback: template.text,
          text: messageText,
          fields: template.data,
        });

        await getHttpClient(ctx).post(hook.url, message);
      }
    }

    return;
  }

  private static formatEvent(event): any {
    const allowedProps = ["requestid", "logBody", "userid"];
    const { logGroup, service, logTime } = event;
    const [serviceFromLogGroup] = logGroup.replace("/aws/lambda/", "").split("-v3-0");
    const result: any = {
      ...event,
      logTime: logTime || new Date().toISOString(),
      logGroup,
      status: SlackReporter.getStatus(event),
      service: service || serviceFromLogGroup,
    };

    for (const prop of allowedProps) {
      result[prop] = event[prop] || "unknown";
    }

    return result;
  }

  private static getStatus(event): number {
    let status = 0;

    if (event.logBody?.includes("METRIC: API")) {
      const parts = event.logBody.split("/v3.")[1].split(" ");
      status = Number.parseInt(parts[1]) || 0;
    }

    return status;
  }

  static compareItems(first: any, operator: string, second: any): boolean {
    // only strings support indexOf
    if (
      ["like", "!like", "in", "!in"].includes(operator) &&
      (!first || !_.isFunction(first.indexOf))
    )
      return false;

    switch (operator) {
      case "like":
        return first && second && first.includes(second);
      case "!like":
        return second && !first?.includes(second);
      case "in":
        return first && second?.includes(first);
      case "!in":
        return second && !second.includes(first);
      case ">":
        return first > second;
      case ">=":
        return first >= second;
      case "<":
        return first < second;
      case "<=":
        return first <= second;
      case "!=":
        return first !== second;
      default:
        return first === second;
    }
  }

  static parseEvent(event: any): any {
    let parsedEvent;

    try {
      parsedEvent = JSON.parse(event.message);
      if (typeof parsedEvent.log_processed === "object") {
        parsedEvent = { ...parsedEvent, ...parsedEvent.log_processed };
      }
    } catch {
      parsedEvent = { logBody: event.message };
    }

    return typeof parsedEvent === "object" ? parsedEvent : { logBody: parsedEvent };
  }

  private static mapEvent(config: ISlackConfig, rawEvent: any, logGroup: string): any {
    const event: any = SlackReporter.parseEvent(rawEvent);
    event.logGroup = logGroup;
    event.toHook = [];
    for (const hookConfig of config.hooks) {
      const {
        color,
        hook,
        name,
        linkTemplate,
        logsQueryParams,
        autoCreateJira,
        projection,
        status: hookConfigStatus,
        filters,
      } = hookConfig;
      const condition = hookConfig.condition?.toLowerCase() || "or";

      const hookUrls = _.isString(hook) ? [hook] : hook;

      let pass = 0;
      let fail = 0;

      if (hookConfigStatus) {
        const status = SlackReporter.getStatus(event);
        if (status >= hookConfigStatus) {
          pass++;
        } else {
          fail++;
        }
      }

      if (filters?.length) {
        filters.forEach((filter) => {
          const { key, value, operator } = filter;

          if (SlackReporter.compareItems(_.get(event, key), operator, value)) {
            pass++;
          } else {
            fail++;
          }
        });
      }

      if (condition === "and" && fail === 0 && pass > 0) {
        for (const url of hookUrls) {
          event.toHook.push({
            url,
            color,
            name,
            linkTemplate,
            logsQueryParams,
            autoCreateJira,
            projection,
          });
        }
      } else if (condition === "or" && pass > 0) {
        for (const url of hookUrls) {
          event.toHook.push({
            url,
            color,
            name,
            linkTemplate,
            logsQueryParams,
            autoCreateJira,
            projection,
          });
        }
      }
    }

    return event;
  }

  private static filterEvent(event: any): boolean {
    return event.toHook?.length;
  }

  static async processEvent(ctx: IContext, parsed): Promise<void> {
    if (!isEnabled) {
      return;
    }

    SlackReporter.processedRequests = [];
    const { logEvents } = parsed;
    const { logGroup } = parsed;

    if (!logEvents?.length) {
      return;
    }

    const config: ISlackConfig = await SlackReporter.getConfig(ctx);

    if (!config) {
      return;
    }

    const events = logEvents
      .map((event) => SlackReporter.mapEvent(config, event, logGroup))
      .filter((event) => SlackReporter.filterEvent(event));

    for (const event of events) {
      const log = SlackReporter.formatEvent(event);
      await SlackReporter.sendReport(ctx, log);
    }
  }

  private static cwEscape(string: string) {
    return encodeURIComponent(string)
      .replace(/%/g, "*")
      .replace(/\(/g, "*28")
      .replace(/\)/g, "*29")
      .replace(/@/g, "*40");
  }

  private static getLinkTemplate(hook, queryParams: ITemplateParams) {
    const { region, logTimestamp, logGroup, requestid, env } = queryParams;

    if (hook.logsQueryParams) {
      const { fields, filter, timeOffset, timeOffsetStart, timeOffsetEnd } = hook.logsQueryParams;
      const defaultFields = [
        "@timestamp",
        "alias as slot",
        "service",
        "logLevel",
        "coalesce(logBody, @message) as message",
      ];
      const escapedFields = (fields?.length ? fields : defaultFields)
        .map((field) => SlackReporter.cwEscape(field))
        .join("*2c*20");
      const escapedFilter = filter
        ? SlackReporter.cwEscape(filter.replace(/{{requestId}}/g, requestid))
        : `*40message*20like*20*27${requestid}*27`;
      const limit = hook.logsQueryParams.limit || 999;

      const startMS = logTimestamp - 1000 * (timeOffsetStart || timeOffset || 60);
      const endMS = logTimestamp + 1000 * (timeOffsetEnd || timeOffset || 60);
      const start = new Date(startMS).toISOString().replace(/:/g, "*3a");
      const end = new Date(endMS).toISOString().replace(/:/g, "*3a");

      return (
        `https://${region}.console.aws.amazon.com/cloudwatch/` +
        `home?region=${region}#logsV2:logs-insights$3FqueryDetail$3D$257E$2528` +
        `end$257E$2527${end}$257Estart$257E$2527${start}$257EtimeType$257E$2527` +
        `ABSOLUTE$257Etz$257E$2527UTC$257EeditorString$257E$2527fields*20${escapedFields}` +
        `*0a*7c*20filter*20${escapedFilter}*0a*7c*20sort*20*40timestamp*20desc*0a*7c*20limit` +
        `*20${limit}$257EisLiveTail$257Efalse$257Esource$257E$2528$257E$2527${logGroup}$2529$2529"`
      );
    }

    if (hook.linkTemplate) {
      const startMS = logTimestamp - 1000 * 60;
      const endMS = logTimestamp + 1000 * 60;
      const start = new Date(startMS).toISOString().replace(/:/g, "*3a");
      const end = new Date(endMS).toISOString().replace(/:/g, "*3a");

      return hook.linkTemplate
        .replace(/{{env}}/g, env)
        .replace(/{{region}}/g, region)
        .replace(/{{start}}/g, start)
        .replace(/{{end}}/g, end)
        .replace(/{{logGroup}}/g, logGroup)
        .replace(/{{requestId}}/g, requestid);
    }

    return "";
  }
}
