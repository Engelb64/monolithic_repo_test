import { Utils, type IContext, type TIntegrationInfo } from "@core/common";

export type ISpenderWithName = {
  ID: string;
  fullName: string;
};

export type ICreateCostCenterInput = {
  name: string;
  externalID?: string;
  integrationInfo?: TIntegrationInfo;
  parentID?: string;
};

export type ICostCenter = {
  ID: string;
  approvers: string[];
  archived: boolean;
  name: string;
  spenders: string[];
  externalID?: string;
  integrationInfo?: TIntegrationInfo;
  lastEventTimeStamp?: string;
  parentID?: string;
  spendersWithNames?: ISpenderWithName[];
};

export type ICostCenterFilter = {
  approverId?: string;
  archived?: boolean;
  costCenterIds?: string[];
  includeIntegrationInfo?: boolean;
  includeSpenders?: boolean;
  limit?: number | string;
  onlyCount?: boolean;
  spenderId?: string;
  userId?: string;
};

export class CostCenters {
  static get(ctx: IContext, filters: ICostCenterFilter): Promise<ICostCenter[]> {
    const {
      costCenterIds = null,
      archived = true,
      onlyCount = false,
      userId = null,
      spenderId = null,
      approverId = null,
      limit = -1,
      includeSpenders = false,
      includeIntegrationInfo = false,
    } = filters;

    const request = Utils.getLambdaServiceRequest("costcenters", 3, 0, "GET", "/v3.0", ctx);
    request.pathParams = {};
    request.queryParams = {
      costcenterid: costCenterIds,
      count: onlyCount,
      archived,
      userid: userId,
      spenderid: spenderId,
      approverid: approverId,
      limit,
      includeSpenders,
      includeIntegrationInfo,
    };

    ctx.logger.info("Service-exports: getting Cost Centers");
    return request.send();
  }

  static getByID(ctx: IContext, costCenterID: string): Promise<ICostCenter> {
    const request = Utils.getLambdaServiceRequest(
      "costcenters",
      3,
      0,
      "GET",
      "/v3.0/{costCenterID}",
      ctx,
      {
        httpOptions: {
          timeout: 30000,
          connectTimeout: 30000,
        },
      },
    );
    request.pathParams = { costCenterID };
    ctx.logger.verbose("Service-exports: getting Cost Center with ID:", costCenterID);
    return request.send();
  }

  static update(
    ctx: IContext,
    costCenterID: string,
    changes: Partial<ICostCenter>,
  ): Promise<ICostCenter> {
    const request = Utils.getLambdaServiceRequest(
      "costcenters",
      3,
      0,
      "PATCH",
      "/v3.0/{costCenterID}",
      ctx,
    );
    request.pathParams = { costCenterID };
    request.body = changes;
    ctx.logger.info("Service-exports: updating Cost Center:", { ID: costCenterID, changes });
    return request.send();
  }

  static create(ctx: IContext, data: ICreateCostCenterInput): Promise<ICostCenter> {
    const request = Utils.getLambdaServiceRequest("costcenters", 3, 0, "POST", "/v3.0", ctx);
    request.body = data;
    ctx.logger.info("Service-exports: creating Cost Center:", data);
    return request.send();
  }

  static exportCostCenters(ctx: IContext): Promise<any> {
    const request = Utils.getLambdaServiceRequest("costcenters", 3, 0, "GET", "/v3.0/export", ctx);
    return request.send();
  }
}
