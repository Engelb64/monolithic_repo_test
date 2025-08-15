import { CIDError, Time, Utils, type Api, type IContext } from "@core/common";
import { getDBClient } from "@core/dynamodb";
import { ApiResponse, Validators } from "@core/service";

import { JobUtils } from "../jobUtils";
import { SNSPublisher } from "../SNSPublisher";
import { ImportJobSteps, JobStatus, ScheduledJobType, type IJobRecord } from "../types";
import { Users } from "../Users";
import JobRecordHandler, { type HandleJobInput } from "./JobRecordHandler";

const swagger = require("../swagger.json");

type IRequest = Api.IRequest;

export class ImportUsers extends JobRecordHandler {
  snsTopics: string[] = ["eventbus-job-create", "eventbus-job-update"];
  jobType: ScheduledJobType = ScheduledJobType.importUsers;

  async handleJob(ctx: IContext, { message, jobID, job }: HandleJobInput): Promise<void> {
    let importResponse;

    try {
      if (job.status === JobStatus.pending) {
        await JobRecordHandler.updateJob(ctx, {
          jobID,
          status: JobStatus.active,
        });

        if (job.subType === "verify") {
          try {
            await Users.verifyUsersFile(ctx, job);
          } catch (err) {
            if (job.data.sftp) {
              try {
                // @ts-expect-error TS18046
                await (err.body?.message ===
                "Invalid request. The file contains invalid data. Please correct the data and try again."
                  ? SNSPublisher.publishStartUsersImport(ctx, {
                      fileName: job.data.fileName,
                      bucket: job.data.bucket,
                      orgID: job.data.orgID,
                      removeErrorFile: true,
                      eventTime: job.data.eventTime,
                    })
                  : SNSPublisher.publishFailedUsersFileVerification(ctx, {
                      fileName: job.data.fileName,
                      bucket: job.data.bucket,
                      orgID: job.data.orgID,
                      eventTime: job.data.eventTime,
                    }));
              } catch (snsErr) {
                ctx.logger.warn("Failed to send sns event after users import", { snsErr });
              }
            }
            throw err;
          }
          if (job.data.sftp) {
            await SNSPublisher.publishStartUsersImport(ctx, {
              fileName: job.data.fileName,
              bucket: job.data.bucket,
              orgID: job.data.orgID,
              removeErrorFile: false,
              eventTime: job.data.eventTime,
            });
          }
          await JobRecordHandler.updateJob(ctx, {
            jobID,
            status: JobStatus.complete,
          });
        }
        if (job.subType === "importUsers") {
          importResponse = await Users.importUsers(ctx, job);
        }
      } else {
        if (
          job.subType === "importUsers" &&
          job.data.sftp &&
          (message.data.status === JobStatus.complete ||
            message.data.status === JobStatus.completeWithWarning)
        ) {
          await ImportUsers.handleSftpJobResponse(job, message, ctx);
        }
        await JobRecordHandler.updateJob(ctx, {
          jobID,
          status: message.data.status || job.status,
          error: message.data.error,
          data: message.data.data,
        });
      }
    } catch (err) {
      ctx.logger.warn("Something happened in the handleMessage at the import job", {
        error: CIDError.exposeErrorProperties(err),
      });
      await JobRecordHandler.updateJob(ctx, {
        jobID,
        status: JobStatus.failed,
        error: err,
        data: {
          usersCount: job.subType == "verify" ? 0 : importResponse?.usersCount,
        },
      });
    }
  }

  static getStatus(jobRecord: IJobRecord) {
    return ApiResponse.ok({
      ID: jobRecord.key,
      type: jobRecord.type,
      subType: jobRecord.subType,
      status: jobRecord.status,
      operations: jobRecord.data?.operations,
      usersCount: jobRecord.data?.usersCount,
      error: JSON.stringify(jobRecord.error),
    });
  }

  static async handleSftpJobResponse(job: IJobRecord, message: any, ctx: IContext): Promise<any> {
    if (ImportUsers.isSftpImportFinished(job, message.data.status)) {
      const importOperation = job.data.operations.find((item) => item.name === "importUsers");
      const importDefaultApproverOperation = job.data.operations.find(
        (item) => item.name === "importDefaultApprover",
      );
      const orderCardsOperation = job.data.operations.find((item) => item.name === "orderCards");
      if (
        (importOperation?.status === JobStatus.completeWithWarning &&
          importOperation?.response?.downloadURI) ||
        (importDefaultApproverOperation?.status === JobStatus.completeWithWarning &&
          importDefaultApproverOperation?.response?.downloadURI) ||
        (orderCardsOperation?.status === JobStatus.completeWithWarning &&
          orderCardsOperation?.response?.downloadURI)
      ) {
        await SNSPublisher.publishCompletedUsersImport(ctx, {
          fileName: job.data.fileName,
          bucket: job.data.bucket,
          status: "failed",
          orgID: job.data.orgID,
          eventTime: job.data.eventTime,
          cardResponse: !!orderCardsOperation?.response?.downloadURI,
        });
      } else if (importOperation.status === JobStatus.complete) {
        ctx.logger.verbose("Sftp user import send success completed event");
        await SNSPublisher.publishCompletedUsersImport(ctx, {
          fileName: job.data.fileName,
          bucket: job.data.bucket,
          status: "completed",
          orgID: job.data.orgID,
          eventTime: job.data.eventTime,
        });
      }
    } else if ((message.data.status || job.status) === JobStatus.failed) {
      ctx.logger.warn("Sftp user import send failed event");
      await SNSPublisher.publishFailedUsersFileVerification(ctx, {
        fileName: job.data.fileName,
        bucket: job.data.bucket,
        orgID: job.data.orgID,
        eventTime: job.data.eventTime,
      });
    }
  }

