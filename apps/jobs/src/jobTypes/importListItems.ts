import { Forms } from "@core/center-sdk";
import { Time, Utils, type Api, type IContext } from "@core/common";
import { ApiResponse, Validators } from "@core/service";

import { ListItems } from "../ImportListItems";
import { JobUtils } from "../jobUtils";
import { SNSPublisher } from "../SNSPublisher";
import { JobStatus, ScheduledJobType, type IJobRecord } from "../types";
import JobRecordHandler, { type HandleJobInput } from "./JobRecordHandler";

const swagger = require("../swagger.json");

type IRequest = Api.IRequest;

export class ImportListItems extends JobRecordHandler {
  jobType: ScheduledJobType = ScheduledJobType.verifyListItems;

  async handleJob(ctx: IContext, { jobID, job }: HandleJobInput): Promise<void> {
    try {
      if (job.status === JobStatus.pending) {
        await JobRecordHandler.updateJob(ctx, {
          jobID,
          status: JobStatus.active,
        });
        if (job.subType === "verify") {
          const response = await ListItems.verifyListItemsFile(ctx, {
            fileName: job.data.fileName,
            bucket: job.data.bucket,
            expenseTypesImport: job.data.expenseTypesImport,
          });
          if (
            response.importListItemsWithVisibilityRules !==
            job.data.importListItemsWithVisibilityRules
          ) {
            job.data = {
              ...job.data,
              importListItemsWithVisibilityRules: response.importListItemsWithVisibilityRules,
            };
            ctx.logger.verbose(
              `Update importListItemsWithVisibilityRules flag from ${job.data.importListItemsWithVisibilityRules} to ${response.importListItemsWithVisibilityRules}.`,
            );
            await JobUtils.updateJobRecord(ctx, job);
          }
          if (job.data.sftp) {
            await SNSPublisher.publishStartCustomListImport(ctx, {
              fileName: job.data.fileName,
              bucket: job.data.bucket,
              orgID: job.data.orgID,
              fieldID: job.data.fieldID,
              eventTime: job.data.eventTime,
              importListItemsWithVisibilityRules: response.importListItemsWithVisibilityRules,
              deactivateExistingItems: job.data.deactivateExistingItems,
            });
          }
        } else {
          await ListItems.importListItems(ctx, {
            fileName: job.data.fileName,
            fieldID: job.data.fieldID,
            deactivateExistingItems: job.data.deactivateExistingItems,
            bucket: job.data.bucket,
            expenseTypesImport: job.data.expenseTypesImport,
            importListItemsWithVisibilityRules: job.data.importListItemsWithVisibilityRules,
            deactivateVisibilityRules: job.data.deactivateVisibilityRules,
          });
          if (job.data.sftp) {
            await SNSPublisher.publishCompletedCustomListImport(ctx, {
              fileName: job.data.fileName,
              bucket: job.data.bucket,
              orgID: job.data.orgID,
              eventTime: job.data.eventTime,
              deactivateExistingItems: job.data.deactivateExistingItems,
            });
          }
        }
        await JobRecordHandler.updateJob(ctx, {
          jobID,
          status: JobStatus.complete,
        });
      }
    } catch (err) {
      if (job.data.sftp) {
        await SNSPublisher.publishFailedCustomListImport(ctx, {
          fileName: job.data.fileName,
          bucket: job.data.bucket,
          orgID: job.data.orgID,
          eventTime: job.data.eventTime,
          importListItemsWithVisibilityRules: job.data.importListItemsWithVisibilityRules,
          deactivateExistingItems: job.data.deactivateExistingItems,
        });
      }
      ctx.logger.warn("Something happened in the handleMessage at the import job", { err });
      await JobRecordHandler.updateJob(ctx, {
        jobID,
        status: JobStatus.failed,
        error: err,
      });
      if (job.data.fieldID) {
        const field = await Forms.getExpenseFieldByID(ctx, job.data.fieldID, job.data.orgID);
        if (field.importStartedDateTime) {
          ctx.logger.verbose("Resetting import start date...");
          await Forms.updateField(ctx, {
            fieldID: job.data.fieldID,
            updates: { importStartedDateTime: null, importedDateTime: Time.now() },
            orgID: job.data.orgID,
          });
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
      swagger.definitions.ImportListItemsRequest,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);
    ctx.logger.verbose("Start import job request with body: ", { body });

    const { fieldID } = body;
    const { fileName } = body;
    const { type } = body;
    const deactivateExistingItems = body.deactivateExistingItems || false;
    const deactivateVisibilityRules = body.deactivateVisibilityRules ?? deactivateExistingItems;
    const { bucket } = body;
    const { sftp } = body;
    const { eventTime } = body;
    const { expenseTypesImport } = body;
    const importListItemsWithVisibilityRules = body.importListItemsWithVisibilityRules || false;

    //  2. Create Job Record
    const key = Utils.newID();
    const jobRecord: IJobRecord = {
      orgID,
      timeStamp: Time.now(),
      key,
      childJobKey: key,
      status: JobStatus.pending,
      type: ScheduledJobType.verifyListItems,
      subType: type,
      requestedByUser: userID,
      // @ts-expect-error TS2322
      requestID: ctx.requestID,
      isDeleted: false,
      data: {
        orgID,
        fieldID,
        fileName,
        deactivateExistingItems,
        deactivateVisibilityRules,
        bucket,
        sftp,
        eventTime,
        expenseTypesImport,
        importListItemsWithVisibilityRules,
      },
      // @ts-expect-error TS2322
      compositeKey: null, // persistJob will set this as status|type|subType
    };

    ctx.logger.verbose(`Saving job record: ${jobRecord.key}`, { jobRecord });
    await JobUtils.persistJob(jobRecord, ctx);

    return ApiResponse.ok({ ID: jobRecord.key });
  }

  static getStatus(jobRecord: IJobRecord) {
    return ApiResponse.ok({
      ID: jobRecord.key,
      status: jobRecord.status,
      error: JSON.stringify(jobRecord.error),
      importListItemsWithVisibilityRules: !!jobRecord.data?.importListItemsWithVisibilityRules,
    });
  }
}
