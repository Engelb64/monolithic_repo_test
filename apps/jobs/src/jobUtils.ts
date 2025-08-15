import type { S3, SQS } from "aws-sdk";

import { Users } from "@core/center-sdk";
import {
  AccessChecker,
  CIDError,
  RoleCode,
  Time,
  Utils,
  type Api,
  type IContext,
  type IUser,
} from "@core/common";
import {
  EventStoreBase,
  getDBClient,
  getEventStore,
  isRetryableError,
  type IDBEventItem,
  type IWriteItem,
} from "@core/dynamodb";
import { ApiResponse } from "@core/service";

import { JobProjector } from "./projector";
import {
  JobStatus,
  ScheduledJobType,
  type IExportJobResults,
  type IJobRecord,
  type IScheduledJob,
} from "./types";

type IRequest = Api.IRequest;

type GetJobsByStatusTypeSubtypeInOrgInput = {
  orgID: string;
  status: string;
  subtype: string;
  type: string;
};

type UpdateJobInput = {
  change: any;
  jobRecord: IJobRecord;
  rethrow?: boolean;
};

type UpdateJobWithRetryInput = {
  change: any;
  jobID: string;
  childJobKey?: string;
};

type TryWriteEventAndSnapshotInput = {
  event: IDBEventItem;
  snapshot: IJobRecord;
  rethrow?: boolean;
};

export class JobUtils {
  static async sendSQSMessage(
    ctx: IContext,
    job: IScheduledJob,
    queueName = "jobIn",
  ): Promise<SQS.SendMessageResult> {
    // @ts-expect-error TS18048
    const sqs: SQS = new ctx.params.SQS({
      region: ctx.config?.region,
    });

    job.compositeKey = JobUtils.getCompositeKey(job.status, job.type, job.subType);
    const params: SQS.SendMessageRequest = {
      MessageBody: JSON.stringify(job),
      // @ts-expect-error TS18048
      QueueUrl: ctx.config.queues[queueName],
      MessageAttributes: {
        slot: {
          StringValue: ctx.alias || "stable",
          DataType: "String",
        },
      },
    };

    const result = await sqs.sendMessage(params).promise();
    ctx.logger.verbose("Got messageID from SQS:", { messageID: result.MessageId });
    return result;
  }

  static async getObjectSignedUrl(
    ctx: IContext,
    params: S3.Types.GetObjectRequest,
    errorMessage: string,
  ): Promise<any> {
    try {
      // @ts-expect-error TS18048
      return await ctx.params.s3UtilsV2.getSignedUrl(params.Bucket, "getObject", params.Key);
    } catch (error) {
      ctx.logger.error(errorMessage, { error });
      throw ApiResponse.serverError(error);
    }
  }

  // WARNING, this method is slow if there is a large set of items with the same type. Use getJobsByStatusTypeSubtype
  // whenever possible.
  static async getJobsInOrg(ctx: IContext, orgID: string, type?: string): Promise<IJobRecord[]> {
    const types = type ? type.split(",").map((item: string) => item.trim()) : [null];
    const waitFor = types.map(async (singleType: string | null): Promise<IJobRecord[]> => {
      const keyValuePairs = {
        orgID,
      };

      if (type) {
        keyValuePairs["type"] = type;
      }

      if (singleType != null) {
        keyValuePairs["type"] = singleType;
      }

      ctx.logger.verbose("Running query...", { keyValuePairs });

      try {
        return await getDBClient(ctx).read("Jobs", {
          indexName: "orgID-type-index",
          key: keyValuePairs,
          filter: {
            isDeleted: false,
          },
        });
      } catch (err) {
        ctx.logger.error(`Unexpected error getting job snapshot with type: ${type}.`, {
          error: CIDError.exposeErrorProperties(err),
        });
        return [];
      }
    });

    const results = await Promise.all(waitFor);
    const jobs = results.flat();

    return JobUtils.attachChangeReports(jobs, true);
  }

