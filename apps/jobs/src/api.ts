/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2017 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */
import _ from "lodash";

import { AccessChecker, RoleCode, type Api, type IContext, type IDependencies } from "@core/common";
import { ApiResponse, LambdaApi } from "@core/service";

import * as packageJSON from "../package.json";
import { ExpensesStatusChange } from "./jobTypes/bulkOperation";
import { ExpensesExports } from "./jobTypes/expensesExports";
import ExportVirtualCards from "./jobTypes/exportVirtualCards";
import { BulkOperation } from "./jobTypes/genericBulkOperation";
import { ImportCostCenters } from "./jobTypes/ImportCostCenters";
import { ImportListItems } from "./jobTypes/importListItems";
import { ImportMapping } from "./jobTypes/importMapping";
import { ImportUsers } from "./jobTypes/importUsers";
import { MappingRuleItemsExport } from "./jobTypes/mappingRuleItemsExport";
import { UsersExport } from "./jobTypes/usersExport";
import { JobUtils } from "./jobUtils";
import { ScheduledJobType, type IJobRecord } from "./types";

type IRequest = Api.IRequest;

export class API extends LambdaApi {
  constructor(dependencies: IDependencies) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    // Common
    let baseUrl = "/v3.0";
    this.on("GET", String(baseUrl), API.getJobs.bind(API));
    this.on("GET", `${baseUrl}/{jobID}`, API.getStatus.bind(API));
    this.on("DELETE", `${baseUrl}/{jobID}`, API.removeJob.bind(API));
    this.on("PATCH", `${baseUrl}/{jobID}`, API.updateJobStatus.bind(API));

    // Bulk Operations
    baseUrl = "/v3.0/bulk";
    this.on("POST", baseUrl, BulkOperation.start.bind(BulkOperation));

    // Exports
    baseUrl = "/v3.0/expenses/exports";
    this.on("POST", baseUrl, ExpensesExports.startExtractExpensesJob.bind(ExpensesExports));
    this.on("GET", baseUrl, ExpensesExports.getExports.bind(ExpensesExports));
    this.on("GET", `${baseUrl}/{jobID}`, ExpensesExports.getExpenseExport.bind(ExpensesExports));
    this.on("DELETE", `${baseUrl}/{jobID}`, ExpensesExports.removeExport.bind(ExpensesExports));
    this.on(
      "POST",
      `${baseUrl}/{jobID}/changes`,
      ExpensesExports.startChangeReportJob.bind(ExpensesExports),
    );

    baseUrl = "/v3.0/test";
    this.on("POST", baseUrl, ExpensesExports.startTestJob.bind(ExpensesExports));

    // Legacy endpoints for expenses Bulk Status Change Operations
    baseUrl = "/v3.0/expenses/bulkstatuschange";
    this.on("POST", baseUrl, ExpensesStatusChange.start.bind(ExpensesStatusChange));
    this.on(
      "GET",
      `${baseUrl}/{jobID}`,
      ExpensesStatusChange.legacyGetStatus.bind(ExpensesStatusChange),
    );

    // Import list items
    baseUrl = "/v3.0/forms/values/import";
    this.on("POST", baseUrl, ImportListItems.startImport.bind(ImportListItems));

    // Import users
    baseUrl = "/v3.0/users/import";
    this.on("POST", baseUrl, ImportUsers.startImport.bind(ImportUsers));

    // Import mapping configuration
    baseUrl = "/v3.0/policies/import";
    this.on("POST", baseUrl, ImportMapping.startImport.bind(ImportMapping));

    // Import cost centers
    baseUrl = "/v3.0/costcenters/import";
    this.on("POST", baseUrl, ImportCostCenters.startImport.bind(ImportCostCenters));

    // Export users
    baseUrl = "/v3.0/users/export";
    this.on("GET", baseUrl, UsersExport.startExport.bind(UsersExport));

    // Export mapping rule items
    baseUrl = "/v3.0/policies/ruleitems/export";
    this.on("GET", baseUrl, MappingRuleItemsExport.startExport.bind(MappingRuleItemsExport));

