import _ from "lodash";

import { ApiResponse, CIDError, Utils, type Api, type IContext } from "@core/common";
import { getDBClient, isRetryableError, type IDBEventItem, type IWriteItem } from "@core/dynamodb";
import { Validators } from "@core/service";

import { cardBalanceSync } from "../bulkJobHandlers/cardBalanceSync";
import { cardsChangeStatus } from "../bulkJobHandlers/cardsChangeStatus";
import { cardsLimitChange } from "../bulkJobHandlers/cardsLimitChange";
import { deleteCardRequests } from "../bulkJobHandlers/deleteCardRequests";
import { dimensionSync } from "../bulkJobHandlers/dimensionSync";
import { erpExpenseExport } from "../bulkJobHandlers/erpExpenseExport";
import { expensePolicyRun, expensePolicyRunGlobal } from "../bulkJobHandlers/expensePolicyRun";
import expenseStatusChange from "../bulkJobHandlers/expenseStatusChange";
import { expenseValidation } from "../bulkJobHandlers/expenseValidation";
import { notificationCheck } from "../bulkJobHandlers/notificationCheck";
import { reimbursementRateChange } from "../bulkJobHandlers/reimbursementRateChange";
import { unarchiveExpense } from "../bulkJobHandlers/unarchiveExpense";
import { JobUtils } from "../jobUtils";
import {
  BulkJobScope,
  BulkOperationStatus,
  JobStatus,
  ScheduledJobType,
  type HandleSNSMessageInput,
  type IBulkJobHandler,
  type IBulkJobHandlerMap,
  type IJobRecord,
  type IOperationContext,
  type ISNSEventHandler,
} from "../types";

type IRequest = Api.IRequest;

const swagger = require("../swagger.json");

type UpdateJobStatusInput = {
  job: IJobRecord;
  status: JobStatus;
  checkOnly?: boolean;
};

type RunNextOperationInput = {
  childJobKey: string;
  jobID: string;
  operationContext: IOperationContext;
};

type PersistJobGroupInput = {
  childrenJobs: IJobRecord[];
  rootJob: IJobRecord;
  jobCreateEvent?: IDBEventItem;
};

// Maps bulk job operation types to appropriate job descriptions
// Used to validate operation type from client request when starting job and to know how to start and execute job
const bulkJobHandlerMap: IBulkJobHandlerMap = {
  dimensionSync,
  erpExpenseExport,
  expensePolicyRun,
  expensePolicyRunGlobal,
  expenseValidation,
  reimbursementRateChange,
  notificationCheck,
  cardBalanceSync,
  unarchiveExpense,
  cardsLimitChange,
  cardsChangeStatus,
  ...expenseStatusChange,
  deleteCardRequests,
};

// List of job descriptions that are waiting for external SNS events (implement ISNSEventHandler interface)
export const bulkSnsEventHandlers: ISNSEventHandler[] = _.values(bulkJobHandlerMap as any).filter(
  (x) => x.snsTopics,
);

export class BulkOperation {
  static snsTopics: string[] = ["eventbus-job-create", "eventbus-job-update"];

  static readonly maxJobOperations = 500;
  static readonly timeToComplete = 10000;

  static async handleSNSMessage(
    ctx: IContext,
    { jobRecords }: HandleSNSMessageInput,
  ): Promise<void> {
    // @ts-expect-error TS2532
    if (jobRecords[0].type !== ScheduledJobType.genericBulkOperation) {
      ctx.logger.verbose(`Job is not of type ${ScheduledJobType.genericBulkOperation}. Ignoring`, {
        jobRecord: jobRecords[0],
      });
      return;
    }
    await BulkOperation.launchJob(ctx, jobRecords);
  }