  static async getJobsByStatusTypeSubtypeInOrg(
    ctx: IContext,
    { orgID, status, type, subtype }: GetJobsByStatusTypeSubtypeInOrgInput,
  ): Promise<IJobRecord[]> {
    const statuses = status ? status.split(",").map((item: string) => item.trim()) : [null];
    const types = type ? type.split(",").map((item: string) => item.trim()) : [null];

    const waitFor = statuses.map(async (singleStatus: string | null) => {
      const keyValuePairs = {
        orgID,
      };

      let statusInKey: string | null = null;
      if (status) {
        statusInKey = status;
      }

      if (singleStatus != null) {
        statusInKey = singleStatus;
      }

      const innerWaitFor = types.map(async (singleType: string | null): Promise<IJobRecord[]> => {
        let typeInKey: string | null = null;
        if (type) {
          typeInKey = type;
        }

        if (singleType != null) {
          typeInKey = singleType;
        }

        // @ts-expect-error TS2345
        keyValuePairs["compositeKey"] = JobUtils.getCompositeKey(statusInKey, typeInKey, subtype);

        ctx.logger.verbose("Running query...", { keyValuePairs });

        try {
          return await getDBClient(ctx).read("Jobs", {
            indexName: "orgID-compositeKey-index",
            key: keyValuePairs,
            filter: {
              isDeleted: false,
            },
          });
        } catch (err) {
          ctx.logger.error(`Unexpected error getting job snapshot with type: ${type}.`, {
            error: CIDError.exposeErrorProperties(err),
          });

          return [];
        }
      });

      const result = await Promise.all(innerWaitFor);

      return result.flat();
    });

    const result = await Promise.all(waitFor);
    const jobs = result.flat();

    return JobUtils.attachChangeReports(jobs, true);
  }

  static async getJobsByStatusInOrg(
    jobOrgID: string,
    status: string,
    ctx: IContext,
  ): Promise<IJobRecord[]> {
    const jobs: IJobRecord[] = await getDBClient(ctx).read("Jobs", {
      indexName: "status-index",
      key: { status },
    });

    return jobs.filter((job) => job.orgID === jobOrgID);
  }

  static async getJobsById(ctx: IContext, jobID: string, childID?: string): Promise<IJobRecord[]> {
    if (!jobID) throw new Error("JobID not specified.");

    const { orgID } = ctx.user;

    if (!orgID) {
      throw "Could not determine orgID";
    }

    let jobs: IJobRecord[] = [];

    try {
      if (childID) {
        jobs = await getDBClient(ctx).read("Jobs", {
          key: { key: jobID, childJobKey: childID },
          filter: { orgID },
        });
      } else {
        jobs = await getDBClient(ctx).read("Jobs", {
          key: { key: jobID },
          filter: { orgID },
        });

        ctx.logger.verbose("Records retrieved from Dynamo", { jobs });
      }
      jobs = jobs.filter((job) => !job.isDeleted);
    } catch (error) {
      ctx.logger.error(`error getting snapshot for jobID ${jobID}`, { error });
      throw ApiResponse.serverError(error);
    }

    return jobs;
  }

  static hasChildrenJobs(jobs: IJobRecord[]): boolean {
    return jobs.every(({ type }) => type === ScheduledJobType.genericBulkOperation);
  }

  static async getJobByID(
    ctx: IContext,
    jobID: string,
    childID?: string,
  ): Promise<IJobRecord | undefined> {
    const { orgID } = ctx.user;
    let jobs = await JobUtils.getJobsById(ctx, jobID, childID);

    if (jobs.length) {
      if (jobs.length > 1) {
        jobs = JobUtils.hasChildrenJobs(jobs)
          ? jobs.filter((job) => JobUtils.isRootJob(job))
          : JobUtils.attachChangeReports(jobs);
      }

      if (jobs[0]?.orgID !== orgID) {
        return;
      }

      return jobs[0];
    } else {
      return;
    }
  }

  static getJobPartitionsCount(job: IJobRecord, maxJobOperations: number): number {
    const jobOperations = job.data.operations;

    return Math.ceil(jobOperations.length / maxJobOperations);
  }

  static splitJobByOperations(
    job: IJobRecord,
    totalPartitions: number,
    maxJobOperations: number,
  ): IJobRecord[] {
    const jobRecords: IJobRecord[] = [];
    const jobOperations = job.data.operations;

    for (let i = 0; i < totalPartitions; i++) {
      const jobRecord: IJobRecord = structuredClone(job);
      jobRecord.data.operations = jobOperations.slice(
        i * maxJobOperations,
        (i + 1) * maxJobOperations,
      );
      jobRecords.push(jobRecord);
    }

    return jobRecords.map((item, index) => ({
      ...item,
      childJobKey: JobUtils.getTypeChildKey(item.type, index),
    }));
  }

  static isRootJob(jobRecord: IJobRecord): boolean {
    return jobRecord.childJobKey === JobUtils.getTypeChildKey(jobRecord.type);
  }

  static getChildrenJobs(jobRecords: IJobRecord[]): IJobRecord[] {
    return jobRecords.filter((job) => !JobUtils.isRootJob(job));
  }

