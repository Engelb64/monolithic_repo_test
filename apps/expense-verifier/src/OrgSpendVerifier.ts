import type { IOrganizationSpend } from "@core/center-sdk";
import { FeatureTogglesV2, type IContext } from "@core/common";

import { RepositoryProvider } from "./repository/RepositoryProvider";
import { Utils } from "./utils";

export class OrgSpendVerifier {
  private static _instance: OrgSpendVerifier;

  public static instance(): OrgSpendVerifier {
    if (!OrgSpendVerifier._instance) {
      OrgSpendVerifier._instance = new OrgSpendVerifier();
    }
    return OrgSpendVerifier._instance;
  }

  public async verify(ctx: IContext, spend: IOrganizationSpend): Promise<void> {
    // convert to UTC times from YYYY-MM-DD Chicago timezone
    const startDate = Utils.acxDateToUTC(spend.startDate);
    const endDate = Utils.acxDateToUTC(spend.endDate).plus({ days: 1 });

    ctx.user.toggles = await FeatureTogglesV2.getForOrg(spend.orgID, ctx);
    ctx.user.hasToggle = (toggleName: string): boolean =>
      Boolean(ctx.user?.toggles?.includes(toggleName));

    const spendAmountByDateRange = await RepositoryProvider.getInstance(
      ctx,
    ).getSpendAmountByDateRange({ ctx, startDate, endDate, orgID: spend.orgID });
    ctx.logger.info(
      `org spend counts for org ${spend.orgID}: amount ${spendAmountByDateRange?.amount} totalCount: ${spendAmountByDateRange?.totalCount}`,
    );
    if (spendAmountByDateRange?.totalCount != spend.transactionCount) {
      ctx.logger.warn(
        `org spend count mismatch for org ${spend.orgID}: ${spendAmountByDateRange?.totalCount} != ${spend.transactionCount}`,
      );
    }
    if (spendAmountByDateRange?.amount != spend.spend) {
      ctx.logger.warn(
        `org spend count mismatch for org ${spend.orgID}: ${spendAmountByDateRange?.amount} != ${spend.spend}`,
      );
    }
  }
}
