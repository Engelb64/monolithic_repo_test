import { LambdaClient } from "@aws-sdk/client-lambda";

import { Expenses, Organizations, OrgStatus } from "@core/center-sdk";
import { arrayToChunks, FeatureTogglesV2, Time, type IContext } from "@core/common";

import type { GlobalPolicyRunJobOptions } from "../types";
import { executePolicyRun } from "../utils";

type PreparedGlobalPolicyRunOptions = Omit<GlobalPolicyRunJobOptions, "orgs"> & {
  maxConcurrency: number;
  orgID: string;
};

export class GlobalPolicyRun {
  private static prepareGlobalPolicyRunOptions(
    options: GlobalPolicyRunJobOptions,
    maxConcurrency: number,
  ): PreparedGlobalPolicyRunOptions {
    const [orgID] = options.orgs ?? [];
    if (!orgID) {
      throw new Error("OrgID is required to run global policy");
    }

    return {
      orgID,
      type: options?.type,
      days: options?.days ?? 66, // (30 days of monthly billing cycle x2) + some buffer
      status: options?.status ?? "pendingSettlement,unsubmitted,readyToSubmit,submitted", // by default do not touch approved and archived expenses
      rules: options?.rules, // by default apply all rules
      alias: options?.alias ?? "stable", // by default use stable for requests to other services
      maxConcurrency,
    };
  }

  static async invoke(
    ctx: IContext,
    jobOptions: GlobalPolicyRunJobOptions,
    maxConcurrency: number,
  ): Promise<void> {
    const options = GlobalPolicyRun.prepareGlobalPolicyRunOptions(jobOptions, maxConcurrency);

    ctx.logger.info("Event trigger for global policy running with options:", options);

    if (options.alias) {
      ctx.logger.info("Using services from specified slot:", options.alias);
      ctx.alias = options.alias;
    }

    await GlobalPolicyRun.processRecords(options, ctx);
  }

  static async processRecords(options: PreparedGlobalPolicyRunOptions, ctx: IContext) {
    const { orgID, rules, maxConcurrency } = options;

    const org = await Organizations.getOrganizationPrivate(orgID, ctx);
    if (org.status !== OrgStatus.Active) {
      ctx.logger.warn(`Org ${orgID} is not active. Skipping policy run.`);
      return;
    }

    ctx.user.orgID = orgID;
    ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx);

    const client = new LambdaClient({ region: ctx.config.region });
    const expenseIDs = await GlobalPolicyRun.getExpenseIDs(ctx, orgID, options);

    const chunks = arrayToChunks(expenseIDs, maxConcurrency);
    for (const chunk of chunks) {
      const promises = chunk.map(async (expenseID) => {
        ctx.logger.verbose(
          `Starting executing expense policy for expense ${expenseID} from org: ${orgID}`,
        );

        try {
          await executePolicyRun(ctx, client, {
            expenseID,
            ruleTypes: rules,
          });

          ctx.logger.verbose(
            `Expense policy completed for expense ${expenseID} from org: ${orgID}`,
          );
        } catch (error) {
          ctx.logger.error(`Expense policy FAILED for expense ${expenseID}. Reason:`, { error });
        }
      });

      await Promise.all(promises);
    }

    ctx.logger.info(`Policy run complete for org ${orgID}`);
  }

  private static async getExpenseIDs(
    ctx: IContext,
    orgID: string,
    options: GlobalPolicyRunJobOptions,
  ): Promise<string[]> {
    try {
      const startDate = Time.DateTime.now().startOf("day").minus({ days: options.days }).toISO();
      const endDate = Time.DateTime.now().toISO();
      const queryParams = {
        limit: -1,
        status: options.status,
        expenseidsonly: true,
        daterange: `${startDate},${endDate}`,
      };

      const expenses = await Expenses.searchExpensesPrivate(ctx, queryParams, orgID);

      ctx.logger.info(`Found ${expenses.length} expenses for orgID: ${orgID}.`);

      return expenses.map((expense) => expense.ID);
    } catch (error) {
      ctx.logger.error(`Error getting expense IDs for orgID: ${orgID}`, { error });

      return [];
    }
  }
}