  static isSftpImportFinished(job: IJobRecord, status: JobStatus): boolean {
    const importOperation = job.data.operations.find((item) => item.name === "importUsers");
    const importDefaultApproverOperation = job.data.operations.find(
      (item) => item.name === "importDefaultApprover",
    );
    const orderCardsOperation = job.data.operations.find((item) => item.name === "orderCards");

    return (
      (status || job.status) === JobStatus.complete ||
      ((importOperation.status === JobStatus.complete ||
        importOperation.status === JobStatus.completeWithWarning) &&
        (importDefaultApproverOperation.status === JobStatus.complete ||
          importDefaultApproverOperation.status === JobStatus.completeWithWarning) &&
        (orderCardsOperation.status === JobStatus.complete ||
          orderCardsOperation.status === JobStatus.completeWithWarning ||
          orderCardsOperation.status === JobStatus.noOperation))
    );
  }

  static async startImport(request: IRequest, ctx: IContext): Promise<any> {
    //  1. Get required information
    const { orgID, ID: userID } = ctx.user;
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(
      body,
      swagger.definitions.ImportUsersRequest,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);
    ctx.logger.verbose("Start import users job request with body: ", { body });

    const { fileName } = body;
    const { type } = body;
    const bucket = body.bucket || null;
    const sftp = body.sftp || false;
    const { eventTime } = body;
    const deactivateExistingItems = body.deactivateExistingItems || false;
    if (type === "importUsers") {
      const keyValuePairs = {
        orgID,
        compositeKey: "active|importUsers|importUsers",
      };
      const allActiveJobs: IJobRecord[] = await getDBClient(ctx).read("Jobs", {
        indexName: "orgID-compositeKey-index",
        key: keyValuePairs,
        filter: {
          isDeleted: false,
        },
      });

      const activeJobs = allActiveJobs?.reduce(
        (acc, job) => {
          const timeRange = Date.now() - new Date(job.timeStamp).getTime();
          const timeLimit = 60 * 60 * 1000;
          if (timeRange < timeLimit) {
            acc.latest.push(job);
          } else {
            acc.outdated.push(job);
          }
          return acc;
        },
        { outdated: [] as IJobRecord[], latest: [] as IJobRecord[] },
      );
      for (const job of activeJobs.outdated) {
        job.status = JobStatus.failed;
        job.error = "Outdated";
        await JobUtils.updateJobRecord(ctx, job);
      }
      if (activeJobs.latest.length) {
        ctx.logger.verbose("Found active jobs in org: ", {
          orgID,
          activeJobsCount: allActiveJobs.length,
        });
        if (sftp) {
          ctx.logger.warn(
            `There is an active import in your organization. ${fileName} sent via sftp can not be processed`,
          );
        }
        throw ApiResponse.invalidRequest(
          "There is an active import in your organization. Please try again in a few minutes.",
          true,
        );
      }
    }

    const operations = [
      {
        ID: Utils.newID(),
        name: ImportJobSteps.importUsers,
        status: JobStatus.pending,
        response: null,
      },
      {
        ID: Utils.newID(),
        name: ImportJobSteps.processDelegates,
        status: JobStatus.pending,
        response: null,
      },
      {
        ID: Utils.newID(),
        name: ImportJobSteps.importDefaultApprover,
        status: JobStatus.pending,
        response: null,
      },
      {
        ID: Utils.newID(),
        userID,
        name: ImportJobSteps.createTmcUsers,
        status: JobStatus.pending,
        response: null,
      },
      {
        ID: Utils.newID(),
        userID,
        name: ImportJobSteps.updateTmcUsers,
        status: JobStatus.pending,
        response: null,
      },
      {
        ID: Utils.newID(),
        userID,
        name: ImportJobSteps.updateUsersData,
        status: JobStatus.pending,
        response: null,
      },
      {
        ID: Utils.newID(),
        name: ImportJobSteps.orderCards,
        status: JobStatus.pending,
        progress: { ordered: 0, errored: 0, total: 0 },
        response: null,
      },
      {
        ID: Utils.newID(),
        userID,
        name: ImportJobSteps.updateCardsData,
        status: JobStatus.pending,
        response: null,
      },
      {
        ID: Utils.newID(),
        userID,
        name: ImportJobSteps.processEmail,
        status: JobStatus.pending,
        response: null,
      },
    ];

    //  2. Create Job Record
    const key = Utils.newID();
    const jobRecord: IJobRecord = {
      orgID,
      timeStamp: Time.now(),
      key,
      childJobKey: key,
      status: JobStatus.pending,
      type: ScheduledJobType.importUsers,
      subType: type,
      requestedByUser: userID,
      // @ts-expect-error TS2322
      requestID: ctx.requestID,
      isDeleted: false,
      data: { orgID, fileName, deactivateExistingItems, usersCount: 0, bucket, sftp, eventTime },
      // @ts-expect-error TS2322
      compositeKey: null, // persistJob will set this as status|type|subType
    };
    type === "importUsers" && (jobRecord.data.operations = operations);

    ctx.logger.verbose(`Saving job record: ${jobRecord.key}`);
    await JobUtils.persistJob(jobRecord, ctx);

    return ApiResponse.ok({ ID: jobRecord.key });
  }
}
