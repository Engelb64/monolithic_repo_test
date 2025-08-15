import type { Api, IContext } from "@core/common";
import { ApiResponse, Validators, type IApiResponse } from "@core/service";

import { getOrgID } from "../service";
import { readGeneralLedgerCollection } from "../service/read";
import { upsertGeneralLedgerAccount } from "../service/upsert";

export async function putGeneralLedgerAccount(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // Verify permissions
  const orgID = getOrgID(request, ctx);

  // Validate payload
  const glAccountID = request.pathParams?.glAccountID;
  if (!request.requestBody)
    throw ApiResponse.invalidRequest(
      "You must pass the General Ledger Account in the request body",
    );

  const validationResult = Validators.SchemaValidator.validate(
    request.requestBody,
    ctx.params?.OpenAPI.definitions.UpsertGlAccount,
    undefined,
  );
  if (validationResult?.length > 0) {
    throw ApiResponse.invalidRequest(validationResult[0]);
  }

  const { externalID, code, name, connectorID, connectorTypeCode } = request.requestBody;

  if (!name || !code) throw ApiResponse.parameterRequired("name, code");

  // Load the org's General Ledger table
  const generalLedger = await readGeneralLedgerCollection(orgID, ctx);

  // Ensure GL Account exists and not a duplicate
  let isGlAccountFound = false;
  let isGLDuplicated = false;
  let isExternalIDDuplicated = false;
  generalLedger.forEach((glAccount) => {
    if (glAccount.ID === glAccountID) {
      isGlAccountFound = true;
    } else {
      if (glAccount.name === name && glAccount.code === code) {
        isGLDuplicated = true;
      }
      if (externalID && glAccount.externalID === externalID) {
        isExternalIDDuplicated = true;
      }
    }
  });

  if (!isGlAccountFound) {
    throw ApiResponse.notFound();
  }
  if (isGLDuplicated) {
    throw ApiResponse.invalidRequest(
      "The GL Account provided already exists. Please provide a unique gl account.",
    );
  }
  if (isExternalIDDuplicated) {
    throw ApiResponse.invalidRequest(
      "The ERP account ID provided already exists. Please provide a unique externalID.",
    );
  }

  // Stop now if the request is a dry-run
  if (request.dryRun) throw ApiResponse.dryRunSuccessful();

  await upsertGeneralLedgerAccount(ctx, {
    orgID,
    glAccountID,
    externalID,
    name,
    code,
    connectorID,
    connectorTypeCode,
  });

  return ApiResponse.noContent();
}
