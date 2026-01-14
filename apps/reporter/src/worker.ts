import type { SQS } from "aws-sdk";
import cuid from "cuid";
import * as uuid from "uuid";

import { CIDError, type IContext } from "@core/common";
import type { SQSSeeker } from "@core/sqs";

import { ChangeReportJob } from "./changeReportJob";
import { ExportJob } from "./exportJob";
import {
  ScheduledJobType,
  ScheduledJobValidator,
  type IChangeReportJob,
  type IScheduledJob,
} from "./validators";

export class Worker {
  ctx: IContext;

  constructor(ctx: IContext) {
    this.ctx = ctx;
  }

  // QueueSucker calls this
  async processMessage(queueSucker: SQSSeeker, queueMessage: SQS.Message) {
    try {
      const requestID = uuid.v4();
      this.ctx.logger.set({ requestid: requestID });
      this.ctx.requestID = requestID;
      this.ctx.logger.verbose("scheduled job arriving from queue", queueMessage);

      this.ctx.alias = queueMessage.MessageAttributes?.slot?.StringValue || "stable";

      const msg: IScheduledJob = await this.validate(queueMessage);
      this.ctx.user.orgID = msg.orgID;
      this.ctx.logger.info(`Scheduled job received task ${msg.type} with jobID ${msg.ID}`);
      switch (msg.type) {
        case ScheduledJobType.insights:
        case ScheduledJobType.exports: {
          await ExportJob.invoke(this.ctx, msg);
          break;
        }
        case ScheduledJobType.changeReports: {
          await ChangeReportJob.invoke(this.ctx, msg as IChangeReportJob);
          break;
        }
        default: {
          throw new Error("rejecting unknown job type: " + msg.type);
        }
      }
    } catch (error) {
      this.ctx.logger.error("Process message error:", {
        error: CIDError.exposeErrorProperties(error),
      });
      throw error;
    } finally {
      this.remove(this.ctx, queueSucker, queueMessage);
    }
  }

  remove(ctx: IContext, queueSucker: SQSSeeker, queueMessage: SQS.Message) {
    try {
      queueSucker.removeFromQueue(queueMessage);
    } catch (error) {
      ctx.logger.error("queueSucker remove error: ", {
        error: CIDError.exposeErrorProperties(error),
      });
      throw error;
    }
  }

  async validate(queueMessage): Promise<IScheduledJob> {
    try {
      const msg: IScheduledJob = JSON.parse(queueMessage.Body);

      const validator = new ScheduledJobValidator();

      await validator.validate(msg);

      if (!msg.requestID) {
        // need a request ID for logging
        msg.requestID = msg.requestID || uuid.v4();
      }

      msg.ID = msg.ID || cuid();
      return msg;
    } catch (err) {
      // @ts-expect-error TS2339
      this.ctx.logger.error("error parsing queued job: " + err?.errorMessage, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }
}
