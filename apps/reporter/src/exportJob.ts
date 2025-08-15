/**
 * Name:            exportJob.ts
 * Copyright:       Copyright 2018 Center ID, All Rights Reserved
 * Description:     Export generation
 * Usage:
 */

import type { IContext } from "@core/common";
import { ApiResponse } from "@core/service";

import { ExportExpenses } from "./reporters/expensesExport";
import { Utils } from "./reporters/utils";
import {
  ExportJobValidator,
  JobStatus,
  ScheduledJobType,
  type IExportJob,
  type IExportJobResults,
  type IScheduledJob,
} from "./validators";

export class ExportJob {
  static async invoke(ctx: IContext, job: IScheduledJob) {
    await new ExportJobValidator().validate(job);

    if (![ScheduledJobType.exports, ScheduledJobType.insights].includes(job.type)) {
      throw ApiResponse.invalidParameter("type");
    }

    try {
      if (job.status !== JobStatus.pending) {
        ctx.logger.error("Job should be active when invoke is called");
        throw ApiResponse.invalidRequest("Job should be active when invoke is called");
      }
      const exportJob = job as IExportJob;
      ctx.logger.info(
        `Reporter invoked to export ${exportJob.type} subType ${exportJob.subType} start ${exportJob.startDate}, end ${exportJob.endDate}`,
      );

      switch (exportJob.subType) {
        case "expenses": {
          await ExportExpenses.go(ctx, exportJob);
          break;
        }
        case "test": {
          const jobStatus: IExportJobResults = {
            ID: job.ID,
            orgID: job.orgID,
            status: JobStatus.complete,
          };
          await Utils.updateJobStatus(ctx, exportJob, jobStatus);
          break;
        }
        default:
          throw ApiResponse.invalidParameter("subType");
      }
    } catch (err) {
      ctx.logger.error("ExportJob invoke error: ", err);
      throw ApiResponse.serverError();
    }
  }
}
