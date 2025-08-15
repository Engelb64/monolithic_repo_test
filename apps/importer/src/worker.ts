import type { SQS } from "aws-sdk";
import cuid from "cuid";
import _ from "lodash";
import { v4 as uuidv4 } from "uuid";

import type { IContext } from "@core/common";

import { ImportUsers } from "./jobs/importUsers";
import {
  ImportJobValidator,
  ScheduledJobType,
  type IImportJob,
  type IScheduledJob,
} from "./validators";

export class Worker {
  ctx: IContext;
  constructor(ctx: IContext) {
    this.ctx = ctx;
  }

  // QueueSucker calls this
  async processMessage(queueSucker, queueMessage: SQS.Message) {
    this.ctx.logger.info("processMessage start!!!!");
    try {
      const requestID = uuidv4();
      this.ctx.logger.set({ requestid: requestID });
      this.ctx.requestID = requestID;

      this.ctx.logger.info("scheduled job arriving from queue", queueMessage);

      this.ctx.alias = queueMessage.MessageAttributes?.slot?.StringValue || "stable";

      const msg: IScheduledJob = await this.validate(queueMessage);

      this.ctx.user.orgID = msg.orgID;

      this.ctx.logger.info(
        `Scheduled job received task ${msg.type} with ID ${msg.ID} and jobID ${
          // @ts-expect-error TS2345
          JSON.parse(queueMessage.Body).key
        }`,
      );
      switch (msg.type) {
        // case importUsers
        // case importListItems, etc.
        case ScheduledJobType.importUsers: {
          await this.remove(queueSucker, queueMessage);
          await ImportUsers.invoke(this.ctx, msg as IImportJob);
          break;
        }
        default: {
          throw new Error("rejecting unknown job type: " + msg.type);
        }
      }
    } catch (err) {
      this.ctx.logger.warn("letting message visibility timeout expire to allow retry", err);
    }
  }

  async remove(queueSucker, queueMessage) {
    try {
      await queueSucker.removeFromQueue(queueMessage);
    } catch (err) {
      this.ctx.logger.error("queueSucker remove error: ", err);
      throw err;
    }
  }

  async validate(queueMessage): Promise<IScheduledJob> {
    try {
      const msg: IScheduledJob = JSON.parse(queueMessage.Body);

      const validator = new ImportJobValidator();

      await validator.validate(msg);

      if (_.isEmpty(msg.requestID)) {
        // need a request ID for logging
        msg.requestID = msg.requestID || uuidv4();
      }

      msg.ID = msg.ID || cuid();
      return msg;
    } catch (err) {
      // @ts-expect-error TS2339
      this.ctx.logger.error("error parsing queued job: ", err?.errorMessage || err);
      // @ts-expect-error TS2345
      throw new Error(err);
    }
  }
}
