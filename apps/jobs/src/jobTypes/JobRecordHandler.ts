import type { IContext } from "@core/common";
import { ApiResponse } from "@core/service";

import { JobUtils } from "../jobUtils";
import {
  JobStatus,
  type HandleSNSMessageInput,
  type IJobRecord,
  type ISNSEventHandler,
  type ScheduledJobType,
} from "../types";

export type HandleJobInput = {
  job: IJobRecord;
  jobID: string;
  message: any;
  snsMessage: string;
};

export type UpdateJobInput = {
  jobID: string;
  status: JobStatus;
  data?: any;
  error?: any;
};

export default abstract class JobRecordHandler implements ISNSEventHandler {
  snsTopics: string[] = ["eventbus-job-create"];

  abstract jobType: ScheduledJobType;

  async handleSNSMessage(
    ctx: IContext,
    { snsMessage, message, jobRecords }: HandleSNSMessageInput,
  ): Promise<void> {
    const jobID: string = message.data.ID || message.data.key;
    const [job] = jobRecords;
    if (!job) {
      ctx.logger.verbose("Job not found. Ignoring", { jobID });
      return;
    }

    if (job.type !== this.jobType) {
      ctx.logger.verbose(`Job is not of type ${this.jobType}. Ignoring`, {
        jobType: this.jobType,
        job,
      });
      return;
    }

    // @ts-expect-error TS18048
    const lifetime = ctx.lambdaContext.getRemainingTimeInMillis() - 30000;
    const timerId = setTimeout(
      () =>
        JobRecordHandler.updateJob(ctx, {
          jobID,
          status: JobStatus.failed,
          error: {
            message: "Server timeout. Terminating job",
          },
        }),
      lifetime,
    );

    try {
      await this.handleJob(ctx, {
        snsMessage,
        message,
        jobID,
        job,
      });
    } finally {
      clearTimeout(timerId);
    }
  }

  abstract handleJob(
    ctx: IContext,
    { snsMessage, message, jobID, job }: HandleJobInput,
  ): Promise<void>;

  static async updateJob(
    ctx: IContext,
    { jobID, status, error, data }: UpdateJobInput,
  ): Promise<any> {
    const job = await JobUtils.getJobByID(ctx, jobID);
    if (!job) {
      throw ApiResponse.notFound("Job not found");
    }

    if (Object.values(JobStatus).includes(status)) {
      job.status = status;
      if (error && status === JobStatus.failed) job.error = error;
      if (data) job.data = { ...job.data, ...data };

      await JobUtils.updateJobRecord(ctx, job);

      return job;
    } else {
      throw ApiResponse.invalidParameter("status");
    }
  }
}
