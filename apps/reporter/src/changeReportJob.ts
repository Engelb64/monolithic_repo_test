import type { IContext } from "@core/common";
import { ApiResponse } from "@core/service";

import { ChangeReporter } from "./reporters/changeReport";
import { ChangeReportJobValidator, type IChangeReportJob } from "./validators";

export class ChangeReportJob {
  static async invoke(ctx: IContext, job: IChangeReportJob) {
    try {
      await new ChangeReportJobValidator().validate(job);

      ctx.logger.info(
        `Reporter invoked to generate ${job.type} of subType ${job.subType} on export job ${job.ID}`,
      );

      switch (job.subType) {
        case "expenses":
          await ChangeReporter.go(ctx, job);
          break;
        default:
          throw ApiResponse.invalidParameter("subType");
      }

      return ApiResponse.accepted(job.ID);
    } catch (err) {
      ctx.logger.error("Error ChangeReportJob invoke: ", err);
      throw err;
    }
  }
}