  static async launchJob(ctx: IContext, jobRecords: IJobRecord[]) {
    let jobForLaunch: IJobRecord | undefined;

    if (jobRecords.length > 1) {
      const parentJob = JobUtils.getParentJob(jobRecords);
      if (!parentJob) {
        ctx.logger.error("Parent job not found");
        return;
      }

      const childrenJobs = JobUtils.getChildrenJobs(jobRecords);

      if (!JobUtils.isActiveJob(parentJob)) {
        ctx.logger.verbose(`Job with ID ${parentJob.key} is ${parentJob.status}`);
        return;
      }
      const activeJob = childrenJobs.find((job) => JobUtils.isActiveJob(job));

      jobForLaunch = activeJob ?? childrenJobs.find((item) => JobUtils.isPendingJob(item));

      if (!jobForLaunch) {
        await BulkOperation.updateJobStatus(ctx, {
          job: parentJob,
          status: BulkOperation.defineParentJobStatus(childrenJobs),
        });
        return;
      }
    } else {
      [jobForLaunch] = jobRecords;
    }

    if (!jobForLaunch) {
      ctx.logger.verbose("Job not found");
      return;
    }

    if (JobUtils.isPendingJob(jobForLaunch)) {
      await BulkOperation.updateJobStatus(ctx, {
        job: jobForLaunch,
        status: JobStatus.active,
      });
      return;
    }
    await BulkOperation.runJobOperations(ctx, jobForLaunch);
  }

  static async updateJobStatus(
    ctx: IContext,
    { job, status, checkOnly = false }: UpdateJobStatusInput,
  ) {
    if (checkOnly) {
      ctx.logger.verbose(`Trying to resume the job with ID ${job.key}`);
    } else {
      ctx.logger.verbose(
        `Changing status for job with ID ${job.key} and childJobKey ${job.childJobKey} from ${job.status} to ${status}`,
      );
    }

    job.status = status;
    const change = {
      ID: job.key,
      status: job.status,
      childJobKey: job.childJobKey,
    };
    await JobUtils.updateJob(ctx, {
      jobRecord: job,
      change,
      rethrow: !checkOnly,
    });
  }

  static async runJobOperations(ctx: IContext, job: IJobRecord) {
    let timeout: number;
    do {
      const healthy = await BulkOperation.checkJobHealth(job, false, ctx).catch(() => false);

      if (!healthy) return;

      const operationContext = await BulkOperation.checkNextOperation(
        job.key,
        job.childJobKey,
        ctx,
      ).catch(() => null);

      if (!operationContext) return;

      await BulkOperation.runNextOperation(ctx, {
        jobID: job.key,
        childJobKey: job.childJobKey,
        operationContext,
      });

      // @ts-expect-error TS2322
      timeout = operationContext?.jobHandler?.lambdaTimeout;
    } while (
      timeout &&
      // @ts-expect-error TS18048
      timeout + BulkOperation.timeToComplete < ctx.lambdaContext.getRemainingTimeInMillis()
    );
  }

  static async getStatus(jobRecord: IJobRecord, ctx: IContext): Promise<any> {
    // In case when job hanged try to resume
    try {
      await BulkOperation.checkJobHealth(jobRecord, true, ctx);
    } catch (err) {
      ctx.logger.info(
        `checkJobHealth getStatus error: key:${jobRecord.key}; status:${jobRecord.status}`,
        {
          error: CIDError.exposeErrorProperties(err),
        },
      );
    }
    const jobRecords: IJobRecord[] = await JobUtils.getJobsById(ctx, jobRecord.key);
    const parentJob = JobUtils.getParentJob(jobRecords);
    if (!parentJob) {
      throw ApiResponse.notFound("Parent Job not found");
    }

    const jobWithOperations =
      jobRecords.length > 1 ? JobUtils.joinChildrenJobs(jobRecords) : parentJob;

    return ApiResponse.ok({
      ID: parentJob.key,
      status: parentJob.status,
      operations: jobWithOperations.data.operations.map((operation) => ({
        ID: operation.ID,
        status: operation.status,
      })),
    });
  }

  static async start(request: IRequest, ctx: IContext): Promise<any> {
    const body = request.requestBody;
    return BulkOperation.start_private(body, ctx);
  }

