import _ from "lodash";

import type { IExpense } from "@core/center-sdk";
import { Utils, type Api, type IContext } from "@core/common";
import { ApiResponse, Validators } from "@core/service";

import { JobUtils } from "../jobUtils";
import {
  JobStatus,
  jobTypeMap,
  ScheduledJobType,
  type HandleSNSMessageInput,
  type IJobRecord,
} from "../types";

const swagger = require("../swagger.json");

type IRequest = Api.IRequest;

export enum BulkOperationType {
  approveAll = "approveAll",
  archiveAll = "archiveAll",
  approveSelected = "approveSelected",
  archiveSelected = "archiveSelected",
}

export enum IndividualObjectState {
  pending = "pending",
  completed = "completed",
  failed = "failed",
}

type MarkExpenseInput = {
  eventType: string;
  expenseID: string;
  jobRecord: IJobRecord;
};

// Deprecated - use generic bulk jobs with approveExpense/archiveExpense operation type
export class ExpensesStatusChange {
  static snsTopics: string[] = ["eventbus-expense-lock", "eventbus-expense-approve"];

  static async handleSNSMessage(
    ctx: IContext,
    { snsMessage, message }: HandleSNSMessageInput,
  ): Promise<void> {
    ctx.logger.verbose(
      "Expense lock(archive)/approve(review) EventBus event arrived, determining if the expense is one of ours",
      { snsMessage },
    );
    const {
      eventType,
      data: { ID: expenseID },
      key: orgID,
    } = message;

    const jobRecord: IJobRecord = await ExpensesStatusChange.getActiveJobByExpenseID(
      orgID,
      expenseID,
      ctx,
    );
    if (!jobRecord) {
      ctx.logger.warn("Job corresponding to received bulkOperation SNS event doesn't exist", {
        expenseID,
        snsMessage,
      });
      return;
    }

    // @ts-expect-error TS2345
    await JobUtils.switchUserContext(jobRecord.requestedByUser, ctx);

    ctx.logger.verbose("Found job belonging to this expense. JobID: ", { key: jobRecord.key });
    await ExpensesStatusChange.markExpense(ctx, {
      expenseID,
      eventType,
      jobRecord,
    });
    await ExpensesStatusChange.processNextExpense(jobRecord, ctx);
  }

  static getStatus(jobRecord: IJobRecord) {
    const stateMap = jobRecord.data.expenseIDs;

    const completedIDs: string[] = [];
    const failedIDs: string[] = [];
    const pendingIDs: string[] = [];
    for (const key in stateMap) {
      if (stateMap[key].state === IndividualObjectState.completed) {
        completedIDs.push(key);
      } else if (stateMap[key].state === IndividualObjectState.failed) {
        failedIDs.push(key);
      } else {
        pendingIDs.push(key);
      }
    }

    return ApiResponse.ok({
      status: jobRecord.status,
      ID: jobRecord.key,
      failedIDs,
      completedIDs,
      pendingIDs,
      operationType: jobTypeMap[jobRecord.subType] || jobRecord.subType,
      dateTime: jobRecord.timeStamp,
    });
  }

  private static async createOperationsStateMap(
    ctx: IContext,
    jobSubType: BulkOperationType,
  ): Promise<any> {
    let statusToFilterBy = "";
    switch (jobSubType) {
      case BulkOperationType.approveAll:
      case BulkOperationType.approveSelected: {
        statusToFilterBy = "submitted";
        break;
      }

      case BulkOperationType.archiveAll:
      case BulkOperationType.archiveSelected: {
        statusToFilterBy = "approved,rejected";
        break;
      }
    }

    const stateMap = {};
    if (
      jobSubType === BulkOperationType.approveAll ||
      jobSubType === BulkOperationType.archiveAll
    ) {
      const expensesToProcess = await ExpensesStatusChange.asyncGetExpenses(statusToFilterBy, ctx);

      _.forEach(expensesToProcess, (expense) => {
        _.set(stateMap, expense.ID, { state: IndividualObjectState.pending });
      });
    } else {
      // Add given IDs processing here
    }
    return stateMap;
  }

  private static async persistAndRunJob(jobRecord: IJobRecord, ctx: IContext): Promise<any> {
    const stateMap = jobRecord.data.expenseIDs;

    const isEmpty = Object.keys(stateMap).length === 0;
    if (isEmpty) {
      ctx.logger.verbose("Bulk operation job has no operations to process");
      jobRecord.status = JobStatus.noOperation;
    }

    await JobUtils.persistJob(jobRecord, ctx);

    if (!isEmpty) {
      await ExpensesStatusChange.processNextExpense(jobRecord, ctx);
      ctx.logger.verbose(`Started bulk ${jobRecord.subType} job for org id = ${jobRecord.orgID}`);
    }
  }

