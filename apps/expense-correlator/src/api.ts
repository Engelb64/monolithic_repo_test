import type { SQSRecord } from "aws-lambda";
import _ from "lodash";

import type { IExpenseSummary } from "@core/center-sdk";
import { ApiResponse, CIDError, type IContext, type Types } from "@core/common";
import { Trace } from "@core/logger";
import { LambdaApi } from "@core/service";

import packageJSON from "../package.json";
import { EventStore } from "./EventStore";
import { ExpenseMatcher } from "./ExpenseMatcher";

export class API extends LambdaApi {
  constructor(dependencies: Types.IDependencies) {
    super(packageJSON, dependencies);
  }

  async onQueuedMessageEvent(record: SQSRecord, ctx: IContext) {
    const messageID = record.messageId;
    if (messageID) {
      ctx.logger.set("requestid", messageID);
    }
    ctx.requestID = messageID;
    const envelopeBody = record.body;
    const eventSourceARN = _.get(record, "eventSourceARN", "");
    if (eventSourceARN.includes("level2-data-processor.fifo")) {
      // SQS messages require the body to be encoded as a string. In our case, that's JSON.
      const envelope: any = _.isString(envelopeBody) ? JSON.parse(envelopeBody) : envelopeBody;

      ctx.logger.info(`SQS message received from cid-${ctx.env}-level2-data-processor.fifo'`, {
        messageID,
        envelope,
      });

      const orgID = envelope.body?.orgID;
      if (!orgID) {
        ctx.logger.error(`No orgID found in envelope body`, {
          messageID,
        });
        return ApiResponse.notFound();
      }

      let expenses: IExpenseSummary[];
      try {
        expenses = await ExpenseMatcher.match(ctx, envelope.body);
        if (expenses?.length > 0) {
          ctx.logger.verbose("Found matching expense(s) for level2 data", { messageID, expenses });
        } else {
          ctx.logger.error("Failed to identify expense(s) for level2 data", { messageID });
          return ApiResponse.notFound();
        }
      } catch (error) {
        error = CIDError.exposeErrorProperties(error, true); // expose the full stack for debugging
        Trace.exception(error, { extra: { messageID } });
        ctx.logger.error("Error matching expense(s) for level2 data", {
          messageID,
          error,
        });
        return ApiResponse.serverError(error);
      }

      for (const expenseSummary of expenses) {
        const logExtras = {
          messageID,
          approvalCode: expenseSummary.approvalCode,
          controlNumber: expenseSummary.controlNumber,
          idMatchNumber: expenseSummary.idMatchNumber,
          orgID: expenseSummary.orgID,
          expenseID: expenseSummary.ID,
        };
        if (expenseSummary.orgID !== orgID) {
          // HTTP 720 - Unpossible https://github.com/joho/7XX-rfc
          // Don't change the org we submit to, but we want to log this.
          ctx.logger.error("expenseMatcher: orgID mismatch", { ...logExtras, eventOrgID: orgID });
          Trace.exception(new CIDError("expenseMatcher: orgID mismatch"), {
            extra: { ...logExtras, eventOrgID: orgID },
          });
        }
        try {
          // Eventual formed topic: "eventbus-expense-level2datamatched";
          await EventStore.writeEvent(orgID, "level2datamatched", expenseSummary, ctx);
          await ExpenseMatcher.sendToReceiptDataProcessor({ ctx, expenseSummary });
        } catch (error) {
          error = CIDError.exposeErrorProperties(error, true); // expose the full stack for debugging
          Trace.exception(error, {
            extra: logExtras,
          });
          ctx.logger.error(`Failed to write level2datamatched event`, {
            ...logExtras,
            error,
          });
          return ApiResponse.serverError(error);
        }
      }

      return ApiResponse.noContent();
    } else {
      ctx.logger.error(`Unknown queue source`, { record });
      return ApiResponse.notFound();
    }
  }
}
