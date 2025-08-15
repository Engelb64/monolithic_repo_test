import type { IExpense, ReimbursementStatusType } from "@core/center-sdk";
import { ApiResponse, Utils, type IContext } from "@core/common";
import { isRetryableError, type IDBEventItem } from "@core/dynamodb";
import { isRetryableMongoError } from "@core/mongo";

import { Expenses } from "./Expenses";
import { RepositoryProvider } from "./repository/RepositoryProvider";

export class ReimbursementEventHandler {
  private static _instance: ReimbursementEventHandler;

  public static getInstance(): ReimbursementEventHandler {
    if (!ReimbursementEventHandler._instance) {
      ReimbursementEventHandler._instance = new ReimbursementEventHandler();
    }

    return ReimbursementEventHandler._instance;
  }

  public async onStatusEvent(ctx: IContext, event: IDBEventItem): Promise<void> {
    if (event.entityType != "reimbursement") {
      // HTTP 720 https://github.com/joho/7XX-rfc
      // Seriously, this shouldn't happen. It means someone broke something in API.onReceiveEventBusEvent
      ctx.logger.error(
        `Someone passed a(n) ${event.entityType}.${event.eventType} event to ReimbursementStatusHandler. Go fix the code.`,
      );
      return;
    }
    // orgID should already be set in ctx, but check again just in case something is off.
    const orgID = event.key;
    if (ctx.user.orgID != orgID) {
      ctx.logger.error("mismatched orgID passed to onStatusEvent from onReceiveEventBusEvent", {
        eventOrgID: orgID,
        ctxOrgID: ctx.user.orgID,
      });
      ctx.user.orgID = orgID;
    }

    await Utils.retry(
      async () => {
        const statusMap: Record<string, ReimbursementStatusType> = {
          paid: "Paid - Direct",
          failed: "Payment Error",
          pending: "Pending Payment",
          cancelled: "Payment Cancelled",
        };
        const expense = await Expenses.getByID(ctx, {
          orgID,
          expenseID: event.data.expenseID,
        });
        if (!expense) {
          ctx.logger.error(`onStatusEvent could not find expense for id ${event.data.expenseID}`);
          throw ApiResponse.notFound();
        }
        if (!expense.fields) expense.fields = {};
        if (!expense.fields.reimbursement) expense.fields.reimbursement = {} as any;
        const data = expense.fields.reimbursement!;
        const { status, timestamp, expenseID } = event.data;

        if (status === "paid") {
          data.paymentDateTime = timestamp;
        }

        data.status = statusMap[status] || status;

        const { error } = event.data;
        if (error) {
          data.errorMessage = `${error.code}:${error.description}:${error.explanation || ""}`;
        }
        const noopEvent: IDBEventItem = {
          key: event.key,
          timeStamp: new Date().toISOString(),
          eventType: "noop",
          data: {
            ID: expenseID,
          },
        };
        await RepositoryProvider.getInstance(ctx).writeEventsAndSnapshots({
          events: [noopEvent],
          snapshots: [expense],
        });
      },
      (ex) => isRetryableError(ex) || isRetryableMongoError(ex),
    );
  }
}