  static async start(request: IRequest, ctx: IContext): Promise<any> {
    const { orgID, ID: userID } = ctx.user;
    const jobSubType: BulkOperationType = request.requestBody?.operationType;

    const errors = Validators.SchemaValidator.validate(
      jobSubType,
      swagger.definitions.StartBulkExpenseStatusChangeJobRequest.properties.operationType.items,
    );
    if (errors.length !== 0) throw ApiResponse.invalidParameter("operationType");

    const existingJobID = await ExpensesStatusChange.getSameTypeJobRunningNowIn(ctx, orgID);
    if (existingJobID) {
      return ApiResponse.ok({ ID: existingJobID });
    }

    const stateMap = await ExpensesStatusChange.createOperationsStateMap(ctx, jobSubType);
    const jobType = ScheduledJobType.bulkOperation;

    const jobRecord: IJobRecord = {
      orgID,
      timeStamp: new Date().toISOString(),
      key: Utils.newID(),
      childJobKey: JobUtils.getTypeChildKey(jobType),
      status: JobStatus.pending,
      type: jobType,
      subType: jobSubType,
      requestedByUser: userID,
      // @ts-expect-error TS2322
      requestID: ctx.requestID,
      isDeleted: false,
      data: {
        expenseIDs: stateMap,
      },
      compositeKey: JobUtils.getCompositeKey(JobStatus.pending, jobType, jobSubType),
    };

    await ExpensesStatusChange.persistAndRunJob(jobRecord, ctx);

    return ApiResponse.ok({ ID: jobRecord.key });
  }

  static async legacyGetStatus(request: IRequest, ctx: IContext): Promise<any> {
    const orgID = _.get(ctx, "user.orgID", null);

    const jobID = _.get(request, "pathParams.jobID")!;

    if (!jobID) throw ApiResponse.invalidParameter("jobID");

    const jobRecord = await JobUtils.getJobByID(ctx, jobID);

    if (!jobRecord || jobRecord.orgID !== orgID) {
      throw ApiResponse.notFound();
    }

    switch (jobRecord.type) {
      case ScheduledJobType.bulkOperation:
        return ExpensesStatusChange.getStatus(jobRecord);
      default:
        throw ApiResponse.notFound();
    }
  }

  private static async markExpense(
    ctx: IContext,
    { expenseID, eventType, jobRecord }: MarkExpenseInput,
  ) {
    const stateMap = jobRecord.data.expenseIDs;

    let currentState: IndividualObjectState = stateMap[expenseID].state;
    ctx.logger.verbose("Job body:", { jobRecord });
    ctx.logger.verbose(`Expense with ID: ${expenseID} currently marked as ${currentState}.`);

    // Ignoring expense event if we already processed it
    if (currentState === IndividualObjectState.pending) {
      let success = false;
      const subType = jobRecord.subType as BulkOperationType;

      switch (eventType) {
        case "lock": {
          if (
            subType === BulkOperationType.archiveAll ||
            subType === BulkOperationType.archiveSelected
          ) {
            success = true;
          }

          break;
        }

        case "approve": {
          if (
            subType === BulkOperationType.approveAll ||
            subType === BulkOperationType.approveSelected
          ) {
            success = true;
          }
          break;
        }
      }

      if (success) {
        ctx.logger.verbose(`Success on bulk updating expense ${expenseID}`);
        currentState = IndividualObjectState.completed;
      } else {
        ctx.logger.error(
          `Error on bulk updating expense ${expenseID}, desired state of the expense doesn't match received event type`,
        );
        currentState = IndividualObjectState.failed;
      }

      stateMap[expenseID].state = currentState;

      ctx.logger.verbose(`Marking expense with ID: ${expenseID} as ${currentState}`);
      await JobUtils.updateJobRecord(ctx, jobRecord);
    } else {
      ctx.logger.warn(`Expense with ID: ${expenseID} already marked, no need to mark it.`);
    }
  }