  static getParentJob(jobRecords: IJobRecord[]): IJobRecord | undefined {
    return jobRecords.find((job) => JobUtils.isRootJob(job));
  }

  static joinChildrenJobs(jobRecords: IJobRecord[]): IJobRecord {
    const rootJob = JobUtils.getParentJob(jobRecords);
    if (!rootJob) {
      throw new Error("Root job not found");
    }

    const childJobs = JobUtils.getChildrenJobs(jobRecords);
    const jobRecord = {
      ...rootJob,
      data: {
        operations: [] as unknown[],
      },
    };
    const maxJobIndex = Math.max(...childJobs.map((j) => JobUtils.getChildJobIndex(j)));
    for (let i = 0; i <= maxJobIndex; i++) {
      const childJobRecord = childJobs.find(
        (item) => item.childJobKey === JobUtils.getTypeChildKey(jobRecord.type, i),
      );
      // Completed child jobs get deleted in 3 days
      if (!childJobRecord) continue;
      jobRecord.data.operations = [...jobRecord.data.operations, ...childJobRecord.data.operations];
    }
    return jobRecord;
  }

  static getJobCreateEvent(jobRecord: IJobRecord, ctx: IContext) {
    const { key: ID, ...rest } = jobRecord;

    return getEventStore(ctx).createEvent("create", ctx.user.orgID, { ID, ...rest });
  }

  static async persistJob(snapshot: IJobRecord, ctx: IContext) {
    const event = JobUtils.getJobCreateEvent(snapshot, ctx);
    ctx.logger.verbose("persistJob - create event", { event });
    await JobUtils.tryWriteEventAndSnapshot(ctx, {
      snapshot,
      event,
    });
  }

  static getWriteItem(jobRecord: IJobRecord, snapshot?: IJobRecord) {
    const lastEventTimeStamp = snapshot?.lastEventTimeStamp;
    jobRecord.compositeKey = JobUtils.getCompositeKey(
      jobRecord.status,
      jobRecord.type,
      jobRecord.subType,
    );
    jobRecord.expiryDate = JobUtils.getExpDate(jobRecord);
    const writeItem: IWriteItem = {
      tableName: "Jobs",
      itemToPut: jobRecord,
    };
    if (lastEventTimeStamp) {
      writeItem.conditions = {
        lastEventTimeStamp,
      };
    }

    return writeItem;
  }

  static async updateJob(ctx: IContext, { jobRecord, change, rethrow = true }: UpdateJobInput) {
    const event = getEventStore(ctx).createEvent(
      "update",
      jobRecord.orgID || ctx.user.orgID,
      change,
    );
    await JobUtils.tryWriteEventAndSnapshot(ctx, {
      snapshot: jobRecord,
      event,
      rethrow,
    });
  }

  static async updateJobWithRetry(
    ctx: IContext,
    { jobID, change, childJobKey }: UpdateJobWithRetryInput,
  ) {
    const handler = async () => {
      const jobRecord = await JobUtils.getJobByID(ctx, jobID, childJobKey);
      if (!jobRecord) {
        ctx.logger.warn("Job doesn't exist", { jobID, childJobKey: childJobKey ?? "<UNDEFINED>" });
        return;
      }

      await JobUtils.updateJob(ctx, {
        jobRecord,
        change,
      });
    };

    await Utils.retry(handler, () => true, 10);
  }

  public static isActiveJob(job: IJobRecord): boolean {
    return job.status === JobStatus.active;
  }

  public static isPendingJob(job: IJobRecord): boolean {
    return job.status === JobStatus.pending;
  }

  public static async tryWriteEventAndSnapshot(
    ctx: IContext,
    { snapshot, event, rethrow = true }: TryWriteEventAndSnapshotInput,
  ) {
    try {
      const jobProjector = new JobProjector(ctx);
      const jobRecord: IJobRecord = await jobProjector.project(
        snapshot ? structuredClone(snapshot) : { key: event.data["ID"] },
        [event],
      );

      event.alias = ctx.alias || "stable";

      ctx.logger.verbose("jobutils:tryWriteEventAndSnapshot: event", { event });

      await Utils.retry(
        async () => {
          const timeStamp = Time.now();
          EventStoreBase.setKeyColumns(event, timeStamp, "ID");
          jobRecord.lastEventTimeStamp = timeStamp;

          const params: IWriteItem[] = [
            JobUtils.getWriteItem(jobRecord, snapshot),
            {
              tableName: "EventStore",
              itemToPut: event,
            },
          ];

          await getDBClient(ctx).write(...params);
        },
        // We can retry event collisions but not the stale snapshot
        (ex) => isRetryableError(ex, { retryableIndices: [1] }),
      );
    } catch (error) {
      const logFunc = rethrow ? ctx.logger.error : ctx.logger.warn;
      logFunc(`Error upserting job ID ${event.data.ID} record.`, {
        error,
        event,
        snapshot,
        rethrow,
      });
      if (rethrow) {
        throw error;
      }
    }
  }

