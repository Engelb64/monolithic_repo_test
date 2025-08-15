import { Utils, type Api, type IContext, type IUser, type Lambda } from "@core/common";
import { MicroService } from "@core/service";

import type { IReceiptRecord } from "../data-access/Receipts";

export default abstract class Job extends MicroService {
  async invoke(event: Api.IRequest, context: Lambda.ILambdaContext) {
    const ctx = this.createCIDContext(context);

    ctx.requestID = Utils.newID();
    ctx.logger.set({ requestid: ctx.requestID });

    //We need to add a user ID to the context in order to call other services.
    ctx.user = {
      ID: "spender-agent@centerid.com",
    } as IUser;
    ctx.logger.set({ userid: ctx.user.ID });

    let records: IReceiptRecord[];
    try {
      records = await this.getRecords(ctx);
    } catch (err) {
      ctx.logger.error("Error getting receipt records", err);
      throw err;
    }

    //Process each record...
    for (const record of records) {
      //If the lambda is close to timing out then stop processing.
      //We'll resume on the next run.
      const remainingMillis = context.getRemainingTimeInMillis?.();
      if (remainingMillis && remainingMillis <= 5000) {
        ctx.logger.info("Time is running out. I'll resume in a bit.");
        break;
      }

      try {
        await this.processRecord(record, ctx);
      } catch (err) {
        ctx.logger.error("Error processing receipt records", err);
      }
    }

    ctx.logger.info("All done. Es tiempo para siesta!");
  }

  abstract getRecords(ctx: IContext): Promise<IReceiptRecord[]>;

  abstract processRecord(record: IReceiptRecord, ctx: IContext);
}
