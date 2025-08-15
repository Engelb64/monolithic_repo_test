import type { S3 } from "aws-sdk";
import _ from "lodash";

import { AccessChecker, RoleCode, Utils, type Api, type IContext } from "@core/common";
import { getDBClient } from "@core/dynamodb";
import { ApiResponse } from "@core/service";

import { JobUtils } from "../jobUtils";
import {
  DateType,
  ExportFormat,
  JobStatus,
  jobTypeMap,
  ScheduledJobType,
  type HandleSNSMessageInput,
  type IChangeReportJob,
  type IExpenseChangeReport,
  type IExpenseExportJob,
  type IExportJob,
  type IExportJobResults,
  type IJobRecord,
} from "../types";

type IRequest = Api.IRequest;

const mapDateToStatuses = {
  [DateType.postedDateTime]: [
    "unsubmitted",
    "readyToSubmit",
    "submitted",
    "approved",
    "readyToPost",
  ],
  [DateType.dateTime]: ["unsubmitted", "readyToSubmit", "submitted", "approved", "readyToPost"],
  [DateType.approvedDateTime]: ["approved", "readyToPost"],
  [DateType.lockedDateTime]: ["readyToPost"],
};

export class ExpensesExports {
  static snsTopics: string[] = ["eventbus-reporter-jobstatusupdate"];

  static async handleSNSMessage(
    ctx: IContext,
    { snsMessage, message }: HandleSNSMessageInput,
  ): Promise<void> {

    ctx.logger.info("Processing SNS message for expense export", { 
      jobID: message.data.ID, 
      status: message.data.status,
      progress: message.data.progress,
      error: message.data.error,
      failedExpenses: message.data.failedExpenses 
    });

    ctx.logger.verbose("jobStatusUpdate EventBus event arrived", { snsMessage });
    const jobID = message.data.ID;
    const jobRecord = await JobUtils.getJobByID(ctx, jobID, message.data.childID);

    if (!jobRecord) {
      ctx.logger.warn("Job corresponding to received expensesExports SNS event doesn't exist", {
        jobID,
        childJobID: message.data.childID ?? "<UNDEFINED>",
        snsMessage,
      });
      return;
    }

    await ExpensesExports.updateExportJobRecord(ctx, message.data, jobRecord);
  }

  static async getStatus(jobRecord: IJobRecord, ctx: IContext): Promise<any> {
    // Export jobs
    // Completed jobs must have corresponding results in S3
    if (jobRecord.status === JobStatus.complete) {
      const path = jobRecord.data.result;

      const params: S3.Types.GetObjectRequest = {
        // @ts-expect-error TS18048
        Bucket: ctx.config.buckets.reports,
        Key: path,
      };

      ctx.logger.verbose(`Bucket name ${params.Bucket}...`);
      ctx.logger.verbose(`Listing files in ${path}...`);

      const results: any = {
        ID: jobRecord.key,
        jobType: jobRecord.type,
        timeStamp: jobRecord.timeStamp,
        status: jobRecord.status,
        name: jobRecord.data.name,
        uri: "",
      };

      if (jobRecord.data.failedExpensesCount > 0) {
        results.failedExpensesCount = jobRecord.data.failedExpensesCount;
        results.warning = `Export completed but ${jobRecord.data.failedExpensesCount} expenses were excluded due to errors`;
        
        if (jobRecord.data.failedExpenses) {
          results.excludedExpenseIDs = jobRecord.data.failedExpenses.map((exp: any) => exp.expenseID);
        }
      }

      if (jobRecord.data.warning) {
        results.warning = jobRecord.data.warning;
      }

      const uri = await JobUtils.getObjectSignedUrl(
        ctx,
        params,
        `Failed to get signed URL for ${jobRecord.key}`,
      );
      results.uri = uri;
      return ApiResponse.ok(results);
    } else if (jobRecord.status === JobStatus.completeWithWarning) {
      
      const response: any = {
        ID: jobRecord.key,
        timeStamp: jobRecord.timeStamp,
        jobType: jobRecord.type,
        status: jobRecord.status,
        warning: jobRecord.data.warning,
      };

      if (jobRecord.data.failedExpensesCount > 0) {
        response.failedExpensesCount = jobRecord.data.failedExpensesCount;
        response.excludedExpenseIDs = jobRecord.data.failedExpenses?.map((exp: any) => exp.expenseID) || [];
      }

      return ApiResponse.ok(response);
      
    } else if (jobRecord.status === JobStatus.pending) {
      return ApiResponse.ok({
        ID: jobRecord.key,
        timeStamp: jobRecord.timeStamp,
        status: jobRecord.status,
        jobType: jobRecord.type,
        expenseExportProgress: jobRecord.data.progress,
      });
    } else {
      return ApiResponse.ok({
        ID: jobRecord.key,
        timeStamp: jobRecord.timeStamp,
        status: jobRecord.status,
        jobType: jobRecord.type,
      });
    }
  }