  static async updateJobParent(ctx: IContext, jobData: IExportJobResults): Promise<void> {
    const parentJobRecord = await JobUtils.getJobByID(ctx, jobData.ID);

    if (!parentJobRecord) {
      ctx.logger.warn("Parent job corresponding to received SNS event doesn't exist", {
        parentJobID: jobData.ID,
      });
      return;
    }

    delete parentJobRecord.data.changeReports;

    ctx.logger.verbose("Updating parent...", { parentJobRecord });

    switch (jobData.status) {
      case JobStatus.noOperation:
        parentJobRecord.status = JobStatus.completeWithWarning;
        parentJobRecord.data.warning = `Change report ${jobData.childID} was run, and no changes were found.`;
        break;
      case JobStatus.failed:
        parentJobRecord.status = JobStatus.completeWithWarning;
        parentJobRecord.data.warning = `Change report ${jobData.childID} was run, but failed.`;
        break;
      case JobStatus.complete:
        parentJobRecord.status = JobStatus.complete;
        break;
      default:
        ctx.logger.error(
          `Unexpected job status ${jobData.status}. Parent job could not be updated.`,
        );
        return Promise.reject();
    }

    parentJobRecord.compositeKey = JobUtils.getCompositeKey(
      parentJobRecord.status,
      parentJobRecord.type,
      parentJobRecord.subType,
    );

    ctx.logger.verbose("Updating parent with new status", { parentJobRecord });

    const params = {
      tableName: "Jobs",
      itemToPut: parentJobRecord,
    };
    await getDBClient(ctx).write(params);
  }

  static async updateJobRecord(ctx: IContext, jobRecord: IJobRecord) {
    try {
      jobRecord.compositeKey = JobUtils.getCompositeKey(
        jobRecord.status,
        jobRecord.type,
        jobRecord.subType,
      );
      jobRecord.expiryDate = JobUtils.getExpDate(jobRecord);
      const params = {
        tableName: "Jobs",
        itemToPut: jobRecord,
      };
      await getDBClient(ctx).write(params);
    } catch (error) {
      ctx.logger.error(`Error on updating job ID ${jobRecord.key} record.`, { error });
    }
  }

  static async updateJobStatus(jobID: string, status: JobStatus, ctx: IContext) {
    const job = await JobUtils.getJobByID(ctx, jobID);
    if (!job) {
      throw new Error(`Job with ID ${jobID} not found.`);
    }

    job.status = status;
    delete job.data.changeReports;

    await JobUtils.updateJobRecord(ctx, job);

    return job;
  }

  static async deleteJobAndChildren(jobID: string, orgID: string, ctx: IContext): Promise<boolean> {
    const keyValuePair = {
      key: jobID,
    };

    const jobs = await getDBClient(ctx).read<IJobRecord>("Jobs", { key: keyValuePair });
    let result = true;

    if (jobs.length < 1) {
      ctx.logger.error(`Job with ID ${jobID} not found.`);
      return false;
    }

    const putJobs: IWriteItem[] = jobs.map((job) => {
      if (orgID !== job.orgID) {
        ctx.logger.error(`User from ${orgID} tried to delete an expense associated with ${orgID}`);
        result = false;
      }

      if (job.isDeleted) {
        ctx.logger.error(`User is trying to delete ${job.key}, which is already deleted.`);
        result = false;
      }

      return {
        tableName: "Jobs",
        itemToPut: { ...job, isDeleted: true },
      };
    });

    const updateJobs = await JobUtils.batchPuts(putJobs, ctx);
    if (!updateJobs) {
      result = false;
      ctx.logger.error("Could not delete jobs.");
    }

    return result;
  }

  static getStatus(jobRecord: IJobRecord) {
    return ApiResponse.ok({
      ID: jobRecord.key,
      status: jobRecord.status,
      error: JSON.stringify(jobRecord.error),
    });
  }

