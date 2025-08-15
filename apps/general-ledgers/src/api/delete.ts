import type { Api, IContext } from "@core/common";
import { ApiResponse, type IApiResponse } from "@core/service";

import { getOrgID } from "../service";
import { deleteGeneralLedgerAccount as deleteGeneralLedgerAccountService } from "../service/delete";
import { readGeneralLedgerCollection } from "../service/read";

export async function deleteGeneralLedgerAccount(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // Verify permissions
  const orgID = getOrgID(request, ctx);

  // Validate inputs
  const glAccountID = request.pathParams?.glAccountID;
  if (!glAccountID) throw ApiResponse.parameterRequired("glAccountID");

  const generalLedgers = await readGeneralLedgerCollection(orgID, ctx);

  // Verify GL Account exists
  const match = generalLedgers.find(
    (glAccount) => glAccount.ID === glAccountID && glAccount.isDeleted === false,
  );
  if (!match) throw ApiResponse.notFound();

  // Stop now if the request is a dry-run
  if (request.dryRun) return ApiResponse.dryRunSuccessful();

  await deleteGeneralLedgerAccountService(orgID, glAccountID, ctx);

  return ApiResponse.noContent();
}
