import { z } from "zod";

import { RoleCode, Utils, type IContext, type ILambdaContext, type IUser } from "@core/common";
import { ApiResponse, MicroService } from "@core/service";

import { BulkOperation } from "./jobTypes/genericBulkOperation";
import { Organizations } from "./Organizations";

const OptionsSchema = z.object({
  types: z
    .array(z.string())
    .nullish()
    .transform((x) => x ?? []),
  orgs: z.array(z.string()).nullish(),
});

type Options = z.infer<typeof OptionsSchema>;

export class NotificationChecker extends MicroService {
  async invoke(event: unknown, context: ILambdaContext) {
    const ctx = this.createCIDContext(context);
    ctx.requestID = Utils.newID();
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.params = this.params;
    ctx.user = {
      ID: "JOBS_SERVICE",
      loginID: "jobs-service@centerid.com",
      roles: [RoleCode.CR],
      orgID: "0000",
    } as IUser;

    try {
      const options = OptionsSchema.parse(event);
      ctx.logger.verbose("Run Notification checker with options:", { options });

      return await this.processRecords(ctx, options);
    } catch (error) {
      ctx.logger.error("Error executing notification checker", { error });
      throw ApiResponse.serverError(error);
    }
  }

  async processRecords(ctx: IContext, { types, orgs }: Options) {
    const allOrgIDs = await Organizations.getOrganizationIDs(ctx);
    const orgSet = new Set(orgs ?? []);
    const orgIDsToProcess = orgSet.size > 0 ? allOrgIDs.filter((ID) => orgSet.has(ID)) : allOrgIDs;

    try {
      const requestBody = {
        operationType: "notificationCheck",
        operations: orgIDsToProcess.map((orgID) => ({ orgID, types })),
      };

      await BulkOperation.start_private(requestBody, ctx);

      ctx.logger.verbose(
        `Successfully created notificationCheck job for ${orgIDsToProcess.length} orgs`,
      );
    } catch (error) {
      ctx.logger.error("Error creating notificationCheck job", { error });
      throw ApiResponse.serverError(error);
    }
  }
}
