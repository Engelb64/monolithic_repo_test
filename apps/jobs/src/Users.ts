import { Utils, type IContext } from "@core/common";

import { JobUtils } from "./jobUtils";
import type { IJobRecord } from "./types";

export class Users {
  static async verifyUsersFile(ctx: IContext, job: IJobRecord): Promise<any> {
    const request: any = Utils.getLambdaServiceRequest(
      "users",
      3,
      0,
      "GET",
      "/v3.0/verifyfile/{filename}",
      ctx as IContext,
    );
    request.options = { httpOptions: { timeout: 300000 } };
    request.pathParams = { filename: job.data.fileName };
    request.queryParams = { bucket: job.data.bucket, requestedByUser: job.requestedByUser };

    const verifyUsersFile = await request.send();

    ctx.logger.verbose("Verify users response: ", { verifyUsersFile });

    return verifyUsersFile;
  }

  static async importUsers(ctx: IContext, job): Promise<any> {
    await JobUtils.sendSQSMessage(ctx, job, "importer");
    ctx.logger.verbose("SQS message sent for job: ", { jobID: job.key || job.ID });
  }

  static async exportUsers(ctx: IContext, externalBucket?: string): Promise<any> {
    const request: any = Utils.getLambdaServiceRequest(
      "users",
      3,
      0,
      "GET",
      "/v3.0/export",
      ctx as IContext,
    );
    if (externalBucket) {
      request.queryParams = {
        externalBucket,
      };
    }
    request.options = { httpOptions: { timeout: 300000 } };
    const exportUsersResponse = await request.send();
    ctx.logger.verbose("Export users response: ", { exportUsersResponse });
    return exportUsersResponse;
  }
}
