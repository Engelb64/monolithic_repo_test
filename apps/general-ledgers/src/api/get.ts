import type { Api, IContext } from "@core/common";
import { ApiResponse, type IApiResponse } from "@core/service";

import { getOrgID } from "../service";
import {
  countGeneralLedger,
  readGeneralLedger,
  readGeneralLedgerCollection,
} from "../service/read";

export async function getGeneralLedger(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  const orgID = getOrgID(request, ctx);
  const onlyCount = request.queryParams?.count === "true";
  const params = {
    glAccountID: request.pathParams?.glAccountID,
    code: request.queryParams?.code?.toString() ?? "",
  };

  const { glAccountID, code } = params;
  // If we have a code query param || glAccountID path param, we return one entity (code method returns an array of one)
  if (code || glAccountID) {
    ctx.logger.verbose(
      `Getting GL Account by ${code ? "?code" : "/{glAccountID}"}=${
        code || glAccountID
      }, orgID ${orgID}`,
    );

    const glAccount = await readGeneralLedger(ctx, { orgID, glAccountID, code });
    const response = {
      ID: glAccount.ID,
      externalID: glAccount.externalID,
      name: glAccount.name,
      code: glAccount.code,
      connectorID: glAccount.connectorID,
      connectorTypeCode: glAccount.connectorTypeCode,
    };

    return code
      ? // @ts-expect-error this needs to be looked at
        ApiResponse.pagedCollection(request.requestURI, [response], 25, ctx)
      : ApiResponse.ok(response);

    // Without a code query param or glAccountID path param, we return the GL collection
  } else {
    const glAccounts = await readGeneralLedgerCollection(orgID, ctx);
    const limit = Number.parseInt(request.queryParams?.limit ?? "") || 25;

    if (onlyCount) {
      const glCount = await countGeneralLedger(orgID, ctx);
      return ApiResponse.ok({ count: glCount });
    }

    const response = glAccounts.map((glAccount) => ({
      ID: glAccount.ID,
      externalID: glAccount.externalID,
      name: glAccount.name,
      code: glAccount.code,
      connectorID: glAccount.connectorID,
      connectorTypeCode: glAccount.connectorTypeCode,
    }));

    // @ts-expect-error this needs to be looked at
    return ApiResponse.pagedCollection(request.requestURI, response, limit, ctx);
  }
}