  private static async processNextExpenseIn(
    jobRecord: IJobRecord,
    ctx: IContext,
  ): Promise<boolean> {
    const stateMap = jobRecord.data.expenseIDs;

    let unprocessedExpenseID = "";

    ctx.logger.verbose("Checking if we need to bulk process more expenses");
    for (const key in stateMap) {
      if (stateMap[key].state === IndividualObjectState.pending) {
        unprocessedExpenseID = key;
      }
    }

    let success = true;
    if (_.isEmpty(unprocessedExpenseID)) {
      // Seems like we've just finished with all the items
      // Marking job as finished
      let jobStatus = JobStatus.complete;

      for (const key in stateMap) {
        if (stateMap[key].state === IndividualObjectState.failed) {
          jobStatus = JobStatus.completeWithWarning;
          break;
        }
      }
      ctx.logger.verbose("Bulk job finished processing all it's expenses");
      jobRecord.status = jobStatus;
      await JobUtils.updateJobRecord(ctx, jobRecord);
    } else {
      // There is still some work to do
      let statusToSet = "";
      const subType = jobRecord.subType as BulkOperationType;
      switch (subType) {
        case BulkOperationType.approveAll:
        case BulkOperationType.approveSelected: {
          statusToSet = "approved";
          break;
        }

        case BulkOperationType.archiveAll:
        case BulkOperationType.archiveSelected: {
          statusToSet = "readyToPost";
          break;
        }
      }

      ctx.logger.verbose("Bulk job found expense to process, expenseID:", { unprocessedExpenseID });
      await ExpensesStatusChange.asyncUpdateExpenseStatus(
        ctx,
        unprocessedExpenseID,
        statusToSet,
      ).catch(async () => {
        stateMap[unprocessedExpenseID].state = IndividualObjectState.failed;

        ctx.logger.verbose(`Marking expense with ID: ${unprocessedExpenseID} as failed`);
        await JobUtils.updateJobRecord(ctx, jobRecord);
        success = false;
      });
    }
    return success;
  }

  private static async processNextExpense(jobRecord: IJobRecord, ctx: IContext): Promise<void> {
    let success = false;
    while (!success) {
      success = await ExpensesStatusChange.processNextExpenseIn(jobRecord, ctx);
    }

    if (jobRecord.status === JobStatus.pending) {
      jobRecord.status = JobStatus.active;
      await JobUtils.updateJobRecord(ctx, jobRecord);
    }
  }

  private static async getSameTypeJobRunningNowIn(
    ctx: IContext,
    orgID: string,
    // @ts-expect-error TS2322
  ): Promise<string> {
    const activeJobs: IJobRecord[] = await JobUtils.getJobsByStatusInOrg(orgID, "active", ctx);

    if (activeJobs.length > 0) {
      // @ts-expect-error TS2532
      const jobID = activeJobs[0].key;
      ctx.logger.verbose(
        `Found another same type job running in this org right now. Reusing its ID: ${jobID}`,
      );
      return jobID;
    }
  }

  private static async getActiveJobByExpenseID(
    orgID: string,
    expenseID: string,
    ctx: IContext,
    // @ts-expect-error TS2322
  ): Promise<IJobRecord> {
    let activeJobs: IJobRecord[] = await JobUtils.getJobsByStatusInOrg(orgID, "active", ctx);
    activeJobs = activeJobs.filter(
      (job) => !job.isDeleted && job.type === ScheduledJobType.bulkOperation,
    );

    ctx.logger.verbose(`Found ${activeJobs.length} active bulk jobs in org ${orgID}`);
    if (activeJobs.length > 0) {
      if (activeJobs.length > 1) {
        ctx.logger.warn(`Multiple active bulk jobs found in org: ${orgID}`);
      }
      // @ts-expect-error TS2322
      return activeJobs.find((job) => _.get(job, `data.expenseIDs.${expenseID}`));
    }
  }

  // Expenses

  private static async asyncGetExpenses(status: string, ctx: IContext): Promise<IExpense[]> {
    const request = Utils.getLambdaServiceRequest("expenses", 3, 0, "GET", "/v3.0", ctx);

    request.queryParams = {
      status,
      limit: -1,
    };

    try {
      const expenses = await request.send();

      ctx.logger.verbose(`${expenses.items.length} expenses returned.`);

      return expenses.items;
    } catch (error) {
      if (_.get(error, "errorMessage") !== "Not found.") {
        ctx.logger.error("Failed to get expenses.", { error });

        throw error;
      }

      return [];
    }
  }

  private static async asyncUpdateExpenseStatus(
    ctx: IContext,
    expenseID: string,
    status: string,
  ): Promise<any> {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "PUT",
      "/v3.0/{expenseID}/status",
      ctx,
    );

    request.pathParams = { expenseID };
    request.body = { status };

    try {
      const response = await request.send();
      ctx.logger.verbose(`${expenseID} status changed to ${status}.`);
      return response;
    } catch (error) {
      if (_.get(error, "errorMessage") === "Not found.") {
        ctx.logger.error(`Expense ID ${expenseID} not found. Failed changing expense status.`, {
          error,
        });
      } else {
        ctx.logger.error(`Failed changing expense with ID ${expenseID} status to ${status}.`, {
          error,
        });
      }
      throw error;
    }
  }
}
