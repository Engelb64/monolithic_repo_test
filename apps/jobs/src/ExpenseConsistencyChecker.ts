import { Utils, type IContext, type ILambdaContext, type IUser } from "@core/common";
import { ApiResponse, MicroService } from "@core/service";

import { BulkOperation } from "./jobTypes/genericBulkOperation";
import { Organizations } from "./Organizations";

export class ExpenseConsistencyChecker extends MicroService {
  async invoke(event, context: ILambdaContext) {
    const ctx = this.createCIDContext(context);

    ctx.requestID = Utils.newID();
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.params = this.params;
    ctx.user = {
      ID: "JOBS_SERVICE",
      loginID: "jobs-service@centerid.com",
      orgID: "expenseConsistencyChecker", // need a key for EventStore
    } as IUser;

    ctx.logger.verbose("Event trigger for expense consistency check: ", { event });

    return await ExpenseConsistencyChecker.processEvent(ctx);
  }

  static async processEvent(ctx: IContext) {
    try {
      const orgIDs: string[] = await Organizations.getAllCreditOrgsIDs(ctx);
      if (orgIDs?.length) {
        ctx.logger.verbose(`Creating expenseValidation job for ${orgIDs.length} orgs`);

        const requestBody = {
          operationType: "expenseValidation",
          operations: orgIDs.map((orgID) => ({ orgID })),
        };
        ctx.logger.verbose("requestBody for start_private", { requestBody });
        await BulkOperation.start_private(requestBody, ctx);
        ctx.logger.verbose("Successfully created expenseValidation job");
      }
    } catch (error) {
      ctx.logger.error("Error creating expenseValidation job", { error });
      throw ApiResponse.serverError(error);
    }
    return;
  }
}
