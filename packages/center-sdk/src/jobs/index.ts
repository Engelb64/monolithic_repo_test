import { Utils, type IContext } from "@core/common";

export class Jobs {
  static async startExpensePolicyRunJob(
    expenseIDs: string[],
    ctx: IContext,
    clearCache?: boolean,
  ): Promise<any> {
    const request = Utils.getLambdaServiceRequest("jobs", 3, 0, "POST", "/v3.0/bulk", ctx);
    request.body = {
      operationType: "expensePolicyRun",
      operations: expenseIDs.map((expenseID) => ({ expenseID, clearCache: clearCache || false })),
    };
    ctx.logger.info(`Creating expensePolicyRun job.`);
    return request.send();
  }

  static async exportUsers(ctx: IContext, externalBucket?: string) {
    const request = Utils.getLambdaServiceRequest("jobs", 3, 0, "GET", "/v3.0/users/export", ctx);

    if (externalBucket) {
      request.queryParams = {
        externalBucket,
      };
    }

    return request.send();
  }
}