  static async start_private(body: any, ctx: IContext) {
    const errors = Validators.SchemaValidator.validate(body, swagger.definitions.BulkJobRequest);
    if (errors.length !== 0) {
      ctx.logger.error("Invalid bulk operation params", { errors });
      throw ApiResponse.invalidParameter("body");
    }

    const jobSubType: string = _.get(body, "operationType");
    const jobHandler = bulkJobHandlerMap[jobSubType];
    if (!jobHandler) {
      throw ApiResponse.invalidParameter("operationType");
    }

    if (jobHandler.jobScope !== BulkJobScope.none) {
      const allActiveJobs = await BulkOperation.checkActiveJobsHealth(ctx);
      const matchingJobs = allActiveJobs.filter(
        (job) =>
          !job.isDeleted &&
          job.subType === jobSubType &&
          ((jobHandler.jobScope === BulkJobScope.org && job.orgID === ctx.user.orgID) ||
            (jobHandler.jobScope === BulkJobScope.user && job.requestedByUser === ctx.user.ID)),
      );
      if (matchingJobs.length > 0) {
        if (matchingJobs.length > 1) {
          ctx.logger.warn(`Multiple matching ${jobSubType} jobs found for ${jobHandler.jobScope}`);
        } else {
          ctx.logger.verbose(
            // @ts-expect-error TS2532
            `Matching ${jobSubType} job ${matchingJobs[0].key} found for ${jobHandler.jobScope}`,
          );
        }
        // @ts-expect-error TS2532
        return ApiResponse.ok({ ID: matchingJobs[0].key });
      }
    }

    const operations = await BulkOperation.getOperations(ctx, body, jobHandler);
    const jobType = ScheduledJobType.genericBulkOperation;
    const jobRecord: IJobRecord = {
      orgID: ctx.user.orgID,
      timeStamp: new Date().toISOString(),
      key: Utils.newID(),
      childJobKey: JobUtils.getTypeChildKey(jobType),
      status: JobStatus.active,
      type: jobType,
      subType: jobSubType,
      requestedByUser: ctx.user.ID,
      // @ts-expect-error TS2322
      requestID: ctx.requestID,
      isDeleted: false,
      data: {
        user: ctx.user,
        operations: operations.map((data) => ({
          ID: jobHandler.getOperationID(data, ctx),
          status: BulkOperationStatus.pending,
          data,
        })),
      },
      // @ts-expect-error TS2322
      compositeKey: null, // persistJob will set this as status|type|subType
    };

    if (body.length === 0) {
      ctx.logger.verbose("Bulk operation job has no operations to process");
      jobRecord.status = JobStatus.noOperation;
    }

    ctx.logger.verbose(
      `The Job ${jobRecord.key} has ${jobRecord.data.operations.length} operation.`,
    );

    const totalChildrenJobs = JobUtils.getJobPartitionsCount(
      jobRecord,
      jobHandler.maxOperationsPerRecord || BulkOperation.maxJobOperations,
    );

    if (totalChildrenJobs > 1) {
      jobRecord.status = JobStatus.pending;
      const { operations: jobOperations, ...restData } = jobRecord.data;
      const rootJob = {
        ...jobRecord,
        status: JobStatus.active,
        data: { ...restData },
      };
      const childrenJobs = JobUtils.splitJobByOperations(
        jobRecord,
        totalChildrenJobs,
        jobHandler.maxOperationsPerRecord || BulkOperation.maxJobOperations,
      );
      ctx.logger.verbose(`creating ${totalChildrenJobs} child jobs`, { rootJob });
      await BulkOperation.persistJobs(childrenJobs, rootJob, ctx);
    } else {
      ctx.logger.info("creating single job", { jobRecord });
      await JobUtils.persistJob(jobRecord, ctx);
    }

    return ApiResponse.ok({ ID: jobRecord.key });
  }

