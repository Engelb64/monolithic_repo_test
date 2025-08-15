import { Utils, type IContext } from "@core/common";

export class CostCenters {
  static cacheRetentionMS = 30000; // 30 seconds
  static orgCostCentersCache: Record<string, ICacheEntry> = {};

  static async _getAll(orgID: string, ctx: IContext): Promise<ICostCenter[]> {
    const request = Utils.getLambdaServiceRequest("costcenters", 3, 0, "GET", "/v3.0", ctx);
    request.queryParams = { orgid: orgID, archived: true };
    try {
      return await request.send();
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.statusCode === 404) {
        ctx.logger.verbose(`Cost centers not found for org ${orgID}`);
        // @ts-expect-error TS2322
        return null;
      }
      ctx.logger.verbose(`Error occured while getting the cost centers for org ${orgID}`, {
        error: err,
      });
      throw err;
    }
  }

  static async getBySpenderID(
    orgID: string,
    spenderID: string,
    ctx: IContext,
  ): Promise<ICostCenter[]> {
    const request = Utils.getLambdaServiceRequest("costcenters", 3, 0, "GET", "/v3.0", ctx);
    request.queryParams = {
      orgid: orgID,
      archived: false,
      spenderid: spenderID,
    };
    try {
      return await request.send();
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.statusCode === 404) {
        ctx.logger.verbose(`Cost centers not found for org ${orgID} spenderID ${spenderID}`);
        // @ts-expect-error TS2322
        return null;
      }
      ctx.logger.verbose(
        `Error occured while getting the cost centers for org ${orgID} spenderID ${spenderID}`,
        { error: err },
      );
      throw err;
    }
  }

  private static getCachedCostCenters(orgID: string) {
    if (CostCenters.orgCostCentersCache[orgID]) {
      const cacheEntry = CostCenters.orgCostCentersCache[orgID];
      if (cacheEntry && Date.now() - cacheEntry.timestamp < CostCenters.cacheRetentionMS) {
        return JSON.parse(JSON.stringify(cacheEntry.costCenters));
      }
    }

    return null;
  }

  static async getAll(orgID: string, ctx: IContext): Promise<ICostCenter[]> {
    const cachedCostCenters = CostCenters.getCachedCostCenters(orgID);
    if (cachedCostCenters) {
      ctx.logger.verbose(`Returning cached cost centers for org ${orgID}`, { cachedCostCenters });
      return cachedCostCenters;
    }

    const costCenters = await CostCenters._getAll(orgID, ctx);

    if (costCenters) {
      ctx.logger.verbose(`Retrieved cost centers for org ${orgID}`, { costCenters });
      CostCenters.orgCostCentersCache[orgID] = {
        timestamp: Date.now(),
        costCenters,
      };
    }

    return costCenters;
  }

  static async getByID(orgID: string, costCenterID: string, ctx: IContext): Promise<ICostCenter> {
    const costCenters = await CostCenters.getAll(orgID, ctx);

    // @ts-expect-error TS2322
    return costCenters.find((c) => c.ID == costCenterID);
  }

  static async getForApprover(
    orgID: string,
    approverID: string,
    ctx: IContext,
  ): Promise<ICostCenter[]> {
    const costCenters = await CostCenters.getAll(orgID, ctx);

    return costCenters.filter(
      (costCenter) =>
        Array.isArray(costCenter.approvers) && costCenter.approvers.includes(approverID),
    );
  }

  static async getForUser({
    orgID,
    userID,
    ctx,
    useCache = false,
  }: {
    ctx: IContext;
    orgID: string;
    userID: string;
    useCache?: boolean;
  }): Promise<ICostCenter[]> {
    const cacheEntry = CostCenters.orgCostCentersCache[`${orgID}:${userID}`];
    if (
      useCache &&
      cacheEntry?.costCenters &&
      Date.now() - cacheEntry.timestamp < CostCenters.cacheRetentionMS
    ) {
      return JSON.parse(JSON.stringify(cacheEntry.costCenters));
    }

    const response = await CostCenters.getBySpenderID(orgID, userID, ctx);

    if (useCache && orgID && userID) {
      CostCenters.orgCostCentersCache[`${orgID}:${userID}`] = {
        timestamp: Date.now(),
        costCenters: response,
      };
    }
    return response;
  }

  static getIDs(costCenters: ICostCenter[]): string[] {
    return costCenters.map((costCenter) => costCenter.ID);
  }

  static async getIDsForApprover(
    orgID: string,
    approverID: string,
    ctx: IContext,
  ): Promise<string[]> {
    const costCenters = await CostCenters.getForApprover(orgID, approverID, ctx);

    return costCenters.map((costCenter) => costCenter.ID);
  }
}

type ICacheEntry = {
  costCenters: ICostCenter[];
  timestamp: number;
};

export type ICostCenter = {
  ID: string;
  approvers: string[];
  name: string;
  spenders: string[];
  archived?: boolean;
  parentID?: string;
};
