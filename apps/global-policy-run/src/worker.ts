import type { SQS } from "aws-sdk";
import { v4 } from "uuid";

import { Organizations } from "@core/center-sdk";
import { arrayToChunks, type IContext } from "@core/common";
import type { SQSSeeker } from "@core/sqs";

import { GlobalPolicyRun } from "./jobs/globalPolicyRun";
import {
  GlobalPolicyRunJobValidator,
  ScheduledJobType,
  type GlobalPolicyRunJobOptions,
  type WorkerOptions,
} from "./types";
import { getServiceUser } from "./utils";

export class Worker {
  private readonly queue: SQS;
  private readonly queueURL: string;
  private readonly maxConcurrency: number;

  ctx: IContext;

  constructor({ ctx, queue, queueURL, maxConcurrency }: WorkerOptions) {
    this.ctx = ctx;
    this.queue = queue;
    this.queueURL = queueURL;
    this.maxConcurrency = maxConcurrency;
  }

  // QueueSucker calls this
  async processMessage(queueSucker: SQSSeeker, queueMessage: SQS.Message): Promise<void> {
    try {
      const requestID = v4();
      this.ctx.logger.set({ requestid: requestID });
      this.ctx.requestID = requestID;
      this.ctx.user = getServiceUser();

      this.ctx.logger.info("Scheduled job arriving from queue", queueMessage);

      this.ctx.alias = queueMessage.MessageAttributes?.slot?.StringValue || "stable";

      const message = await this.validate(queueMessage);
      if (!message.orgs || message.orgs.length === 0) {
        await this.splitJobByOrgs("all", message);
        this.remove(queueSucker, queueMessage);

        return;
      }

      if (message.orgs.length > 1) {
        await this.splitJobByOrgs(message.orgs, message);
        this.remove(queueSucker, queueMessage);

        return;
      }

      switch (message.type) {
        case ScheduledJobType.globalPolicyRun: {
          await GlobalPolicyRun.invoke(this.ctx, message, this.maxConcurrency);
          break;
        }
        default: {
          throw new Error(`Rejecting unknown job type: ${JSON.stringify(message.type)}`);
        }
      }

      this.remove(queueSucker, queueMessage);
    } catch (error) {
      this.ctx.logger.warn("Letting message visibility timeout expire to allow retry", { error });
    }
  }

  remove(queueSucker: SQSSeeker, queueMessage: SQS.Message): void {
    try {
      queueSucker.removeFromQueue(queueMessage);
    } catch (error) {
      this.ctx.logger.error("QueueSucker remove error: ", { error });
      throw error;
    }
  }

  async validate(queueMessage: SQS.Message): Promise<GlobalPolicyRunJobOptions> {
    try {
      if (!queueMessage.Body) {
        throw new Error("No body in queue message");
      }

      const message: GlobalPolicyRunJobOptions = JSON.parse(queueMessage.Body);

      const validator = new GlobalPolicyRunJobValidator();

      await validator.validate(message);

      return message;
    } catch (error) {
      // @ts-expect-error TS2339
      this.ctx.logger.error("Error parsing queued job: ", { error: error?.errorMessage || error });
      throw error;
    }
  }

  private async splitJobByOrgs(
    orgIDs: "all" | string[],
    options: GlobalPolicyRunJobOptions,
  ): Promise<void> {
    let orgIDsToProcess: Set<string>;

    if (orgIDs === "all") {
      const allOrgIDs = (await Organizations.getOrganizationsPrivate(this.ctx, {
        limit: -1,
        returnOnlyIDs: true,
        status: "active",
      })) as string[];

      orgIDsToProcess = new Set(allOrgIDs);
    } else {
      orgIDsToProcess = new Set(orgIDs);
    }

    this.ctx.logger.info(
      `Splitting job by orgs. Amount of new messages to be sent: ${orgIDsToProcess.size}`,
    );

    const chunks = arrayToChunks([...orgIDsToProcess], 10);
    for (const chunk of chunks) {
      await this.queue
        .sendMessageBatch({
          QueueUrl: this.queueURL,
          Entries: chunk.map((orgID) => ({
            Id: v4(),
            MessageBody: JSON.stringify({ ...options, orgs: [orgID] }),
          })),
        })
        .promise();
    }
  }
}