  static async checkActiveJobsHealth(ctx: IContext): Promise<IJobRecord[]> {
    const allActiveJobs: IJobRecord[] = await getDBClient(ctx).read("Jobs", {
      indexName: "status-index",
      key: {
        status: JobStatus.active,
      },
    });

    const allParentActiveJobs = allActiveJobs.filter(
      (jobRecord) => JobUtils.isRootJob(jobRecord) && bulkJobHandlerMap[jobRecord.subType],
    );
    const childrenActiveJobs = JobUtils.getChildrenJobs(allActiveJobs).reduce(
      (childrenJobs, jobRecord) => {
        childrenJobs[jobRecord.key] = jobRecord;
        return childrenJobs;
      },
      {} as Record<string, IJobRecord>,
    );

    for (const activeJob of allParentActiveJobs) {
      // In case when any job hanged, try to resume
      try {
        await BulkOperation.checkJobHealth(
          childrenActiveJobs[activeJob.key] ?? activeJob,
          true,
          ctx,
        );
      } catch (err) {
        ctx.logger.info(
          `checkJobHealth activeJob error: key:${activeJob.key}; status:${activeJob.status}`,
          {
            error: CIDError.exposeErrorProperties(err),
          },
        );
      }
    }
    return allParentActiveJobs;
  }

  // Check job didn't hang
  private static async checkJobHealth(
    jobRecord: IJobRecord,
    checkOnly: boolean,
    ctx: IContext,
  ): Promise<boolean> {
    if (!JobUtils.isActiveJob(jobRecord)) {
      ctx.logger.verbose(`Job is ${jobRecord.status}`);
      return false;
    }

    ctx.logger.verbose("Checking if we need to run more operations");
    const jobHandler = bulkJobHandlerMap[jobRecord.subType];
    if (!jobHandler) {
      throw ApiResponse.invalidParameter("operationType");
    }

    const activeOperations = jobRecord.data.operations
      ? jobRecord.data.operations.filter(
          (operation) => operation.status === BulkOperationStatus.active,
        )
      : [];

    // Check whether some operations are waiting for too long
    const timedOutOperations = activeOperations.filter((operation) => {
      const timeStamp = operation.responseTimeStamp || operation.requestTimeStamp;
      // Default timeout is 15 minutes - lambda execution timeout
      const timeout = jobHandler.operationTimeout || 900000;
      return Date.now() - new Date(timeStamp).getTime() > timeout;
    });
    if (timedOutOperations.length) {
      for (const operation of timedOutOperations) {
        operation.status = BulkOperationStatus.failed;
        operation.error = "Operation timed out.";
      }

      const change = {
        ID: jobRecord.key,
        data: {
          operations: timedOutOperations.map((operation) => ({
            ID: operation.ID,
            status: operation.status,
            error: operation.error,
          })),
        },
      };
      await JobUtils.updateJob(ctx, {
        jobRecord,
        change,
        rethrow: false,
      });

      // Some operations were updated. Postpone until next SNS event
      return false;
    } else if (activeOperations.length === 0) {
      // Check if last event timestamp is more than 15 minutes ago
      const timeout = 900000;
      const isOld =
        jobRecord.lastEventTimeStamp &&
        Date.now() - new Date(jobRecord.lastEventTimeStamp).getTime() > timeout;

      if (isOld) {
        const change = {
          ID: jobRecord.key,
          status: JobStatus.failed,
          error: "Job timed out.",
        };
        await JobUtils.updateJob(ctx, {
          jobRecord,
          change,
          rethrow: false,
        });
        return false;
      }
    }

    if (checkOnly) {
      const timeout = 900000;
      const delay = 5000;
      const isNew = Date.now() - new Date(jobRecord.timeStamp).getTime() < delay;
      const isOld =
        jobRecord.lastEventTimeStamp &&
        Date.now() - new Date(jobRecord.lastEventTimeStamp).getTime() > timeout;

      if (!activeOperations.length && !isOld && !isNew) {
        ctx.logger.warn(`Job ${jobRecord.key} is likely failed to start, trying to resume`);
        await BulkOperation.updateJobStatus(ctx, {
          job: jobRecord,
          status: jobRecord.status,
          checkOnly,
        });
        return false;
      }
    }

    return true;
  }