  static async getExports(request: IRequest, ctx: IContext): Promise<any> {
    const orgID = JobUtils.getOrgID(request, ctx);
    const byUser = AccessChecker.callerHasAccess(ctx.user, { roles: [RoleCode.FM] })
      ? null
      : ctx.user.ID;

    ctx.logger.verbose(`Getting jobs for org ${orgID}`);

    const jobRecords: IJobRecord[] = await JobUtils.getJobsInOrg(
      ctx,
      orgID,
      "exports, changereports, insights",
    );

    let jobs: IExpenseExportJob[] = jobRecords
      .filter((job) => {
        const isCorrectStatus = !["failed", "noOperation", "pending"].includes(job.status);
        const isCorrectUser = !byUser || job.requestedByUser === byUser;
        return isCorrectStatus && isCorrectUser;
      })
      .map((job) => ExpensesExports.convertExportAndChangeReports(job));

    jobs = _.orderBy(
      jobs,
      [
        (job) => {
          return job.timeStamp;
        },
      ],
      ["desc"],
    );

    // @ts-expect-error TS2345
    return ApiResponse.pagedCollection(request.requestURI, jobs, 25, ctx);
  }

  static async getExpenseExport(request: IRequest, ctx: IContext): Promise<any> {
    const jobID = request.pathParams?.jobID;
    const byUser = AccessChecker.callerHasAccess(ctx.user, { roles: [RoleCode.FM] })
      ? null
      : ctx.user.ID;

    ctx.logger.verbose(`Getting expense export ${jobID}`);
    if (!jobID) {
      throw ApiResponse.parameterRequired("jobID");
    }

    const exportJob = await JobUtils.getJobByID(ctx, jobID);
    if (
      !exportJob ||
      ![ScheduledJobType.exports, ScheduledJobType.insights].includes(exportJob.type) ||
      (byUser && exportJob.requestedByUser !== byUser)
    ) {
      throw ApiResponse.notFound();
    }

    const jobResponse = ExpensesExports.convertExportAndChangeReports(exportJob);

    ctx.logger.verbose("Preparing job.", { jobResponse });

    if (exportJob.data.result) {
      const path = exportJob.data.result;

      const params: S3.Types.GetObjectRequest = {
        // @ts-expect-error TS18048
        Bucket: ctx.config.buckets.reports,
        Key: path,
      };

      const uri = await JobUtils.getObjectSignedUrl(
        ctx,
        params,
        `Failed to get signed URL for ${jobResponse.ID}`,
      );

      jobResponse.changeReports = await ExpensesExports.getChangeReportURIs(
        ctx,
        jobResponse.changeReports,
      );

      delete jobResponse.result;
      jobResponse.uri = uri;
    } else {
      delete jobResponse.uri;
    }

    return ApiResponse.ok(jobResponse);
  }

  private static async getChangeReportURIs(ctx: IContext, changeReports: IExpenseChangeReport[]) {
    const getURIs = changeReports.map((changeReport: IExpenseChangeReport) => {
      return ExpensesExports.getChangeReportURI(ctx, changeReport);
    });

    ctx.logger.verbose(`Getting ${getURIs.length} change report URIs`);

    return Promise.all(getURIs);
  }

  private static async getChangeReportURI(
    ctx: IContext,
    changeReport: IExpenseChangeReport,
  ): Promise<IExpenseChangeReport> {
    const { result } = changeReport;

    if (!result) {
      // delete changeReport.result;
      return changeReport;
    }

    const signedURLParams: S3.Types.GetObjectRequest = {
      // @ts-expect-error TS2322
      Bucket: ctx.config.buckets.reports,
      Key: result,
    };

    const uri = await JobUtils.getObjectSignedUrl(
      ctx,
      signedURLParams,
      `Failed to recover URI, ${JSON.stringify(signedURLParams)}`,
    );
    changeReport.uri = uri;

    ctx.logger.verbose(`Got URI, ${uri}`, { changeReport });

    delete changeReport.result;
    return changeReport;
  }

