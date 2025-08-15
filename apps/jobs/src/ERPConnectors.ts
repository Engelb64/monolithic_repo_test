import { Utils, type IContext } from "@core/common";

type ConnectionState = { orgID: string; type: string };

export class ERPConnectors {
  private static ignoreERPConnections = new Set(["quickbooks", "quickbooksnp"]);

  static async getERPConnectedOrganizationIDs(ctx: IContext): Promise<string[] | null> {
    const request = Utils.getLambdaServiceRequest(
      "erpconnectors",
      3,
      0,
      "GET",
      "/v3.0/connectionstates",
      ctx,
      {
        httpOptions: { timeout: 35000 },
      },
    );

    (request as any).meta.timeout = 35000;

    request.queryParams = { connected: true };
    const connectionStates: ConnectionState[] = await request.send();

    if (connectionStates.length > 0) {
      return connectionStates
        .filter((state) => !this.ignoreERPConnections.has(state.type))
        .map((state) => state.orgID);
    } else {
      return null;
    }
  }

  static async getDimensions(ctx: IContext): Promise<any> {
    const request = Utils.getLambdaServiceRequest(
      "erpconnectors",
      3,
      0,
      "GET",
      "/v3.0/dimensions",
      ctx,
    );

    try {
      const dimensions = await request.send();
      ctx.logger.verbose(`Get dimensions response received for org ${ctx.user.orgID}: `, {
        dimensions,
      });
      if (dimensions.length > 0) {
        ctx.logger.verbose(`Total dimensions ${dimensions.length} .`);
        return dimensions;
      }
    } catch (err) {
      ctx.logger.warn(`Error getting dimensions for org ${ctx.user.orgID}: `, { error: err });
      return null;
    }
  }
}