  // @ts-expect-error TS2366
  private static defineParentJobStatus(childrenJobs: IJobRecord[]): JobStatus {
    const mapJobByStatus = _.groupBy(childrenJobs, "status");
    const status = Object.keys(mapJobByStatus);

    if (status.length === 1) {
      return Object.keys(mapJobByStatus)[0] as JobStatus;
    }

    if (
      Object.prototype.hasOwnProperty.call(mapJobByStatus, JobStatus.active) ||
      Object.prototype.hasOwnProperty.call(mapJobByStatus, JobStatus.pending)
    ) {
      return JobStatus.active;
    }

    if (Object.prototype.hasOwnProperty.call(mapJobByStatus, JobStatus.completeWithWarning)) {
      return JobStatus.completeWithWarning;
    }
  }

  private static defineJobStatus(jobRecord: IJobRecord) {
    return jobRecord.data.operations.some(
      (operation) => operation.status === BulkOperationStatus.failed,
    )
      ? JobStatus.completeWithWarning
      : JobStatus.complete;
  }

  // Find and claim next operation to run
  private static async checkNextOperation(
    jobID: string,
    childJobKey: string,
    ctx: IContext,
  ): Promise<IOperationContext | undefined> {
    const jobRecord = await JobUtils.getJobByID(ctx, jobID, childJobKey);
    if (!jobRecord) {
      ctx.logger.warn(`Job not found for ID ${jobID} and child ID ${childJobKey}`);
      return;
    }

    if (jobRecord.status !== JobStatus.active) {
      ctx.logger.verbose(`Job is ${jobRecord.status}`);
      return;
    }

    const jobHandler = bulkJobHandlerMap[jobRecord.subType];
    if (!jobHandler) {
      return;
    }

    const operation = jobRecord.data.operations.find(
      (op) => op.status === BulkOperationStatus.pending,
    );

    const activeOperations = jobRecord.data.operations.filter(
      (op) => op.status === BulkOperationStatus.active,
    );

    if (!operation) {
      // All operations have been started
      if (!activeOperations.length) {
        ctx.logger.verbose("All operations are complete");
        await BulkOperation.updateJobStatus(ctx, {
          job: jobRecord,
          status: BulkOperation.defineJobStatus(jobRecord),
        });
      }
    } else if (
      // there is unstarted operation and there is not too much running operations
      !jobHandler.maxConcurrentOperations ||
      activeOperations.length < jobHandler.maxConcurrentOperations
    ) {
      ctx.logger.verbose("Claiming new operation", { operation });

      operation.requestTimeStamp = new Date().toISOString();
      operation.status = BulkOperationStatus.active;
      const change = {
        ID: jobRecord.key,
        data: {
          operations: [
            {
              ID: operation.ID,
              status: operation.status,
              requestTimeStamp: operation.requestTimeStamp,
            },
          ],
        },
      };
      await JobUtils.updateJob(ctx, {
        jobRecord,
        change,
      });

      return {
        jobHandler,
        operation,
        user: jobRecord.data.user,
        // @ts-expect-error TS2322
        userID: jobRecord.requestedByUser,
      };
    } else {
      ctx.logger.verbose(`${activeOperations.length} operations already running`);
    }
  }

