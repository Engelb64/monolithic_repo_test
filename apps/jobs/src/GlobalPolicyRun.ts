import _ from "lodash";
import { z } from "zod";

import {
  CIDError,
  FeatureTogglesV2,
  Utils,
  type IContext,
  type ILambdaContext,
  type IUser,
} from "@core/common";
import { ApiResponse, MicroService } from "@core/service";

import { Expenses } from "./Expenses";
import { BulkOperation } from "./jobTypes/genericBulkOperation";
import { Organizations } from "./Organizations";

const OptionsSchema = z.object({
  days: z
    .number()
    .nullish()
    .transform((x) => x ?? 66), // (30 days of monthly billing cycle x2) + some buffer
  status: z
    .string()
    .nullish()
    .transform((x) => x ?? "pendingSettlement,unsubmitted,readyToSubmit,submitted"),
  limit: z.number().nullish(),
  orgs: z.array(z.string()).nullish(),
  skip: z.number().nullish(),
});

type Options = z.infer<typeof OptionsSchema>;

export class GlobalPolicyRun extends MicroService {
  async invoke(event: unknown, context: ILambdaContext) {
    const ctx = this.createCIDContext(context);

    ctx.requestID = Utils.newID();
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.params = this.params;
    ctx.user = {
      ID: "JOBS_SERVICE",
      loginID: "jobs-service@centerid.com",
    } as IUser;

    try {
      const options = OptionsSchema.parse(event);
      ctx.logger.verbose("Event trigger for global policy run received:", { options });

      return await GlobalPolicyRun.processRecords(options, ctx);
    } catch (error) {
      ctx.logger.error("Error executing global policy run", {
        error: CIDError.exposeErrorProperties(error),
      });
      throw ApiResponse.serverError(error);
    }
  }

  static async processRecords(options: Options, ctx: IContext) {
    const orgIDs: string[] = await Organizations.getOrganizationIDs(
      ctx,
      options.limit,
      options.skip,
    );

    for (const orgID of orgIDs) {
      if (options.orgs && !options.orgs.includes(orgID)) continue;
      ctx.user.orgID = orgID;
      ctx.logger.verbose("Getting org by ID to check if it is active", { orgID });
      const org = await Organizations.getOrgByID(orgID, ctx).catch((err) => {
        ctx.logger.warn(`Error getting org ${orgID}. Will skip policyrun for this org.`, { err });
      });

      if (org && _.isEqual(org.status, "active")) {
        ctx.logger.verbose(`Org ${orgID} is active. Getting all expenses for orgID ${orgID}`);
        const expenseIDs: any = await Expenses.getExpenses(ctx, {
          orgID,
          days: options.days,
          expenseidsonly: true,
          status: options.status,
        }).catch((error) => {
          ctx.logger.error(`Error getting expense IDs for orgID: ${orgID}`, { error });
        });

        if (!_.isNil(expenseIDs)) {
          ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx as IContext);

          ctx.logger.verbose(
            `Creating expensePolicyRun job for expenses for orgID: ${orgID}`,
            `${expenseIDs.length} expense(s)`,
          );
          const requestBody = {
            operationType: "expensePolicyRunGlobal",
            operations: expenseIDs.map(({ ID }) => ({ expenseID: ID })),
          };
          await BulkOperation.start_private(requestBody, ctx)
            .then((res) => {
              ctx.logger.verbose(
                `Successfully created globalPolicyRun job ${res.body?.ID} for orgID: ${orgID}`,
              );
            })
            .catch((error) => {
              ctx.logger.error("Error creating job in globalPolicyRun", {
                error: CIDError.exposeErrorProperties(error),
              });
            });
        }
      }
    }
    return;
  }
}