  private static convertExportAndChangeReports(record: IJobRecord): IExpenseExportJob {
    const response = ExpensesExports.convertToResponse(record);
    let changeReports = _.filter(
      record.data.changeReports,
      (report) => report.status === JobStatus.complete,
    );

    if (changeReports) {
      changeReports = _.orderBy(changeReports, ["timeStamp"], ["desc"]);
      const convertedChangeReports = changeReports.map((report) =>
        ExpensesExports.convertToChangeReport(report),
      );

      response.changeReports = convertedChangeReports;
    } else {
      response.changeReports = [];
    }

    return response;
  }

  private static convertToResponse({
    data,
    status,
    timeStamp,
    type,
    key,
  }: IJobRecord): IExpenseExportJob {
    return {
      ...data,
      status,
      timeStamp,
      jobType: jobTypeMap[type],
      ID: key,
    };
  }

  // Make changeCount -1 for old data which is missing this field
  private static convertToChangeReport({
    childJobKey,
    timeStamp,
    data: { result, changeCount = -1 },
  }: IJobRecord): IExpenseChangeReport {
    return {
      ID: childJobKey,
      changeCount,
      timeStamp,
      result,
    };
  }

  static async startExtractExpensesJob(request: IRequest, ctx: IContext): Promise<any> {
    const { orgID, ID: userID } = ctx.user;
    const body = request.requestBody;
    if (!body.start && !body.end) {
      throw ApiResponse.invalidRequest("You must provide start and end date.");
    }
    const fileFormat = body?.format ?? ExportFormat.csv;
    const filterByDate = body?.filterByDate ?? DateType.postedDateTime;
    const isOOP = body?.isOOP;
    const expenseStatuses = body?.expenseStatuses ?? mapDateToStatuses[filterByDate];
    const filter = body?.filter;
    const jobType = body?.jobType ?? ScheduledJobType.exports;
    const viewName = body?.viewName;
    // TODO: Need to remove this conditions after implementing CV3-12621
    if ([ExportFormat.pdf].includes(fileFormat)) {
      throw ApiResponse.notImplemented();
    }
    if (![ExportFormat.csv, ExportFormat.pdf, ExportFormat.xls].includes(fileFormat)) {
      throw ApiResponse.invalidRequest("You must provide valid file format.");
    }
    if (expenseStatuses.some((status) => !mapDateToStatuses[filterByDate].includes(status))) {
      throw ApiResponse.invalidRequest("You must provide valid list of statuses.");
    }
    if (![ScheduledJobType.exports, ScheduledJobType.insights].includes(jobType)) {
      throw ApiResponse.invalidRequest("You must provide valid operation type.");
    }

    const jobInfo: IExportJob = {
      orgID,
      status: JobStatus.pending,
      ID: Utils.newID(),
      timeStamp: new Date().toISOString(),
      type: jobType,
      requestID: ctx.requestID,
      subType: "expenses",
      format: fileFormat,
      filterByDate,
      expenseStatuses,
      startDate: body.start,
      endDate: body.end,
      filePostingDate: body.filePostingDate,
      isDeleted: false,
      name: body.name,
      requestedByUser: userID,
      env: ctx.env.toLowerCase(),
      // @ts-expect-error TS2322
      compositeKey: null, // persistJob will set this as status|type|subType
    };
    if (isOOP !== undefined) {
      jobInfo.isOOP = isOOP;
    }

    if (filter !== undefined && jobType === ScheduledJobType.insights) {
      jobInfo.filter = filter;
    }

    if (viewName && jobType === ScheduledJobType.insights) {
      jobInfo.viewName = viewName;
    }

    const record = await ExpensesExports.asyncPersistExportJob(ctx, jobInfo);

    await JobUtils.sendSQSMessage(ctx, jobInfo);

    return ApiResponse.ok(ExpensesExports.convertToResponse(record));
  }