    this.on(
      "POST",
      "/v3.0/virtualcards/export",
      ExportVirtualCards.startExportViaApi.bind(MappingRuleItemsExport),
    );
  }

  static async getJobs(request: IRequest, ctx: IContext) {
    ctx.logger.verbose("Getting requested jobs...");

    // Run the health check
    await BulkOperation.checkActiveJobsHealth(ctx);

    const status = request.queryParams?.status;
    const type = request.queryParams?.jobtype;
    const subtype = request.queryParams?.operationtype;
    const requestedByUser = AccessChecker.callerHasAccess(ctx.user, { roles: [RoleCode.FM] })
      ? request.queryParams?.userid
      : ctx.user.ID;

    let jobRecords: IJobRecord[];

    let filter = {};
    if (status != null && type != null && subtype != null) {
      filter = {
        requestedByUser,
      };
      jobRecords = await JobUtils.getJobsByStatusTypeSubtypeInOrg(ctx, {
        orgID: ctx.user.orgID,
        status,
        type,
        subtype,
      });
    } else {
      filter = {
        status,
        type,
        subType: subtype,
        requestedByUser,
      };
      // WARNING, this is slow when there are many jobs of a specific type
      jobRecords = await JobUtils.getJobsInOrg(ctx, ctx.user.orgID, type);
    }

    let jobs = jobRecords
      .filter(
        (x) =>
          _.keys(filter).every((key) => !filter[key] || filter[key] === x[key]) &&
          x.childJobKey === JobUtils.getTypeChildKey(x.type),
      )
      .map(
        ({
          status: jobStatus,
          key: ID,
          timeStamp,
          type: jobType,
          subType: operationType,
          requestedByUser: user,
        }) => ({
          status: jobStatus,
          timeStamp,
          jobType,
          operationType,
          user,
          ID,
        }),
      );

    jobs = _.orderBy(jobs, [(job) => job.timeStamp], ["desc"]);

    // @ts-expect-error TS2345
    return ApiResponse.pagedCollection(request.requestURI, jobs, 25, ctx);
  }

  static async getStatus(request: IRequest, ctx: IContext): Promise<any> {
    const jobID = request.pathParams?.jobID;

    if (!jobID) throw ApiResponse.invalidParameter("jobID");
    let jobRecord: IJobRecord | undefined;
    try {
      jobRecord = await JobUtils.getJobByID(ctx, jobID);
    } catch (error) {
      ctx.logger.error("Error getting job: ", { error });
    }

    JobUtils.userHasAccess(ctx, jobRecord);

    switch (jobRecord?.type) {
      case ScheduledJobType.genericBulkOperation:
        return BulkOperation.getStatus(jobRecord, ctx);
      case ScheduledJobType.bulkOperation:
        return ExpensesStatusChange.getStatus(jobRecord);
      case ScheduledJobType.exports:
      case ScheduledJobType.insights:
      case ScheduledJobType.changeReports:
        return ExpensesExports.getStatus(jobRecord, ctx);
      case ScheduledJobType.importUsers:
        return ImportUsers.getStatus(jobRecord);
      case ScheduledJobType.importCostCenters:
        return ImportCostCenters.getStatus(jobRecord);
      case ScheduledJobType.verifyListItems:
        return ImportListItems.getStatus(jobRecord);
      case ScheduledJobType.verifyMappingRuleItems:
        return JobUtils.getStatus(jobRecord);
      case ScheduledJobType.exportUsers:
        return UsersExport.getStatus(jobRecord);
      case ScheduledJobType.exportRuleItems:
        return MappingRuleItemsExport.getStatus(jobRecord);
      case ScheduledJobType.exportVirtualCards:
        return ExportVirtualCards.getStatus(jobRecord);
      default:
        throw ApiResponse.notFound();
    }
  }

  static async updateJobStatus(request: IRequest, ctx: IContext): Promise<any> {
    const jobID = request.pathParams?.jobID;
    const { requestBody } = request;

    if (!jobID) throw ApiResponse.invalidParameter("jobID");

    if (!requestBody) throw ApiResponse.requestBodyRequired();

    const jobRecord = await JobUtils.getJobByID(ctx, jobID);

    JobUtils.userHasAccess(ctx, jobRecord);

    // different job types will probably want to control what can externally be updated
    switch (jobRecord?.type) {
      case ScheduledJobType.verifyListItems:
        return ImportListItems.updateJob(ctx, {
          jobID,
          status: requestBody.status,
        });
      case ScheduledJobType.importUsers:
        return ImportUsers.updateJob(ctx, {
          jobID,
          status: requestBody.status,
        });
      case ScheduledJobType.verifyMappingRuleItems:
        return ImportMapping.updateJob(ctx, {
          jobID,
          status: requestBody.status,
        });
      case ScheduledJobType.importCostCenters:
        return ImportCostCenters.updateJob(ctx, {
          jobID,
          status: requestBody.status,
        });
      case ScheduledJobType.exportUsers:
        return UsersExport.updateJob(ctx, {
          jobID,
          status: requestBody.status,
        });
      case ScheduledJobType.exportRuleItems:
        return MappingRuleItemsExport.updateJob(ctx, {
          jobID,
          status: requestBody.status,
        });
      default:
        throw ApiResponse.notFound();
    }
  }

  static async removeJob(request: IRequest, ctx: IContext): Promise<any> {
    const jobID = request.pathParams?.jobID;

    if (!jobID) throw ApiResponse.invalidParameter("jobID");
    let jobRecord: IJobRecord | undefined;
    try {
      jobRecord = await JobUtils.getJobByID(ctx, jobID);
    } catch (error) {
      ctx.logger.error("Error getting job: ", { error });
    }

    JobUtils.userHasAccess(ctx, jobRecord);

    ctx.logger.verbose(`Deleting job with id ${jobID}...`);
    const success = await JobUtils.deleteJobAndChildren(jobID, ctx.user.orgID, ctx);

    if (!success) {
      ctx.logger.error("Could not delete job.");
      throw ApiResponse.notFound();
    }

    return ApiResponse.noContent();
  }
}
