import { Utils, type IContext, type Lambda } from "@core/common";
import { getDBClient } from "@core/dynamodb";

import { JobUtils } from "../jobUtils";
import {
  BulkJobScope,
  BulkOperationStatus,
  JobStatus,
  type HandleSNSMessageInput,
  type IBulkJobHandler,
  type IJobRecord,
  type ISNSEventHandler,
} from "../types";

enum BulkOperationType {
  approveExpenses = "approveExpenses",
  archiveExpenses = "archiveExpenses",
}

type MarkExpenseInput = {
  eventType: string;
  jobID: string;
  operation: any;
};

export class ExpenseStatusChangeJobHandler implements IBulkJobHandler, ISNSEventHandler {
  private operationType: BulkOperationType;
  private statusToFilterBy = "";
  private statusToSet = "";

  constructor(operationType: BulkOperationType) {
    this.operationType = operationType;
    switch (operationType) {
      case BulkOperationType.approveExpenses: {
        this.statusToFilterBy = "submitted";
        this.statusToSet = "approved";
        break;
      }
      case BulkOperationType.archiveExpenses: {
        this.statusToFilterBy = "approved,rejected";
        this.statusToSet = "readyToPost";
        break;
      }
    }
  }

  service = "expenses-v3-0";
  method = "PUT";
  url = "/v3.0/{expenseID}/status";
  jobScope = BulkJobScope.org;
  maxConcurrentOperations = 1;
  operationTimeout = 30000; // 30 seconds
  snsTopics = ["eventbus-expense-lock", "eventbus-expense-approve"];

  async handleSNSMessage(
    ctx: IContext,
    { snsMessage, message }: HandleSNSMessageInput,
  ): Promise<void> {
    ctx.logger.verbose(
      "Expense lock(archive)/approve(review) EventBus event arrived, determining if the expense is one of ours",
      { snsMessage },
    );
    const eventType: string = message.eventType.toLowerCase();
    const expenseID: string = message.data.ID;

    const jobRecord = await this.getActiveJobByExpenseID(expenseID, ctx);
    if (!jobRecord) {
      ctx.logger.warn("Job corresponding to received expenseStatusChange SNS event doesn't exist", {
        expenseID,
        snsMessage,
      });
      return;
    }

    const operation = jobRecord.data.operations.find((op) => op.ID === expenseID);
    if (!operation) {
      ctx.logger.warn(
        "Operation corresponding to received expenseStatusChange SNS event doesn't exist",
        {
          expenseID,
          jobRecord,
          snsMessage,
        },
      );
      return;
    }

    // @ts-expect-error TS2345
    await JobUtils.switchUserContext(jobRecord.requestedByUser, ctx);

    // Ignoring expense event if we already processed it
    if (operation.status !== BulkOperationStatus.active) {
      ctx.logger.warn(`Expense with ID: ${expenseID} already marked, no need to mark it.`);
      return;
    }

    await this.markExpense(ctx, {
      jobID: jobRecord.key,
      operation,
      eventType,
    });
  }

  async getDefaultOperations(ctx: IContext): Promise<any[]> {
    const request = Utils.getLambdaServiceRequest("expenses", 3, 0, "GET", "/v3.0", ctx);
    request.queryParams = { status: this.statusToFilterBy, limit: -1 };
    const { items: expensesToProcess } = await request.send();
    return expensesToProcess.map((x) => x.ID);
  }

  getOperationID(operationData: any) {
    return operationData;
  }

  prepareRequest(request: Lambda.ILambdaServiceRequest, operationData: any) {
    request.pathParams = { expenseID: operationData };
    request.body = { status: this.statusToSet };
  }

  private async markExpense(ctx: IContext, { jobID, operation, eventType }: MarkExpenseInput) {
    const success =
      (this.operationType === BulkOperationType.archiveExpenses && eventType === "lock") ||
      (this.operationType === BulkOperationType.approveExpenses && eventType === "approve");
    operation.status = success ? BulkOperationStatus.completed : BulkOperationStatus.failed;

    const change = {
      ID: jobID,
      data: {
        operations: [
          {
            ID: operation.ID,
            status: operation.status,
          },
        ],
      },
    };

    await JobUtils.updateJobWithRetry(ctx, {
      jobID,
      change,
    });
  }

  private async getActiveJobByExpenseID(expenseID: string, ctx: IContext) {
    const allActiveJobs: IJobRecord[] = await getDBClient(ctx).read("Jobs", {
      indexName: "status-index",
      key: {
        status: JobStatus.active,
      },
    });

    const matchingJobs = allActiveJobs.filter(
      (job) => !job.isDeleted && (job.subType as BulkOperationType) === this.operationType,
    );
    const jobRecord = matchingJobs.find((job) =>
      (job.data.operations || []).find((op) => op.ID === expenseID),
    );
    return jobRecord;
  }
}

export default {
  [BulkOperationType.approveExpenses]: new ExpenseStatusChangeJobHandler(
    BulkOperationType.approveExpenses,
  ),
  [BulkOperationType.archiveExpenses]: new ExpenseStatusChangeJobHandler(
    BulkOperationType.archiveExpenses,
  ),
};