  private static async batchPuts(writeItems: IWriteItem[], ctx: IContext) {
    const runBatch = async (params: IWriteItem[]): Promise<boolean> => {
      try {
        await getDBClient(ctx).write(...params);
        return true;
      } catch (error) {
        ctx.logger.error("Could not write items", { error });
        return false;
      }
    };

    let requests: IWriteItem[] = [];

    for (const item of writeItems) {
      const job = item.itemToPut as IJobRecord;
      job.compositeKey = JobUtils.getCompositeKey(job.status, job.type, job.subType);
      job.expiryDate = JobUtils.getExpDate(job);
      requests.push(item);

      if (requests.length >= 20) {
        const result: boolean = await runBatch(requests);

        requests = [];

        if (!result) {
          return false;
        }
      }
    }

    // Any requests that didn't fill the queue up to 20 will finally be run here.
    return await runBatch(requests);
  }

  static attachChangeReports(jobs: IJobRecord[], cleanResult = false): IJobRecord[] {
    const jobMap: Record<string, IJobRecord> = {};

    for (const job of jobs) {
      if (
        ![
          ScheduledJobType.exports,
          ScheduledJobType.changeReports,
          ScheduledJobType.insights,
        ].includes(job.type)
      ) {
        jobMap[job.key] = job;
        continue;
      }

      let savedJob: IJobRecord = jobMap[job.key] || ({ data: { changeReports: [] } } as any);
      jobMap[job.key] = savedJob;

      if (cleanResult) {
        delete job.data.result;
      }

      if (
        [
          JobUtils.getTypeChildKey(ScheduledJobType.exports),
          JobUtils.getTypeChildKey(ScheduledJobType.insights),
        ].includes(job.childJobKey)
      ) {
        const { data, ...meta } = job;
        savedJob = { ...meta, ...savedJob };
        savedJob.data = { ...savedJob.data, ...data };
        jobMap[job.key] = savedJob;
      } else {
        savedJob.data.changeReports.push(job);
      }
    }

    return Object.values(jobMap);
  }

  static getTypeChildKey(type: ScheduledJobType, index?: number): string {
    const suffix = index === undefined ? "parent" : `child-${index}`;
    return `${type}-${suffix}`;
  }

  static getChildJobIndex(job: IJobRecord): number {
    return Number(job.childJobKey.slice(job.childJobKey.lastIndexOf("-") + 1));
  }

  // Users

  /**
   * bypass user-card-org validation - do not call to service public calls
   */

  static async switchUserContext(userID: string, ctx: IContext): Promise<void> {
    const handler = async () => {
      const user = await Users.getByID_private(userID, ctx as any);
      if (user) {
        ctx.logger.verbose("Adding a real user to ctx from job");
        ctx.user = user as IUser;
      }
    };

    await Utils.retry(handler, () => true, 3);
  }

  static getOrgID(request: IRequest, ctx: IContext): string {
    let { orgID } = ctx.user;
    if (ctx.user.hasRole(RoleCode.CR)) {
      ctx.logger.info("Endpoint invoked by CR...");
      orgID = request.queryParams?.orgid ?? orgID;
      if (!orgID) throw ApiResponse.parameterRequired("orgid");
    }
    return orgID;
  }

  static getExpDate(jobRecord: IJobRecord, disregardStatus?: boolean): number {
    const typesToExpire = ["genericbulkoperation"];
    const statusToExpire = ["complete", "completeWithWarning"];
    const threeDays = 60 * 60 * 24 * 3; // three days
    const expiryDate = Number.parseInt(process.env.CID_JOBS_EXPIRY_DATE ?? "") || threeDays;

    const typeMatch = typesToExpire.includes(jobRecord.type);
    const statusMatch = disregardStatus || statusToExpire.includes(jobRecord.status);

    if (typeMatch && statusMatch) {
      return Math.round(Date.now() / 1000) + expiryDate; // dynamo expects timestamp in seconds
    }

    return 0; // dynamo will ignore this value - won't remove automatically by ttl feature
  }

  static getCompositeKey(status: string, type: string, subType: string) {
    return `${status}|${type}|${subType}`;
  }

  static userHasAccess(ctx: IContext, jobRecord?: IJobRecord) {
    const byUser = AccessChecker.callerHasAccess(ctx.user, { roles: [RoleCode.FM] })
      ? null
      : ctx.user.ID;

    if (
      !jobRecord ||
      jobRecord.orgID !== ctx.user.orgID ||
      (byUser && byUser !== jobRecord.requestedByUser)
    ) {
      throw ApiResponse.notFound();
    }
  }
}
