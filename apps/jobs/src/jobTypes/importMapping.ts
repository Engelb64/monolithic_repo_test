import { Time, Utils, type Api, type IContext } from "@core/common";
import { ApiResponse, Validators } from "@core/service";

import { JobUtils } from "../jobUtils";
import { MappingRules } from "../MappingRuleItems";
import { SNSPublisher } from "../SNSPublisher";
import { JobStatus, ScheduledJobType, type IJobRecord } from "../types";
import JobRecordHandler, { type HandleJobInput } from "./JobRecordHandler";

const swagger = require("../swagger.json");

type IRequest = Api.IRequest;

export class ImportMapping extends JobRecordHandler {
  jobType: ScheduledJobType = ScheduledJobType.verifyMappingRuleItems;

  async handleJob(ctx: IContext, { jobID, job }: HandleJobInput): Promise<void> {
    try {
      if (job.status === JobStatus.pending) {
        await JobRecordHandler.updateJob(ctx, {
          jobID,
          status: JobStatus.active,
        });
        if (job.subType === "verify") {
          await MappingRules.verifyMappingRuleItemsFile(ctx, {
            fileName: job.data.fileName,
            ruleID: job.data.ruleID,
            bucket: job.data.bucket,
          });

          if (job.data.sftp) {
            await SNSPublisher.publishStartImportMappingRules(ctx, {
              fileName: job.data.fileName,
              bucket: job.data.bucket,
              orgID: job.data.orgID,
              ruleID: job.data.ruleID,
              removeErrorFile: false,
              eventTime: job.data.eventTime,
              deactivateExistingItems: job.data.deactivateExistingItems,
            });
          }
        } else {
          await MappingRules.importMappingRuleItems(ctx, {
            fileName: job.data.fileName,
            ruleID: job.data.ruleID,
            deactivateExistingItems: job.data.deactivateExistingItems,
            bucket: job.data.bucket,
          });

          if (job.data.sftp) {
            await SNSPublisher.publishCompletedImportMappingRules(ctx, {
              fileName: job.data.fileName,
              bucket: job.data.bucket,
              status: "completed",
              orgID: job.data.orgID,
              ruleID: job.data.ruleID,
              eventTime: job.data.eventTime,
            });
          }
        }
        await JobRecordHandler.updateJob(ctx, {
          jobID,
          status: JobStatus.complete,
        });
      }
    } catch (error) {
      ctx.logger.error("Something happened in the handleMessage at the import job", { error });
      await JobRecordHandler.updateJob(ctx, {
        jobID,
        status: JobStatus.failed,
        error,
      });
      if (job.data.sftp) {
        try {
          // @ts-expect-error TS18046
          await (Object.prototype.hasOwnProperty.call(error.body, "downloadURI")
            ? SNSPublisher.publishCompletedImportMappingRules(ctx, {
                fileName: job.data.fileName,
                bucket: job.data.bucket,
                status: "failed",
                orgID: job.data.orgID,
                ruleID: job.data.ruleID,
                eventTime: job.data.eventTime,
              })
            : SNSPublisher.publishFailedMappingRulesFileVerification(ctx, {
                fileName: job.data.fileName,
                bucket: job.data.bucket,
                orgID: job.data.orgID,
                ruleID: job.data.ruleID,
                eventTime: job.data.eventTime,
              }));
        } catch (snsErr) {
          ctx.logger.warn("Failed to send sns event after mapping import", { snsErr });
        }
      }
    }
  }

  static async startImport(request: IRequest, ctx: IContext): Promise<any> {
    //  1. Get required information
    const { orgID, ID: userID } = ctx.user;
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(
      body,
      swagger.definitions.ImportRuleItemsRequest,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);
    ctx.logger.verbose("Start import job request with body: ", { body });

    const bucket = body.bucket || null;
    const sftp = body.sftp || false;
    const { eventTime } = body;
    const { ruleID } = body;
    const { fileName } = body;
    const { type } = body;
    const deactivateExistingItems = body.deactivateExistingItems || false;

    //  2. Create Job Record
    const key = Utils.newID();
    const jobRecord: IJobRecord = {
      orgID,
      timeStamp: Time.now(),
      key,
      childJobKey: key,
      status: JobStatus.pending,
      type: ScheduledJobType.verifyMappingRuleItems,
      subType: type,
      requestedByUser: userID,
      // @ts-expect-error TS2322
      requestID: ctx.requestID,
      isDeleted: false,
      data: { orgID, ruleID, fileName, deactivateExistingItems, bucket, sftp, eventTime },
      // @ts-expect-error TS2322
      compositeKey: null,
    };

    ctx.logger.verbose(`Saving job record: ${jobRecord.key}`, { jobRecord });
    await JobUtils.persistJob(jobRecord, ctx);

    return ApiResponse.ok({ ID: jobRecord.key });
  }
}
