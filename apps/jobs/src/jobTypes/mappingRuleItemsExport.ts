import { Time, Utils, type Api, type IContext } from "@core/common";
import { ApiResponse } from "@core/service";

import { JobUtils } from "../jobUtils";
import { MappingRules } from "../MappingRuleItems";
import { JobStatus, ScheduledJobType, type IJobRecord } from "../types";
import JobRecordHandler, { type HandleJobInput } from "./JobRecordHandler";

export class MappingRuleItemsExport extends JobRecordHandler {
  jobType: ScheduledJobType = ScheduledJobType.exportRuleItems;

  async handleJob(ctx: IContext, { jobID, job }: HandleJobInput): Promise<void> {
    try {
      if (job.status === JobStatus.pending) {
        await JobRecordHandler.updateJob(ctx, {
          jobID,
          status: JobStatus.active,
        });
        const { downloadURI } = await MappingRules.exportRuleItems(ctx, job.data.ruleID);
        await JobRecordHandler.updateJob(ctx, {
          jobID,
          status: JobStatus.complete,
          data: { downloadURI },
        });
      }
    } catch (error) {
      ctx.logger.error("Something happened in the handleMessage at the export job", { error });
      await JobRecordHandler.updateJob(ctx, {
        jobID,
        status: JobStatus.failed,
        error,
      });
    }
  }

  static async startExport(request: Api.IRequest, ctx: IContext): Promise<any> {
    // 1. Get required information
    const { orgID, ID: userID } = ctx.user;
    const ruleID = request?.queryParams?.ruleid || null;
    // 2. Create Job Record
    const key = Utils.newID();

    const jobRecord: IJobRecord = {
      orgID,
      timeStamp: Time.now(),
      key,
      childJobKey: key,
      status: JobStatus.pending,
      type: ScheduledJobType.exportRuleItems,
      subType: "export",
      requestedByUser: userID,
      // @ts-expect-error TS2322
      requestID: ctx.requestID,
      data: { orgID, ruleID },
      // @ts-expect-error TS2322
      compositeKey: null,
    };

    ctx.logger.verbose(`Saving job record: ${jobRecord.key}`);

    await JobUtils.persistJob(jobRecord, ctx);

    return ApiResponse.ok({ ID: jobRecord.key });
  }

  static getStatus(jobRecord: IJobRecord) {
    return ApiResponse.ok({
      ID: jobRecord.key,
      status: jobRecord.status,
      downloadURI: jobRecord.data.downloadURI,
      error: JSON.stringify(jobRecord.error),
    });
  }
}