  static async startChangeReportJob(request: IRequest, ctx: IContext): Promise<any> {
    const { orgID, ID: userID } = ctx.user;
    const jobID = request.pathParams?.jobID;
    const byUser = AccessChecker.callerHasAccess(ctx.user, { roles: [RoleCode.FM] })
      ? null
      : userID;

    if (!jobID) throw ApiResponse.parameterRequired("jobID");

    const parentJob = await JobUtils.getJobByID(ctx, jobID);

    if (
      !parentJob ||
      parentJob.status === JobStatus.noOperation ||
      parentJob.status === JobStatus.pending ||
      parentJob.status === JobStatus.failed ||
      (byUser && parentJob.requestedByUser !== byUser)
    ) {
      const err = `Cannot generate a change report on a job with a status of ${parentJob?.status}`;

      ctx.logger.error(err);
      throw ApiResponse.invalidRequest(err);
    }

    const fileFormat = parentJob.data?.format ?? ExportFormat.csv;
    const filterByDate = parentJob.data?.filterByDate ?? DateType.postedDateTime;
    const isOOP: boolean | undefined = parentJob.data?.isOOP;
    const expenseStatuses = parentJob.data?.expenseStatuses ?? mapDateToStatuses[filterByDate];
    if (
      !_.isNil(isOOP) ||
      ![DateType.postedDateTime, DateType.dateTime].includes(filterByDate) ||
      !_.isEqual(expenseStatuses, mapDateToStatuses[filterByDate]) ||
      parentJob.type === ScheduledJobType.insights
    ) {
      const err = "Cannot generate a change custom report";
      ctx.logger.error(err);
      throw ApiResponse.invalidRequest(err);
    }

    const jobInfo: IChangeReportJob = {
      orgID,
      status: JobStatus.pending,
      ID: jobID,
      timeStamp: new Date().toISOString(),
      type: ScheduledJobType.changeReports,
      requestID: ctx.requestID,
      parentRequestID: parentJob.requestID,
      subType: "expenses",
      format: fileFormat,
      filterByDate,
      isOOP,
      expenseStatuses,
      isDeleted: false,
      startDate: parentJob.data.startDate,
      endDate: parentJob.data.endDate,
      filePostingDate: parentJob.data.filePostingDate,
      name: parentJob.data.name,
      requestedByUser: userID,
      env: ctx.env.toLowerCase(),
      // @ts-expect-error TS2322
      compositeKey: null, // persistJob will set this as status|type|subType
    };

    const record = await ExpensesExports.asyncPersistExportJob(ctx, jobInfo);

    jobInfo.childID = record.childJobKey;

    await JobUtils.updateJobStatus(jobID, JobStatus.pendingChanges, ctx);

    await JobUtils.sendSQSMessage(ctx, jobInfo);

    return ApiResponse.ok({ ID: jobInfo.ID, childID: jobInfo.childID });
  }

  static async removeExport(request: IRequest, ctx: IContext): Promise<any> {
    const { orgID, ID: userID } = ctx.user;
    const jobID = request.pathParams?.jobID;
    const byUser = AccessChecker.callerHasAccess(ctx.user, { roles: [RoleCode.FM] })
      ? null
      : userID;

    if (!jobID) {
      throw ApiResponse.parameterRequired("jobID");
    }

    ctx.logger.verbose(`Getting job with id ${jobID}...`);
    const jobRecord = await JobUtils.getJobByID(ctx, jobID);

    if (!jobRecord || (byUser && jobRecord.requestedByUser !== byUser)) {
      ctx.logger.error(`Job with ID ${jobID} not found.`);
      throw ApiResponse.notFound();
    }

    if (![ScheduledJobType.exports, ScheduledJobType.insights].includes(jobRecord.type)) {
      ctx.logger.error(
        `User tried to delete a job of type ${jobRecord.type}. This endpoint deletes jobs of type ${ScheduledJobType.exports} or ${ScheduledJobType.insights}.`,
      );
      throw ApiResponse.notFound();
    }

    const success = await JobUtils.deleteJobAndChildren(jobID, orgID, ctx);

    if (!success) {
      ctx.logger.error("Could not delete job.");
      throw ApiResponse.notFound();
    }

    return ApiResponse.noContent();
  }

  static async startTestJob(_request: IRequest, ctx: IContext): Promise<any> {
    const { orgID, ID: userID } = ctx.user;

    const jobInfo: IExportJob = {
      orgID,
      status: JobStatus.pending,
      ID: Utils.newID(),
      timeStamp: new Date().toISOString(),
      type: ScheduledJobType.exports,
      requestID: ctx.requestID,
      subType: "test",
      isDeleted: false,
      format: ExportFormat.csv,
      filterByDate: DateType.postedDateTime,
      expenseStatuses: mapDateToStatuses[DateType.postedDateTime],
      requestedByUser: userID,
      env: ctx.env.toLowerCase(),
      // @ts-expect-error TS2322
      compositeKey: null, // persistJob will set this as status|type|subType
    };

    await ExpensesExports.asyncPersistExportJob(ctx, jobInfo);

    await JobUtils.sendSQSMessage(ctx, jobInfo);

    return ApiResponse.ok({ ID: jobInfo.ID });
  }

