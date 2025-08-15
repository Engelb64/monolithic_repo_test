import { parseIfJSON, Time, Utils, type Api, type IContext } from "@core/common";
import { ApiResponse, Validators } from "@core/service";

import { CostCenters } from "../ImportCostCenters";
import { JobUtils } from "../jobUtils";
import { SNSPublisher } from "../SNSPublisher";
import { JobStatus, ScheduledJobType, type IJobRecord } from "../types";
import JobRecordHandler, { type HandleJobInput } from "./JobRecordHandler";

const swagger = require("../swagger.json");

type IRequest = Api.IRequest;

export class ImportCostCenters extends JobRecordHandler {
  jobType: ScheduledJobType = ScheduledJobType.importCostCenters;

  async handleJob(ctx: IContext, { jobID, job }: HandleJobInput): Promise<void> {
    try {
      if (job.status === JobStatus.pending) {
        await JobRecordHandler.updateJob(ctx, {
          jobID,
          status: JobStatus.active,
        });
        if (job.subType === "verify") {
          try {
            await CostCenters.verifyCostCentersFile(ctx, job.data.fileName, job.data.bucket);
          } catch (err) {
            if (job.data.sftp) {
              try {
                // @ts-expect-error TS18046
                await (parseIfJSON(err.body)?.downloadURI
                  ? SNSPublisher.publishStartCostCentersImport(ctx, {
                      fileName: job.data.fileName,
                      bucket: job.data.bucket,
                      orgID: job.data.orgID,
                      eventTime: job.data.eventTime,
                    })
                  : SNSPublisher.publishFailedCostCentersFileVerification(ctx, {
                      fileName: job.data.fileName,
                      bucket: job.data.bucket,
                      orgID: job.data.orgID,
                      eventTime: job.data.eventTime,
                    }));
              } catch (snsErr) {
                ctx.logger.error("Sftp cost centers verification failed", { error: snsErr });
              }
            }
            throw err;
          }
          await JobRecordHandler.updateJob(ctx, {
            jobID,
            status: JobStatus.complete,
          });

          if (job.data.sftp) {
            await SNSPublisher.publishStartCostCentersImport(ctx, {
              fileName: job.data.fileName,
              bucket: job.data.bucket,
              orgID: job.data.orgID,
              eventTime: job.data.eventTime,
            });
          }
        } else {
          const importResponse = await CostCenters.importCostCenters(ctx, {
            fileName: job.data.fileName,
            deactivateExistingItems: job.data.deactivateExistingItems,
            bucket: job.data.bucket,
          });
          await JobRecordHandler.updateJob(ctx, {
            jobID,
            status: JobStatus.complete,
            data: {
              costCentersCount: importResponse.costCentersCount,
            },
          });
          if (job.data.sftp) {
            try {
              await SNSPublisher.publishCompletedCostCentersImport(ctx, {
                fileName: job.data.fileName,
                bucket: job.data.bucket,
                status: "completed",
                orgID: job.data.orgID,
                eventTime: job.data.eventTime,
              });
            } catch (error) {
              ctx.logger.error("Sftp cost centers publishCompletedCostCentersImport failed", {
                error,
              });
            }
          }
        }
      }
    } catch (error) {
      ctx.logger.error("Something happened in the handleMessage at the import job", { error });
      await JobRecordHandler.updateJob(ctx, {
        jobID,
        status: JobStatus.failed,
        error,
        data: {
          // @ts-expect-error TS18046
          costCentersCount: job.subType == "verify" ? 0 : error.body?.costCentersCount,
        },
      });
      if (job.data.sftp && job.subType === "importCostCenters") {
        // @ts-expect-error TS18046
        await (parseIfJSON(error.body)?.downloadURI
          ? SNSPublisher.publishCompletedCostCentersImport(ctx, {
              fileName: job.data.fileName,
              bucket: job.data.bucket,
              status: "failed",
              orgID: job.data.orgID,
              eventTime: job.data.eventTime,
            })
          : SNSPublisher.publishFailedCostCentersFileVerification(ctx, {
              fileName: job.data.fileName,
              bucket: job.data.bucket,
              orgID: job.data.orgID,
              eventTime: job.data.eventTime,
            }));
      }
    }
  }

  static async startImport(request: IRequest, ctx: IContext): Promise<any> {
    //  1. Get required information
    const { orgID, ID: userID } = ctx.user;
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(
      body,
      swagger.definitions.ImportCostCenterRequest,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);
    ctx.logger.verbose("Start import job request with body: ", { body });

    const { fileName } = body;
    const { type } = body;
    const bucket = body.bucket || null;
    const sftp = !!body.sftp;
    const deactivateExistingItems = body.deactivateExistingItems || false;
    const eventTime = body.eventTime || null;

    //  2. Create Job Record

    const key = Utils.newID();

    const jobRecord: IJobRecord = {
      orgID,
      timeStamp: Time.now(),
      key,
      childJobKey: key,
      status: JobStatus.pending,
      type: ScheduledJobType.importCostCenters,
      subType: type,
      requestedByUser: userID,
      // @ts-expect-error TS2322
      requestID: ctx.requestID,
      isDeleted: false,
      data: {
        orgID,
        fileName,
        deactivateExistingItems,
        costCentersCount: 0,
        bucket,
        sftp,
        eventTime,
      },
      // @ts-expect-error TS2322
      compositeKey: null,
    };

    ctx.logger.verbose(`Saving job record: ${jobRecord.key}`, { jobRecord });

    await JobUtils.persistJob(jobRecord, ctx);

    return ApiResponse.ok({ ID: jobRecord.key });
  }

  static getStatus(jobRecord: IJobRecord) {
    return ApiResponse.ok({
      ID: jobRecord.key,
      status: jobRecord.status,
      costCentersCount: jobRecord.data.costCentersCount,
      error: JSON.stringify(jobRecord.error),
    });
  }
}