  // Start next operation
  private static async runNextOperation(
    ctx: IContext,
    { jobID, childJobKey, operationContext }: RunNextOperationInput,
  ): Promise<void> {
    const { operation, jobHandler } = operationContext;

    ctx.logger.verbose("Running new operation", { operation });

    try {
      const response = await BulkOperation.runOperation(operationContext, ctx);

      // Certain endpoints provides a large response and triggers error “Unable to write job event and snapshot”.
      // The property getResponsePayload customizes what we store in the jobs table
      const responsePayload = JSON.stringify(
        jobHandler.getResponsePayload ? jobHandler.getResponsePayload(response) : response,
      );
      // If job uses external SNS event to indicate completion,
      // don't update status immediately on response
      if (!(jobHandler as any).snsTopics) {
        operation.status = BulkOperationStatus.completed;
      }
      operation.responseTimeStamp = new Date().toISOString();
      const change = {
        ID: jobID,
        data: {
          operations: [
            {
              ID: operation.ID,
              status: operation.status,
              responseTimeStamp: operation.responseTimeStamp,
              response: responsePayload,
            },
          ],
        },
      };

      await JobUtils.updateJobWithRetry(ctx, {
        jobID,
        change,
        childJobKey,
      });
    } catch (error) {
      operation.status = BulkOperationStatus.failed;
      operation.responseTimeStamp = new Date().toISOString();
      operation.error = JSON.stringify(error);
      const change = {
        ID: jobID,
        data: {
          operations: [
            {
              ID: operation.ID,
              status: operation.status,
              responseTimeStamp: operation.responseTimeStamp,
              error: operation.error,
            },
          ],
        },
      };

      await JobUtils.updateJobWithRetry(ctx, {
        jobID,
        change,
        childJobKey,
      });
    }
  }

  // Start operation execution
  private static async runOperation(
    operationContext: IOperationContext,
    ctx: IContext,
  ): Promise<any> {
    const { operation, jobHandler, user, userID } = operationContext;
    if (user) {
      ctx.user = user;
    } else {
      await JobUtils.switchUserContext(userID, ctx);
    }

    const request = Utils.getLambdaServiceRequest(
      jobHandler.service,
      3,
      0,
      jobHandler.method,
      jobHandler.url,
      ctx,
      { httpOptions: { timeout: 120000 } },
    );

    if (!_.isNil(jobHandler.lambdaMaxRetries)) {
      request.maxRetries = jobHandler.lambdaMaxRetries;
    }

    if (!_.isNil(jobHandler.lambdaTimeout)) {
      request.timeout = jobHandler.lambdaTimeout;
    }

    await jobHandler.prepareRequest(request, operation.data, ctx);

    return request.send();
  }

  private static async persistJobGroup(
    ctx: IContext,
    { childrenJobs, rootJob, jobCreateEvent }: PersistJobGroupInput,
  ) {
    try {
      const params: IWriteItem[] = childrenJobs.map((item) => JobUtils.getWriteItem(item));

      if (jobCreateEvent) {
        params.push({
          tableName: "EventStore",
          itemToPut: jobCreateEvent,
        });
      }

      await Utils.retry(async () => {
        await getDBClient(ctx).write(...params);
      }, isRetryableError);
    } catch (error) {
      ctx.logger.error(`persistJobGroup error upserting job ID ${rootJob.key} record.`, {
        error: CIDError.exposeErrorProperties(error),
      });
      throw error;
    }
  }

  private static async persistJobs(childrenJobs: IJobRecord[], rootJob: IJobRecord, ctx: IContext) {
    // transactWrite limits us 25 per batch
    const transactionLimit = 25 - 1; // save space for the jobCreateEvent
    const jobs = [rootJob, ...childrenJobs]; // persist root job with create event
    const groups = _.chunk(jobs, transactionLimit);
    let jobCreateEvent: IDBEventItem | undefined = JobUtils.getJobCreateEvent(rootJob, ctx);
    for (const group of groups) {
      await BulkOperation.persistJobGroup(ctx, {
        childrenJobs: group,
        rootJob,
        jobCreateEvent,
      });
      jobCreateEvent = undefined;
    }
  }

  private static async getOperations(ctx: IContext, body: any, jobHandler: IBulkJobHandler) {
    if (body.operations) {
      return body.operations;
    }

    if (jobHandler.getDefaultOperations) {
      return (await jobHandler.getDefaultOperations(ctx)) || [];
    }

    return [];
  }
}
