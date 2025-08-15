import { Utils, type Api, type IContext } from "@core/common";
import { getEventStore, type IDBEventItem } from "@core/dynamodb";
import { ApiResponse, Validators, type IApiResponse } from "@core/service";

import { apiBaseURI, eventTypes } from "../consts";
import { getOrgID } from "../service";
import { readGeneralLedgerCollection } from "../service/read";
import { upsertGeneralLedgerAccount } from "../service/upsert";
import type { GeneralLedgerAccount } from "../types";

export async function postGeneralLedgerAccount(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // Verify permissions
  const orgID = getOrgID(request, ctx);

  // Validate payload
  if (!request.requestBody)
    throw ApiResponse.invalidRequest(
      "You must pass the General Ledger Account in the request body",
    );

  const validationResult = Validators.SchemaValidator.validate(
    request.requestBody,
    // @ts-expect-error this needs to be looked at
    ctx.params.OpenAPI.definitions.UpsertGlAccount,
    undefined,
  );
  if (validationResult?.length > 0) {
    throw ApiResponse.invalidRequest(validationResult[0]);
  }
  const { externalID, code, name, connectorID, connectorTypeCode } = request.requestBody;

  if (!name || !code) throw ApiResponse.parameterRequired("name, code");

  // Load the org's General Ledger table
  const generalLedger = await readGeneralLedgerCollection(orgID, ctx);

  // Ensure this isn't a duplicate
  const match = generalLedger.find(
    (glAccount) => glAccount.code === code && glAccount.name?.toLowerCase() === name?.toLowerCase(),
  );
  if (match) {
    throw ApiResponse.invalidRequest("The specified General Ledger account already exists.");
  }

  // Don't allow multiple GL Accounts synced to same ERP Account
  if (externalID) {
    const matchByExternalID = generalLedger.find(
      (glAccount) => glAccount.externalID === externalID,
    );

    if (matchByExternalID) {
      throw ApiResponse.invalidRequest("The specified ERP General Ledger account already synced.");
    }
  }

  // Stop now if the request is a dry-run
  if (request.dryRun) throw ApiResponse.dryRunSuccessful();

  // Assign an ID to the GL account
  const glAccountID = Utils.newID();
  // TODO: Update ctx uri to generic base
  // @ts-expect-error this needs to be looked at
  ctx.config.uris.base = ctx.config.uris.baseV2.slice(0, -5);
  // @ts-expect-error this needs to be looked at
  const uri = `${ctx.config.uris.base}${apiBaseURI}/${glAccountID}`;

  await upsertGeneralLedgerAccount(ctx, {
    orgID,
    glAccountID,
    externalID,
    name,
    code,
    connectorID,
    connectorTypeCode,
  });

  return ApiResponse.ok({ uri, ID: glAccountID });
}

export async function bulkCreateGeneralLedgerAccount(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // @ts-expect-error TS18048 this needs to be looked at
  ctx.config.uris.base = ctx.config.uris.baseV2.slice(0, -5);
  const orgID = getOrgID(request, ctx);

  const errors = Validators.SchemaValidator.validate(
    request.requestBody,
    ctx.params?.OpenAPI.definitions.BulkCreateGLAccounts,
  );
  if (errors.length) {
    throw ApiResponse.invalidRequest(errors[0]);
  }

  const glAccounts = (request.requestBody?.glAccounts ?? []) as GeneralLedgerAccount[];

  const notAppliedChanges: {
    reason: string;
    ID?: string;
    code?: string;
    externalID?: string;
    name?: string;
  }[] = [];
  const appliedChanges: { ID: string; uri: string }[] = [];

  const existGLAccounts = await readGeneralLedgerCollection(orgID, ctx);
  const events: IDBEventItem[] = [];

  for (const glAccount of glAccounts) {
    const { externalID, code, name, connectorID, connectorTypeCode, ID } = glAccount;

    if (!code || !name) {
      notAppliedChanges.push({ ID, name, code, reason: "Code and name are required parameters." });
      continue;
    }

    if (externalID) {
      const match = existGLAccounts.find((account) => account.externalID === externalID);
      if (match && match.ID !== ID) {
        notAppliedChanges.push({
          ID,
          name,
          code,
          externalID,
          reason: "The specified ERP General Ledger account already synced.",
        });
        continue;
      }
    }

    const match = existGLAccounts.find(
      (account) => account.name?.toLowerCase() === name?.toLowerCase() && account.code === code,
    );
    if (match && match.ID !== ID) {
      notAppliedChanges.push({
        ID,
        name,
        code,
        reason: "The specified General Ledger account already exists.",
      });
      continue;
    }

    const event = getEventStore(ctx).createEvent(eventTypes.UPSERT, orgID, {
      ID: ID || Utils.newID(),
      orgID,
      externalID,
      connectorID,
      connectorTypeCode,
      name,
      code,
      isDeleted: false,
    });
    events.push(event);
    // @ts-expect-error this needs to be looked at
    appliedChanges.push({ uri: `${ctx.config.uris.base}${apiBaseURI}/${ID}`, ID });
  }

  await getEventStore(ctx).writeEvents(events, ctx);

  return ApiResponse.ok({ appliedChanges, notAppliedChanges });
}
