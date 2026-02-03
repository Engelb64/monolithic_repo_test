import { Utils, type IContext, type IPaginatedResponse } from "@core/common";

export type IGeneralLedgerAccount = {
  name: string;
  ID?: string;
  code?: string;
  connectorID?: string;
  connectorTypeCode?: string;
  externalID?: string;
  isDeleted?: boolean;
  orgID?: string;
};

export type IGeneralLedgerAccountFilter = {
  limit?: number | string;
  onlyCount?: boolean;
};

type IBulkCreateResponse = {
  appliedChanges: { ID: string; uri: string }[];
  notAppliedChanges: { ID: string; reason: string; code?: string; name?: string }[];
};

export class GeneralLedger {
  static get(
    ctx: IContext,
    filters?: IGeneralLedgerAccountFilter,
  ): Promise<IPaginatedResponse<IGeneralLedgerAccount>> {
    const { onlyCount = false, limit = -1 } = filters ?? {};

    const request = Utils.getLambdaServiceRequest("generalledger", 3, 0, "GET", "/v3.0", ctx);
    request.pathParams = {};
    request.queryParams = {
      limit,
      count: onlyCount,
    };

    ctx.logger.info("Service-exports: getting GeneralLedger Accounts");
    return request.send();
  }

  static getByID(ctx: IContext, glAccountID: string): Promise<IGeneralLedgerAccount> {
    const request = Utils.getLambdaServiceRequest(
      "generalledger",
      3,
      0,
      "GET",
      "/v3.0/{glAccountID}",
      ctx,
    );
    request.pathParams = { glAccountID };
    ctx.logger.info("Service-exports: getting GeneralLedger with ID:", glAccountID);
    return request.send();
  }

  static bulkCreate(
    ctx: IContext,
    glAccounts: IGeneralLedgerAccount[],
  ): Promise<IBulkCreateResponse> {
    const request = Utils.getLambdaServiceRequest(
      "generalledger",
      3,
      0,
      "POST",
      "/v3.0/bulkcreate",
      ctx,
    );
    request.body = { glAccounts };
    ctx.logger.info("Service-exports: creating GeneralLedger Accounts");
    return request.send();
  }
}
