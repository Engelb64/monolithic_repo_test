import type { IContext } from "@core/common";

import { EventStore } from "./EventStore";
import type { IImportJob } from "./validators";

export const IMPORT_USERS_RANGE_STEP = 500;
export const IMPORT_TMC_RANGE_STEP = 50;
export const IMPORT_DA_RANGE_STEP = 200;
export const LAMBDA_REQUEST_TIMEOUT = 300000;

export class Utils {
  static getReportBucketTempPath(jobID: string): string {
    return `jobs/${jobID}`;
  }

  static async updateJobStatus(ctx: IContext, job: Partial<IImportJob>, results: any) {
    try {
      // @ts-expect-error TS2345
      await Utils.writeEvent(ctx, "job", "update", job.orgID, results);
    } catch (err) {
      ctx.logger.error("Failed to update job status", err);
      // @ts-expect-error TS2345
      throw new Error(err);
    }
  }

  static async writeEvent(
    ctx: IContext,
    entityType: string,
    eventType: string,
    orgID: string,
    value: any,
  ) {
    try {
      const event = EventStore.createEvent(ctx, entityType, eventType, orgID, value);
      ctx.logger.info("Importer event...", JSON.stringify(event));
      // @ts-expect-error TS18048
      await ctx.params.eventStoreClient.writeEvent(event, ctx);
    } catch (err) {
      ctx.logger.info("Writing event to the event bus store...", err);
      throw err;
    }
  }

  static getBucketName(ctx) {
    const DBEnv = ctx.env.toLowerCase();
    return `cid-${DBEnv}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f`;
  }
}
