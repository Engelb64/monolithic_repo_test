import type * as AWS from "aws-sdk";

import type { IContext } from "@core/common";
import type { IDBEventItem } from "@core/dynamodb";

import packageJSON from "../package.json";
import { DynamoStreamAPI } from "./dynamo-stream";

const environment = process.env.TSID_ENVIRONMENT;

export class DynamoStreamClient extends DynamoStreamAPI {
  private dependencies: any;

  constructor(dependencies) {
    super(packageJSON, "EventStore_" + environment);
    this.dependencies = dependencies;
  }

  private async publish({
    sns,
    ctx,
    topicName,
    record,
  }: {
    ctx: IContext;
    record: IDBEventItem;
    sns: AWS.SNS;
    topicName: string;
  }): Promise<void> {
    const params = {
      TopicArn: `arn:aws:sns:${ctx.config?.region}:${ctx.accountID}:${topicName}`,
      Message: JSON.stringify(record),
      MessageAttributes: {
        slot: {
          DataType: "String",
          StringValue: record.alias || "stable",
        },
      },
    };

    try {
      await sns.publish(params).promise();
      ctx.logger.verbose(
        `Event ${record.entityType}-${record.eventType} published to ${params.TopicArn}.`,
      );
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.statusCode !== 404) {
        ctx.logger.error(
          `Failed to publish event ${record.entityType}-${record.eventType} to ${params.TopicArn}.`,
          { error: err, record },
        );
        // @ts-expect-error TS2769
        throw new Error(err);
      }
    }
  }

  private async createTopic(sns: AWS.SNS, topicName: string) {
    const params = { Name: topicName };
    await sns.createTopic(params).promise();
  }

  async handleKeyGroup(ctx: IContext, key: string, records: any) {
    //Inject the dependencies here. The base class is doesn't accept them and I'm too lazy to refactor it.
    ctx.params = this.dependencies;
    ctx.logger.verbose("Dynamo stream events", { records });
    // @ts-expect-error TS18048
    const sns: AWS.SNS = new ctx.params.SNS({ region: ctx.config.region });

    for (const record of records) {
      if (record.skip) {
        ctx.logger.verbose(
          `Event will not be published to SNS: ${record.entityType}-${record.eventType}`,
        );
        return;
      }

      if (!record.entityType) {
        ctx.logger.error("Event is missing entityType. It will not be published to SNS.");
        return;
      }

      if (!record.eventType) {
        ctx.logger.error("Event is missing eventType. It will not be published to SNS.");
        return;
      }

      const topicName = `eventbus-${record.entityType.toLowerCase()}-${record.eventType.toLowerCase()}-${environment}`;

      try {
        await this.publish({
          sns,
          ctx,
          topicName,
          record,
        });
      } catch (error) {
        // @ts-expect-error TS18046
        if (error.statusCode === 404) {
          try {
            await this.createTopic(sns, topicName);
            await this.publish({
              sns,
              ctx,
              topicName,
              record,
            });
          } catch (err) {
            ctx.logger.error(
              `Failed to create topic for event ${topicName}. Check your IAM permissions.`,
              { error: err },
            );
            return err;
          }
        }
      }
    }
  }
}