  private static async updateExportJobRecord(
    ctx: IContext,
    jobData: IExportJobResults,
    jobRecord: IJobRecord,
  ): Promise<void> {

    try {
      delete jobRecord.data.changeReports;

      ctx.logger.verbose("Altering job record...", { jobRecord });

      switch (jobData.status) {
        case JobStatus.pending: {
          jobRecord.data.progress = jobData.progress;

          break;
        }
        case JobStatus.failed: {
          jobRecord.error = jobData.error;

          if (jobData.failedExpenses && jobData.failedExpenses.length > 0) {
            jobRecord.data.failedExpenses = jobData.failedExpenses;
            jobRecord.data.failedExpensesCount = jobData.failedExpenses.length;

            jobData.failedExpenses.forEach((failedExpense: any) => {
              ctx.logger.error("Expense export failed", {
                expenseID: failedExpense.expenseID,
                error: failedExpense.error,
                reason: failedExpense.reason,
                jobID: jobRecord.key
              });
            });
          }

          break;
        }
        case JobStatus.completeWithWarning: {
          jobRecord.data.warning = jobData.warning;

          if (jobData.failedExpenses && jobData.failedExpenses.length > 0) {
            jobRecord.data.failedExpenses = jobData.failedExpenses;
            jobRecord.data.failedExpensesCount = jobData.failedExpenses.length;
            jobRecord.data.warning += ` | ${jobData.failedExpenses.length} expenses were excluded due to errors`;
          }

          break;
        }
        case JobStatus.complete: {
          switch (jobRecord.subType) {
            case "expenses": {
              jobRecord.data.result = jobData.path;
              jobRecord.data.changeCount = jobData.changeCount;

              if (jobData.failedExpenses && jobData.failedExpenses.length > 0) {
                jobRecord.data.failedExpenses = jobData.failedExpenses;
                jobRecord.data.failedExpensesCount = jobData.failedExpenses.length;
                jobRecord.data.warning = `${jobData.failedExpenses.length} expenses were excluded due to errors`;
              }

              break;
            }
            case "test": {
              break;
            }
          }

          break;
        }
      }

      jobRecord.status = jobData.status;
      jobRecord.compositeKey = JobUtils.getCompositeKey(
        jobRecord.status,
        jobRecord.type,
        jobRecord.subType,
      );

      ctx.logger.verbose("Adding updates...", { jobRecord });

      if (jobData.childID) {
        await JobUtils.updateJobParent(ctx, jobData);
      }

      await getDBClient(ctx).write({ tableName: "Jobs", itemToPut: jobRecord });
    
      ctx.logger.info("Job record updated successfully", {
        jobID: jobRecord.key,
        finalStatus: jobRecord.status,
        totalExpenses: jobRecord.data.changeCount || 0,
        failedExpenses: jobRecord.data.failedExpensesCount || 0,
        hasWarnings: !!jobRecord.data.warning
      });

    } catch (error) {
      ctx.logger.error("Error updating export job record", {
        error,
        jobID: jobRecord.key,
        jobData
      });
      throw error;
    }
  
  }

  private static async asyncPersistExportJob(ctx: IContext, job: IExportJob) {
    const childJobKey =
      job.type === ScheduledJobType.changeReports
        ? Utils.newID()
        : JobUtils.getTypeChildKey(job.type);

    const jobRecord: IJobRecord = {
      orgID: job.orgID,
      timeStamp: job.timeStamp,
      // @ts-expect-error TS2322
      key: job.ID,
      childJobKey,
      status: job.status,
      type: job.type,
      subType: job.subType,
      requestedByUser: ctx.user.ID,
      // @ts-expect-error TS2322
      requestID: ctx.requestID,
      isDeleted: job.isDeleted || false,
      data: {
        format: job.format,
        name: job.name,
        expenseStatuses: job.expenseStatuses,
        filterByDate: job.filterByDate,
        startDate: job.startDate,
        isOOP: job.isOOP,
        endDate: job.endDate,
        filePostingDate: job.filePostingDate,
      },
      // @ts-expect-error TS2322
      compositeKey: null, // persistJob will set this as status|type|subType
    };

    if (_.has(job, "isOOP")) {
      jobRecord.data.isOOP = job.isOOP;
    }

    if (_.has(job, "filter")) {
      jobRecord.data.filter = job.filter;
    }

    if (_.has(job, "viewName")) {
      jobRecord.data.viewName = job.viewName;
    }

    await JobUtils.persistJob(jobRecord, ctx);
    return jobRecord;
  }
}
