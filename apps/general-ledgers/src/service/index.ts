import { RoleCode, type Api, type IContext } from "@core/common";
import { EventProjector } from "@core/dynamodb";

import { entityType, eventTypes } from "../consts";
import type { GeneralLedgerAccount } from "../types";

const { UPSERT, DELETE } = eventTypes;

export class GeneralLedgerProjector extends EventProjector<Record<string, GeneralLedgerAccount>> {
  constructor(ctx: IContext) {
    super(ctx);
    this.on(entityType, UPSERT, this.upsert);
    this.on(entityType, DELETE, this.delete);
  }

  upsert = (data: Partial<GeneralLedgerAccount> & Pick<GeneralLedgerAccount, "ID">) => {
    // If a DELETE is followed by an UPSERT then the object was resurrected or replaced
    if (!this.projection) {
      this.projection = {};
    }

    // If GL is imported and connectorID is not available, we will add connectorTypeCode to the projection
    // and default it to "quickbooks". Because right now only ERP system we integrate with is Quickbooks
    // so we can assume if a GL account is imported(has externalID) the source must be Quickbooks
    if (
      !this.projection[data.ID] &&
      data.externalID &&
      !data.connectorID &&
      !data.connectorTypeCode
    ) {
      data.connectorTypeCode = "quickbooks";
    }

    this.projection[data.ID] = {
      ...this.projection[data.ID],
      ...data,
    };
  };

  delete = (data: Partial<GeneralLedgerAccount> & Pick<GeneralLedgerAccount, "ID">) => {
    if (this.projection?.[data.ID]) {
      delete this.projection[data.ID];
    }
  };
}

export const getOrgID = (request: Api.IRequest, ctx: IContext): string => {
  return ctx.user.hasRole(RoleCode.CR)
    ? (request.queryParams?.orgid ?? ctx.user.orgID)
    : ctx.user.orgID;
};
