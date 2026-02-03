/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2025 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */
import assert from "assert";
import _ from "lodash";

import {
  Forms,
  GeneralLedger,
  UNSUBMITTED_OOP_STATUSES,
  type ExpenseStatusType,
  type IExpenseForExport,
} from "@core/center-sdk";
import {
  Api,
  ApiResponse,
  CIDError,
  Utils as CIDUtils,
  isAxiosError,
  RoleCode,
  Time,
  type IContext,
  type IDependencies,
} from "@core/common";
import { LambdaApi } from "@core/service";

import * as packageJSON from "../../package.json";
import { ChangeList, type IChangeSet } from "./changelist/ChangeList";
import { Cards } from "./clients/Cards";
import { CostCenters } from "./clients/CostCenters";
import { Expenses, type SyncErrors } from "./clients/Expenses";
import { ExpenseTypes } from "./clients/ExpenseTypes";
import type { IFormField } from "./clients/IFormField";
import { Users } from "./clients/Users";
import { BUILTIN_SOURCE_TYPE } from "./connectors/base/BUILTIN_SOURCE_TYPE";
import { ClientCredentialsConnector } from "./connectors/base/ClientCredentialsConnector";
import { Connector } from "./connectors/base/Connector";
import { Connectors } from "./connectors/base/Connectors";
import { ERP_TYPE_CODE } from "./connectors/base/ERP_TYPE_CODE";
import { ExportSettings } from "./connectors/base/ExportSettings";
import type { IAccount } from "./connectors/base/IAccount";
import type { IConnectorInstanceConfig } from "./connectors/base/IConnectorInfo";
import type { ISourceType } from "./connectors/base/ISourceType";
import type { OAuthConnector } from "./connectors/base/OAuthConnector";
import { State } from "./connectors/base/State";
import { AuthError } from "./connectors/errors/AuthError";
import { PermissionError } from "./connectors/errors/PermissionError";
import { CUSTOM_FIELD_TYPE } from "./connectors/netsuite/CUSTOM_FIELD_TYPE";
import { NetSuiteConnectorV2 } from "./connectors/netsuite/NetSuiteConnectorV2";
import { QuickBooksOnlineConnector } from "./connectors/quickbooks/QuickBooksOnlineConnector";
import Utils from "./Utils";

import IRequest = Api.IRequest;

export class API extends LambdaApi {
  constructor(dependencies: IDependencies) {
    super(packageJSON, dependencies);
    this.checkOrg = false;

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("GET", "/v3.0", getAllConnectors);
    this.on("DELETE", "/v3.0/{ID}", disconnect);
    this.on("GET", "/v3.0/accounts", getAccounts);
    this.on("GET", "/v3.0/dimensions", getSyncableDimensions);
    this.on("GET", "/v3.0/dimensions/{dimensionType}", getDimensionsByTypeFromERP);
    this.on("POST", "/v3.0/dimensions/{dimensionType}", updateDimensionFromERP);
    this.on("GET", "/v3.0/authentication/form", getAuthForm);
    this.on("POST", "/v3.0/authentication/credentials", saveERPCredentials);
    this.on("GET", "/v3.0/authorizationurl", getAuthorizationURL);
    this.on("POST", "/v3.0/changeset", postChangeSet);
    this.on("GET", "/v3.0/changelist", getChangeList);
    this.on("GET", "/v3.0/configuration", getConfiguration);
    this.on("PATCH", "/v3.0/configuration", updateConfiguration);
    this.on("GET", "/v3.0/costcenters", getCostCenters);
    this.on("GET", "/v3.0/sourcetypes", getSourceTypes);
    this.on("PATCH", "/v3.0/sourcetypes/{sourceType}", upsertSourceType);
    this.on("GET", "/v3.0/oauth2/{proxy+}", handleOAuthCallback);
    this.on("GET", "/v3.0/connectionstates", getConnectionStates);
    this.on("GET", "/v3.0/forms/{formType}", getCustomFormsByTypeFromERP);
  }
}

export function createAPIBaseURL(request: IRequest, ctx: IContext) {
  assert(request, "Missing request");

  let APIBaseURL = request.requestURI ?? "";
  APIBaseURL = APIBaseURL.slice(0, Math.max(0, APIBaseURL.indexOf(".com/") + 4));
  ctx.logger.verbose(`API Base URL: ${APIBaseURL}`);
  return APIBaseURL;
}

async function disconnect(request: IRequest, ctx: IContext) {
  try {
    const connectorID = request.pathParams?.ID;
    if (!connectorID) throw ApiResponse.parameterRequired("ID");
    ctx.logger.verbose(`Disconnecting connector with ID ${connectorID}...`);
    await Connectors.disconnect(connectorID, ctx);
    ctx.logger.verbose("Connector disconnected successfully.");

    return ApiResponse.noContent();
  } catch (error) {
    ctx.logger.error("Unexpected error.", { error: CIDError.exposeErrorProperties(error) });
    throw ApiResponse.serverError(error);
  }
}

async function getConnectionStates(request: IRequest, ctx: IContext) {
  let filters = {};

  // We need to check whether queryParam is actually present otherwise it will default to "false"
  // If query parameter "connected" is passed we will pass it as a filter value
  if (request.queryParams && Object.keys(request.queryParams).length > 0) {
    const { connected } = request.queryParams;
    filters = { connected: CIDUtils.asBool(connected) };
  }
  try {
    const connectionStates = await Connectors.getConnectionStates(filters, ctx);
    return ApiResponse.ok(connectionStates);
  } catch (error) {
    ctx.logger.error("Failed to retrieve connection states.", {
      error: CIDError.exposeErrorProperties(error),
    });
    throw ApiResponse.serverError(error);
  }
}

async function getAccounts(_request: IRequest, ctx: IContext) {
  try {
    const connector = await Connectors.getActiveConnector(ctx);
    const items = await connector.getAccounts(ctx);
    ctx.logger.verbose(`Returning ${items.length} accounts.`, { items });

    return ApiResponse.ok(items);
  } catch (error) {
    // @ts-expect-error TS18046
    ctx.logger.error(error?.message || error, { error: CIDError.exposeErrorProperties(error) });
    if (error instanceof AuthError || error instanceof PermissionError) {
      throw ApiResponse.fromError(error);
    }

    if ((error as Error)?.message?.toLowerCase() === "unauthorized") {
      throw ApiResponse.unauthorized();
    }
    throw ApiResponse.serverError(error);
  }
}

async function getDimensionsByTypeFromERP(request: IRequest, ctx: IContext) {
  const dimensionType = request.pathParams?.dimensionType;
  if (!dimensionType) throw ApiResponse.parameterRequired("dimensionType");
  let connector: Connector;

  try {
    const orgID = getOrgID(request.queryParams?.orgid, ctx);
    connector = await Connectors.getActiveConnector(ctx, orgID);

    if (!connector.isDimensionSyncSupported()) {
      return ApiResponse.noContent();
    }

    const dimensionTypes = connector.getDimensionTypes();

    // Validating that path parameter "dimensionType" has a valid value
    const dimensionMatch =
      dimensionTypes.find((dimension) => dimension.type === dimensionType) ||
      dimensionType === "transactionColumnCustomField";

    if (!dimensionMatch) {
      throw ApiResponse.invalidRequest(
        `Invalid value ${dimensionType} for parameter dimensionType.`,
      );
    }

    // Get dimensions by dimensionType from ERP
    const dimensions = await connector.getFilteredDimensionsByType(dimensionType, ctx);
    ctx.logger.verbose(`Dimensions for type ${dimensionType} retrieved.`);
    return ApiResponse.ok(dimensions);
  } catch (error) {
    if (error instanceof AuthError || error instanceof PermissionError) {
      throw ApiResponse.fromError(error);
    }

    // @ts-expect-error TS18046
    if (error.message == "required parameter: orgID") {
      throw ApiResponse.parameterRequired("orgid");
    }

    // @ts-expect-error TS18046
    if (error.message?.includes("Unsupported Feature:")) {
      // @ts-expect-error TS18046
      throw ApiResponse.invalidRequest(error.message);
    }

    // @ts-expect-error TS18046
    if (error.message?.includes("Unexpected Data:")) {
      // @ts-expect-error TS18046
      throw ApiResponse.invalidRequest(error.message);
    }

    // @ts-expect-error TS18046
    if (error.message == "No active connector found.") {
      throw ApiResponse.notFound();
    }

    // @ts-expect-error TS18046
    ctx.logger.error(error?.message || error, { error: CIDError.exposeErrorProperties(error) });
    throw ApiResponse.serverError(error);
  }
}

async function getSyncableDimensions(request: IRequest, ctx: IContext) {
  try {
    const orgID = getOrgID(request.queryParams?.orgid, ctx);
    const connector = await Connectors.getActiveConnector(ctx, orgID);

    if (!connector.isDimensionSyncSupported()) {
      ctx.logger.verbose(`${connector.getType()} is not valid for this endpoint. Nothing to do.`);
      return ApiResponse.invalidRequest(`${connector.getType()} is not valid for this endpoint.`);
    }

    const dimensions = await connector.getSourceTypes(ctx);
    const dimensionNames = dimensions
      .filter(({ sourceType, type, syncEnabled, forceSync }) => {
        if (sourceType === (BUILTIN_SOURCE_TYPE.CostCenters as string)) return false;
        if (sourceType === (BUILTIN_SOURCE_TYPE.ExpenseTypes as string)) return false;
        if (forceSync) return true;
        if (syncEnabled === false) return false;

        // This is a check to stop us from trying to sync NetSuite's Transaction Line
        // Custom Fields and generating errors in stage. Ultimately it may not be
        // needed.
        return type !== CUSTOM_FIELD_TYPE.TransactionColumn;
      })
      .map(({ sourceType }) => sourceType);

    return ApiResponse.ok(dimensionNames);
  } catch (err) {
    // @ts-expect-error TS18046
    if (err.message === "required parameter: orgID") {
      throw ApiResponse.parameterRequired("orgid");
    }

    // @ts-expect-error TS18046
    if (err.message === "No active connector found.") {
      throw ApiResponse.notFound();
    }

    throw ApiResponse.serverError(err);
  }
}

async function updateDimensionFromERP(request: IRequest, ctx: IContext) {
  const dimension = request.pathParams?.dimensionType;
  if (!dimension) throw ApiResponse.parameterRequired("dimensionType");
  let connector: Connector | null = null;

  try {
    const orgID = getOrgID(request.queryParams?.orgid, ctx);
    ctx.logger.verbose(`Requested org ID: ${orgID}.`);

    connector = await Connectors.getActiveConnector(ctx, orgID);

    if (!connector.isDimensionSyncSupported()) {
      return ApiResponse.invalidRequest(`${connector.getType()} is not valid for this endpoint.`);
    }

    const resetQueryParam = request.queryParams?.reset;
    const reset = resetQueryParam === "true";
    const forceManualSync = reset !== undefined;
    ctx.logger.verbose(`Getting dimension ${dimension} for org ${orgID}...`);
    const complete = await connector.syncERPDimension({ ctx, dimension, forceManualSync, reset });

    if (forceManualSync) {
      return ApiResponse.ok({ complete });
    }

    return ApiResponse.noContent();
  } catch (error) {
    if ((error as CIDError)?.details?.missingSecret) {
      throw ApiResponse.notFound((error as CIDError)?.message);
    }
    if (error instanceof AuthError || error instanceof PermissionError) {
      throw ApiResponse.fromError(error);
    }

    // @ts-expect-error TS18046
    if (error.message?.includes("Unknown dimension:")) {
      throw ApiResponse.notFound();
    }

    // @ts-expect-error TS18046
    if (error.message === "No active connector found.") {
      throw ApiResponse.notFound();
    }

    ctx.logger.error("An error occured: ", { error: CIDError.exposeErrorProperties(error) });
    throw ApiResponse.serverError(error);
  }
}

async function getAllConnectors(_request: IRequest, ctx: IContext) {
  try {
    //Get an instance for each registered connector type.
    const configs = await Connectors.getConfigs(ctx.user.orgID, null, ctx);
    const connectors = configs?.map((c) => Connectors.getInstance(ctx, c)) ?? [];

    //Build the response body.
    const data = buildGetAllConnectorsResponse(connectors);

    return ApiResponse.ok(data);
  } catch (error) {
    // @ts-expect-error TS18046
    ctx.logger.error(error?.message || error, { error: CIDError.exposeErrorProperties(error) });
    throw ApiResponse.serverError(error);
  }
}

export function buildGetAllConnectorsResponse(connectors: Connector[]) {
  //Build the response body.
  const response =
    connectors?.map((connector) => {
      const ID = connector.getID();
      const configured = connector.isConfigured(
        connector.connectorInfo as unknown as IConnectorInstanceConfig,
      );
      const connectorClass = connector.getClass();
      const connectorName = connector.getName();
      const connectorType = connector.getType();
      const isConnected = connector.isConnected();
      const imageURL = connector.getImageURL();

      const data: Record<string, unknown> = {
        ID,
        class: connectorClass,
        configured: configured || false,
        connected: isConnected || false,
        imageURL,
        name: connectorName,
        type: connectorType,
      };

      if (isConnected) {
        data.areCredentialsValid = connector.getAreCredentialsValid();
      }

      return data;
    }) ?? [];

  return response;
}

async function getAuthForm(request: IRequest, ctx: IContext) {
  const connectorType = request.queryParams?.connectortype;
  const isUpdate = request.queryParams?.isUpdate;

  const connected = await Connectors.hasActiveConnector(ctx);
  if (connected && !isUpdate) {
    throw ApiResponse.invalidRequest(
      "An ERP system is already connected. Please disconnect before trying again.",
    );
  }

  try {
    const connector: ClientCredentialsConnector = await Connectors.getByType(connectorType, ctx);
    const formMetadata = connector.getAuthForm();

    return ApiResponse.ok(formMetadata);
  } catch (error) {
    // @ts-expect-error TS18046
    ctx.logger.error(error?.message || error, { error: CIDError.exposeErrorProperties(error) });
    throw ApiResponse.serverError(error);
  }
}

async function saveERPCredentials(request: IRequest, ctx: IContext) {
  ctx.logger.verbose("In saveERPCredentials()");

  try {
    const { requestBody } = request;

    assert(requestBody, "Missing request body");
    assert(requestBody.connectorType, "Missing property: connectorType");
    assert.strictEqual(
      typeof requestBody.connectorType,
      "string",
      "Property connectorType should be a string",
    );

    assert(requestBody.credentials, "Missing property: credentials");
    assert.strictEqual(
      typeof requestBody.credentials,
      "object",
      "Property credentials should be an object",
    );

    if (requestBody.forCenter !== undefined && requestBody.forCenter !== null) {
      assert.strictEqual(
        typeof requestBody.forCenter,
        "boolean",
        "Property forCenter should be a boolean",
      );
    }

    const forCenter = !!requestBody.forCenter;
    const { connectorType, credentials } = requestBody;
    const connector = await Connectors.getByType<ClientCredentialsConnector>(connectorType, ctx);

    ctx.logger.verbose(`Retrieved connector: ${connector.constructor.name}`);

    if (!(connector instanceof ClientCredentialsConnector)) {
      throw ApiResponse.invalidRequest(
        `${connectorType} does not authenticate using client credentials.`,
      );
    }

    const config = connector.getConfig() || {};

    await connector.authenticate(ctx, { credentials, clearCredentials: false, forCenter });

    const connected = await Connectors.hasActiveConnector(ctx);

    if (connected) {
      await connector.resetAuthErrorForAllDimensions(ctx);
    }

    // We only want to be connected once all the credentials have been passed, so wait for the ERP credentials
    if (!forCenter) {
      await connector.saveConnectorInstanceConfig(ctx.user.orgID, config, ctx);
    }

    return ApiResponse.noContent();
  } catch (error) {
    if (error instanceof assert.AssertionError) {
      throw ApiResponse.invalidRequest(error.message);
    }

    // @ts-expect-error TS18046
    if (error.message === "Unauthorized.") {
      ctx.logger.error("ERP credentials are invalid.");
      throw ApiResponse.unauthorized("Invalid ERP credentials.");
    }

    // @ts-expect-error TS18046
    if (error.message === "Missing connectorInfo.") {
      throw ApiResponse.invalidRequest(
        `Unknown connector type: ${request.requestBody.connectorType}`,
      );
    }

    // @ts-expect-error TS18046
    if (error.message === "Not a FM") {
      throw ApiResponse.invalidRequest(
        "User is not a finance manager. Please enter finance manager credentials.",
      );
    }

    // @ts-expect-error TS18046
    if (error.message === "User not found") {
      throw ApiResponse.notFound("User is not found.");
    }
    ctx.logger.error("Unexpected error:", { error: CIDError.exposeErrorProperties(error) });
    throw ApiResponse.serverError(error);
  }
}

async function getAuthorizationURL(request: IRequest, ctx: IContext) {
  //Make sure there are no other connectors connected.
  try {
    ctx.logger.verbose("Checking if org is connected to an ERP system...");
    const activeConnector = await Connectors.getActiveConnector(ctx);
    if (activeConnector) {
      ctx.logger.verbose("Org is already connected to an ERP system.", { activeConnector });
      throw ApiResponse.invalidRequest(
        "An ERP system is already connected. Please disconnect before trying again.",
      );
    }
  } catch {
    ctx.logger.verbose("Org is not connected to an ERP system.");
  }

  try {
    const connectorTypeCode = request.queryParams?.connectortype;
    if (!connectorTypeCode)
      throw ApiResponse.invalidRequest("Missing connectortype query parameter.");

    const landingPageURI = request.queryParams?.url;
    if (!landingPageURI) throw ApiResponse.invalidRequest("Missing url query parameter.");

    const connector = await Connectors.getByType<OAuthConnector>(connectorTypeCode, ctx);
    const url = connector.getAuthorizationURL(landingPageURI, ctx);
    return ApiResponse.ok({ URL: url });
  } catch (error) {
    if (ApiResponse.isApiResponse(error)) throw error;

    // @ts-expect-error TS18046
    if (error.message.toLowerCase().startsWith("missing")) {
      throw ApiResponse.invalidRequest("Invalid value for connectortype.");
    }

    // @ts-expect-error TS18046
    ctx.logger.error(error?.message || error, { error: CIDError.exposeErrorProperties(error) });
    throw ApiResponse.serverError(error);
  }
}

export async function getChangeList(request: IRequest, ctx: IContext) {
  try {
    getOrgID(request.queryParams?.orgid, ctx);

    const fromDate = request.queryParams?.fromdate;
    const toDate = request.queryParams?.todate;
    const postingDate = request.queryParams?.postingdate ?? Time.normalizeDate(Time.now());
    if (!postingDate) throw ApiResponse.invalidRequest("Could not infer postingdate.");
    const includeAlreadyExported = CIDUtils.asBool(request.queryParams?.includealreadyexported);

    if (!fromDate) throw ApiResponse.invalidRequest("Missing fromdate.");
    if (!toDate) throw ApiResponse.invalidRequest("Missing todate.");
    if (toDate <= fromDate) throw ApiResponse.invalidRequest("todate must be after fromdate.");
    const formattedFromDate = Utils.getFormattedISODate(fromDate, false);
    const formattedToDate = Utils.getFormattedISODate(toDate, true);
    if (!formattedFromDate)
      throw ApiResponse.invalidRequest("fromdate is not in YYY-MM-ddThh:mm:ss.nnn format.");
    if (!formattedToDate)
      throw ApiResponse.invalidRequest("todate is not in YYY-MM-ddThh:mm:ss.nnn format.");

    const connector = await Connectors.getActiveConnector(ctx);
    const allSettings = connector.getConfig();
    const { advancedSettings } = allSettings;
    const exportSettings = new ExportSettings(allSettings.exportSettings);
    const sourceTypes = await connector.getSourceTypes(ctx);

    const statusCodes: ExpenseStatusType[] = [];
    if (advancedSettings.exportUnsubmitted) statusCodes.push(...UNSUBMITTED_OOP_STATUSES);
    if (advancedSettings.exportSubmitted) statusCodes.push("submitted");
    if (advancedSettings.exportReviewed) statusCodes.push("approved");
    if (advancedSettings.exportReadyToPost) statusCodes.push("readyToPost");

    ctx.logger.verbose("Getting expenses, general ledger accounts, and expense types...");

    // Override the type here to ensure we don't access properties that won't be/ available when forExport == true
    let expenses = await Expenses.getAll<IExpenseForExport>(ctx, {
      fromDateTime: formattedFromDate,
      toDateTime: formattedToDate,
      expenseStatusCodes: statusCodes,
      forExport: true,
      limit: 1250,
    });

    if (expenses.length === 0) {
      ctx.logger.verbose("No expenses returned. Nothing to export.");
      return ApiResponse.ok({ total: 0, changeSets: [] });
    }

    // granting user FM role to get all required mapping data
    if (!ctx.user.hasRole(RoleCode.FM)) ctx.user.roles.push(RoleCode.FM);
    // TODO: These can be run in parallel after we upgrade to AWS v3
    // (shared connections make this unstable with v2, and not recommended).
    const { items: allAccounts } = await GeneralLedger.get(ctx);
    const allExpenseTypes = await ExpenseTypes.getAll(ctx);
    const allCostCenters = await CostCenters.getAll(ctx);
    const allUsers = await Users.getAll(ctx);
    const allCards = await Cards.getAll(ctx);
    const allFields = ((await Forms.getExpenseFields(ctx, {
      insertListItems: false,
      showDeleted: false,
      showCenterManagedFields: true,
    }).catch(() => [])) || []) as IFormField[];
    ctx.logger.verbose(`Retrieved ${JSON.stringify(allFields)} fields`);

    const customRecordFieldSettings = exportSettings.getCustomRecordFieldSettings();

    const exportableFields = allFields.filter(
      ({ ID, connectorTypeCode }) =>
        connectorTypeCode === connector.getType() || customRecordFieldSettings?.[ID],
    );

    ctx.logger.verbose(
      `${JSON.stringify(exportableFields)} fields are exportable to ERP ${connector.getType()}`,
    );

    //Filter out expenses that have already been exported.
    ctx.logger.verbose(
      `${expenses.length} expenses returned. Removing expenses that have already been exported.`,
    );
    expenses = expenses.filter((expense) => {
      // Usually we want to filter out expenses that have been successfully exported.
      // But if an expense is sent back after it's been exported, we should include it.
      return !ChangeList.shouldSkipExpense(expense, includeAlreadyExported);
    });

    ctx.logger.verbose(`${expenses.length} expenses to export.`);

    ctx.logger.verbose("Calculating total...");

    ctx.logger.verbose("Building changelist...");
    const changeList = new ChangeList({
      postingDate,
      allExpenseTypes,
      allAccounts,
      allCostCenters,
      allUsers,
      allFields,
      allCards,
      exportableFields,
      exportSettings,
      sourceTypes,
      includeAlreadyExported,
    });
    const results = await changeList.build(expenses, ctx);

    //If we're about to export to QuickBooks, then refresh the token at the start of the process to
    //minimize race conditions during the export.
    if (
      connector.getType() === ERP_TYPE_CODE.QuickBooks ||
      connector.getType() === ERP_TYPE_CODE.QuickBooksNP
    ) {
      ctx.logger.verbose("Refreshing QuickBooks access token before the export begins...");
      const token = await (connector as QuickBooksOnlineConnector).getToken(ctx);
      await QuickBooksOnlineConnector.refreshToken(connector.connectorInfo, token, ctx);
    }

    return ApiResponse.ok({
      total: results.totalAmountInPennies,
      changeSets: results.changeSets,
    });
  } catch (error) {
    // @ts-expect-error TS18046
    if (error.name === "ValidationError") throw ApiResponse.invalidRequest(error.message);

    const errorMessage: string | undefined = _.get(error, "message");

    if (!errorMessage) {
      ctx.logger.error("Unexpected error.", { error: CIDError.exposeErrorProperties(error) });
      throw ApiResponse.serverError(error);
    }

    // @ts-expect-error TS2339
    if (errorMessage.toLowerCase() === "unauthorized") {
      throw ApiResponse.unauthorized();
    }

    ctx.logger.error(errorMessage, { error: CIDError.exposeErrorProperties(error) });
    throw ApiResponse.serverError(error);
  }
}

async function getConfiguration(request: IRequest, ctx: IContext) {
  try {
    getOrgID(request.queryParams?.orgid, ctx);

    const connector = await Connectors.getActiveConnector(ctx);
    const config = connector.getConfig();
    return ApiResponse.ok({
      advancedSettings: config.advancedSettings,
      exportSettings: config.exportSettings,
      importSettings: config.importSettings,
    });
  } catch (error) {
    const errorMessage = (error as Error)?.message;
    // @ts-expect-error TS18046
    ctx.logger.error(errorMessage || error, { error: CIDError.exposeErrorProperties(error) });

    switch (errorMessage?.toLowerCase()) {
      case "unauthorized":
        throw ApiResponse.unauthorized();

      case "no active connector found.":
        throw ApiResponse.invalidRequest(errorMessage);
    }
    throw ApiResponse.serverError(error);
  }
}

async function getCostCenters(request: IRequest, ctx: IContext) {
  try {
    const connector = await Connectors.getActiveConnector(ctx);
    const items = await connector.getCostCenters(ctx, request.queryParams);
    return ApiResponse.ok(items);
  } catch (error) {
    // @ts-expect-error TS18046
    ctx.logger.error(error?.message || error, { error: CIDError.exposeErrorProperties(error) });
    if (error instanceof AuthError || error instanceof PermissionError) {
      throw ApiResponse.fromError(error);
    }

    // @ts-expect-error TS18046
    if (error.message.toLowerCase() === "unauthorized") {
      throw ApiResponse.unauthorized();
    }

    throw ApiResponse.serverError(error);
  }
}

async function getSourceTypes(_request: IRequest, ctx: IContext) {
  try {
    const connector = await Connectors.getActiveConnector(ctx);
    const sourceTypes = await connector.getSourceTypes(ctx);
    return ApiResponse.ok(sourceTypes);
  } catch (error) {
    // @ts-expect-error TS18046
    switch (error.message.toLowerCase()) {
      case "unauthorized": {
        return ApiResponse.unauthorized();
      }
      case "no active connector found.": {
        throw ApiResponse.notFound("No connector connected.");
      }
      default: {
        // @ts-expect-error TS18046
        ctx.logger.error(error?.message || error, { error: CIDError.exposeErrorProperties(error) });
        throw ApiResponse.serverError();
      }
    }
  }
}

async function handleOAuthCallback(request: IRequest, ctx: IContext) {
  try {
    //Since we need to use proxy+ in order to return a 301, we need to use a Proxy+ endpoint.
    //But since we can't set a proxy endpoint on a specific resource name,
    //we need to check for it in code.
    const path = request.pathParams?.proxy;
    if (path !== "callback") throw ApiResponse.notFound();

    //Make sure we have the full requestURI because we need it to verify the callback before
    //attempting to exchange the authorization code for an access token.
    if (!request.requestURI) {
      ctx.logger.error(
        "Property requestURI was not included in the request. Check API Gateway configuration",
      );
      throw ApiResponse.serverError();
    }

    //When we get a callback, we need to check the state query param, because it contains the orgID which we'll need
    //to get the connector info and update the config.
    if (!request.queryParams?.state)
      throw ApiResponse.invalidRequest("Missing state query parameter.");

    //Make sure we received a "state" query parameter and then parse it.
    //We need org ID, connector type, and an anti forgery token
    const stateValues = State.parse(request.queryParams?.state);
    ctx.logger.verbose("OAuth authorization callback received with the following state values.", {
      stateValues,
    });

    //Get a connector instance and attempt to exchange the code for a token.
    const connectorInfo = await Connectors.getConfigs(
      stateValues.orgID,
      stateValues.connectorType,
      ctx,
    );
    const connector = Connectors.getInstance<OAuthConnector>(ctx, connectorInfo[0]);

    //If there is an error authenticating, or if the user cancels the authentication process, then we will
    //receive the error query parameter, with a reason. If authentication is successful, then we'll
    //receive the code query parameter, with a temporary authorization code that must be exchanged for
    //an access token.
    const authError = request.queryParams?.error;
    if (authError) {
      //Get the URI to redirect to on auth failure. If it doesn't exist in the config,
      //then grab the setup wizard URI and remove "/connectors" from the path. this is the
      //URL to the main integration tiles page.
      let redirectURL: string = connectorInfo[0]?.connectorsURI ?? "";
      if (!redirectURL) {
        redirectURL = connectorInfo[0]?.setupWizardURI ?? "";
        redirectURL = redirectURL.replace("/connectors", "");
      }

      if (authError.toLowerCase() === "access_denied") {
        ctx.logger.verbose(`Authentication cancelled. Redirecting browser to ${redirectURL}...`);
        return ApiResponse.movedPermanently(redirectURL);
      }

      //If we get called with an error query param, but without an actionable error code,
      //log the error and return a server error. We can fail hard because we should either
      //handle the error code, or we've reached a pathological corner case.
      ctx.logger.error(authError);
      throw ApiResponse.serverError();
    }

    //If the callback URL doesn't include the error query parameter, then it should include the code
    //query parameter. If it doesn't exist, then something else went wrong on the QuickBooks side.
    //In this case there's nothing we can do but have an engineer investigate
    if (!request.queryParams?.code) {
      throw ApiResponse.invalidRequest("Missing code query parameter.");
    }

    //Since we received the code query parameter, we can pass the request to the callback handler.
    await connector.handleAuthCallback(request, ctx);

    const redirectURL = stateValues.landingPageURL;
    ctx.logger.verbose(`Redirecting browser to ${redirectURL}...`);
    return ApiResponse.movedPermanently(redirectURL);
  } catch (error) {
    // @ts-expect-error TS18046
    if (error.message.startsWith("Missing")) {
      // @ts-expect-error TS18046
      ctx.logger.error(error?.message || error, { error: CIDError.exposeErrorProperties(error) });
      // @ts-expect-error TS18046
      throw ApiResponse.invalidRequest(error.message);
    }
    // @ts-expect-error TS18046
    ctx.logger.error(error?.message || String(error), {
      error: CIDError.exposeErrorProperties(error),
    });
    throw ApiResponse.serverError();
  }
}

export function extractErrorsFromChangeSet(changeSet: IChangeSet | undefined): SyncErrors {
  const allErrors: SyncErrors = { errors: [], splitsErrors: {} };

  if (changeSet?.errors?.length) {
    for (const error of changeSet.errors) {
      const [type, splitID] = error.split(" ");
      if (type === "Split" && splitID) {
        const splitErrors = allErrors.splitsErrors[splitID] ?? [];
        splitErrors.push(error);
        allErrors.splitsErrors[splitID] = splitErrors;
      } else {
        allErrors.errors.push(error);
      }
    }
  }
  return allErrors;
}

async function postChangeSet(request: IRequest, ctx: IContext) {
  try {
    const changeSet: IChangeSet = request.requestBody;
    ChangeList.validateChangeSet(changeSet);

    // Make sure there are no errors before attempting to execute the change set.
    let hadErrors = Boolean(changeSet?.errors?.length);

    const changes = changeSet?.changes ?? [];
    if (!hadErrors && changes.length === 0) {
      ctx.logger.verbose("No changes to process. Exiting.");
      return ApiResponse.noContent();
    }

    const allErrors: SyncErrors = extractErrorsFromChangeSet(changeSet);

    const connector = await Connectors.getActiveConnector(ctx);
    const config = connector.getConfig();
    const shouldArchiveExpense = Boolean(config?.exportSettings?.archiveExpenses);
    ctx.logger.verbose(`Connector is ${connector.getName()}.`, { shouldArchiveExpense });

    // We want to process all splits even if some of them have errors detected previously.
    for (const change of changes) {
      ctx.logger.verbose(`Executing ${change.entityType} change in ${connector.getName()}...`, {
        change,
      });
      change.data.expenseID = changeSet.expenseID;
      const { splitID } = change.data;

      // WARNING! It is very important to initialize splitsErrors to empty array for every split being exported.
      // Absence of split ID in splitErrors has a different meaning in expenses service -
      // it means split was not part of export (likely already exported before).
      // For that reason expense service skips splits that are not present in splitErrors
      // and as a result does not update export info in MongoDB!
      if (splitID) {
        allErrors.splitsErrors[splitID] ??= [];
      }

      // If particular expense/split (or the expense itself) already has errors, skip rest of its changes
      const changeHasErrors = Boolean(
        splitID ? allErrors.splitsErrors[splitID]!.length : allErrors.errors.length,
      );
      if (changeHasErrors) {
        continue;
      }

      try {
        await connector.executeChange(change, ctx);
      } catch (error) {
        // If we get an error here, we want to add the error to the expense, but continue processing the changeset.
        // This allows us to process splits individually, while keeping them associated with their parent expense.
        hadErrors = true;
        const errorString = (error as Error).message ?? String(error);
        allErrors.errors.push(errorString);
        if (splitID) {
          allErrors.splitsErrors[splitID]!.push(errorString);
        }
      }
    }

    // Consolidate duplicate errors
    allErrors.errors = [...new Set(allErrors.errors)];
    for (const splitID of Object.keys(allErrors.splitsErrors)) {
      allErrors.splitsErrors[splitID] = [...new Set(allErrors.splitsErrors[splitID])];
    }

    // granting user FM role to correctly set export status for exported expenses
    if (!ctx.user.hasRole(RoleCode.FM)) ctx.user.roles.push(RoleCode.FM);

    await Expenses.updateExportStatus(ctx, { expenseID: changeSet.expenseID, allErrors });
    ctx.logger.verbose("Export results added to expense.");

    if (hadErrors) {
      // If we are coming here that means there was an error
      // Return 409 and the errors
      ctx.logger.warn("There were errors, returning conflict response.", { allErrors });
      throw ApiResponse.conflict(JSON.stringify(allErrors));
    }

    if (shouldArchiveExpense) {
      await Expenses.archive(changeSet.expenseID, ctx);
    } else {
      ctx.logger.verbose("Archive setting is false. Expense will not be archived.");
    }

    return ApiResponse.noContent();
  } catch (error) {
    const errorMessage = (error as Error)?.message || String(error);

    if ((error as { name?: string }).name === "ValidationError") {
      throw ApiResponse.invalidRequest(errorMessage);
    }

    ctx.logger.error(errorMessage, { error: CIDError.exposeErrorProperties(error) });

    switch (errorMessage.toLowerCase()) {
      case "invalid entitytype":
        throw ApiResponse.invalidRequest(`Invalid entityType: ${request.requestBody.entityType}.`);
      case "unauthorized":
        throw ApiResponse.unauthorized();
    }
    throw ApiResponse.serverError(error);
  }
}

async function getCustomFormsByTypeFromERP(request: IRequest, ctx: IContext) {
  ctx.logger.verbose("Getting custom forms from ERP.");
  try {
    const formType = request.pathParams?.formType;
    if (!formType) throw ApiResponse.parameterRequired("formType");

    const orgID = getOrgID(request.queryParams?.orgid, ctx);
    const connector = await Connectors.getActiveConnector(ctx, orgID);

    if (!(connector instanceof NetSuiteConnectorV2)) {
      throw ApiResponse.invalidRequest(`${connector.getType()} is not valid for this endpoint.`);
    }

    const result = await connector.getCustomFormsByType(formType, ctx);

    return ApiResponse.ok(result);
  } catch (error) {
    // @ts-expect-error TS18046
    if (error.statusCode) {
      throw error;
    }
    if (isAxiosError(error)) {
      // error.request is too large to write to logs.
      // actual request details are stored in error.config
      delete error.request;
    }
    ctx.logger.error("Error getting custom forms from ERP.", {
      error: CIDError.exposeErrorProperties(error),
    });
    // @ts-expect-error TS18046
    if (error.message.toLowerCase().startsWith("missing"))
      // @ts-expect-error TS18046
      throw ApiResponse.invalidRequest(error.message);

    // @ts-expect-error TS18046
    if (error.message.toLowerCase().startsWith("unauthorized")) {
      throw ApiResponse.unauthorized();
    }

    throw ApiResponse.serverError();
  }
}

async function updateConfiguration(request: IRequest, ctx: IContext) {
  try {
    //TODO: Add request validation logic.
    //Our validator class in common didn't validate the request body against the
    //swagger model, and I don't have time to fix it right now.
    //The code below will only accept values from white-listed property paths.
    //UPDATE: cid-service does validate against swagger. Remove this comment after migration

    getOrgID(request.queryParams?.orgid, ctx);

    const connector = await Connectors.getActiveConnector(ctx);
    const config = await connector.getConfig();
    const accounts = await connector.getAccounts(ctx).catch(() => []);
    const accountMap = _.keyBy(accounts, (account) => account.ID);

    setChangedValues(request.requestBody, config, accountMap);
    ctx.logger.verbose("Instance configuration updated with values from request.", { config });

    await connector.saveConnectorInstanceConfig(ctx.user.orgID, config, ctx);

    return ApiResponse.noContent();
  } catch (error) {
    //TODO: Remove after testing.
    // @ts-expect-error TS18046
    ctx.logger.error(error.message, { error });
    return ApiResponse.noContent();
  }
}

export function setChangedValues(
  configChanges,
  config,
  accountMap: Record<string, IAccount> | null = null,
) {
  if (!configChanges || !config) {
    throw new Error("Inputs configChanges and config cannot be null.");
  }
  const mutableProperties = [
    "advancedSettings.exportUnsubmitted",
    "advancedSettings.exportSubmitted",
    "advancedSettings.exportReviewed",
    "advancedSettings.exportReadyToPost",

    "exportSettings.archiveExpenses",

    "exportSettings.businessExpenses.accountToCredit",
    "exportSettings.businessExpenses.exportType",
    "exportSettings.businessExpenses.form",

    "exportSettings.personalExpenses.accountToCredit",
    "exportSettings.personalExpenses.exportType",
    "exportSettings.personalExpenses.form",

    "exportSettings.reimbursableExpenses.accountToCredit",
    "exportSettings.reimbursableExpenses.exportType",
    "exportSettings.reimbursableExpenses.form",

    "importSettings.costCenters.source",
  ];

  for (const fullyQualifiedPropertyName of mutableProperties) {
    let newValue = _.get(configChanges, fullyQualifiedPropertyName);
    if (
      accountMap &&
      newValue?.externalID &&
      fullyQualifiedPropertyName.endsWith(".accountToCredit")
    ) {
      const { ID, externalID, name, code } = accountMap[newValue?.externalID] ?? newValue;
      newValue = {
        externalID: externalID ?? ID,
        name,
        code,
      };
    }
    if (newValue !== undefined && newValue !== null) {
      _.set(config, fullyQualifiedPropertyName, newValue);
    }
  }

  for (const key of ["businessExpenses", "personalExpenses", "reimbursableExpenses"]) {
    _.unset(config, `exportSettings.${key}.possibleExportTypes`);
  }

  for (const key of ["costCenters"]) {
    _.unset(config, `importSettings.${key}.possibleSources`);
  }
}

// TODO: This function should either be called with PUT, or there should be a separate POST
//       call for creating a new source type.
async function upsertSourceType(request: IRequest, ctx: IContext) {
  const sourceType = request.pathParams?.sourceType as BUILTIN_SOURCE_TYPE | undefined;
  if (!sourceType) throw ApiResponse.parameterRequired("sourceType");
  const body = request.requestBody ?? {};

  try {
    const connector = await Connectors.getActiveConnector(ctx);
    const sourceTypes = await connector.getSourceTypes(ctx);
    let result: ISourceType | undefined;

    if (Connector.hasSourceType(sourceTypes, sourceType)) {
      const data = connector.getUserEditableSourceTypeChanges(body);
      result = await connector.updateDimension(sourceType, data, ctx);
    } else {
      body.sourceType = sourceType;
      const data = connector.getUserCreatableSourceTypeProperties(body);
      result = await connector.createDimension(data, ctx);
    }

    return ApiResponse.ok(result);
  } catch (error) {
    const message = (error as Error)?.message;
    ctx.logger.error(message, { error });

    if (message === "No active connector found.") {
      throw ApiResponse.invalidRequest(message);
    }

    if (message.includes("Missing field(s):")) {
      throw ApiResponse.invalidRequest(message);
    }

    if (message.includes("Unsupported Feature:")) {
      throw ApiResponse.invalidRequest(message);
    }

    if (message.includes("Unexpected Data:")) {
      throw ApiResponse.invalidRequest(message);
    }

    switch (message.toLowerCase()) {
      case "unauthorized":
        throw ApiResponse.unauthorized();
    }
    throw ApiResponse.serverError(error);
  }
}

export function getOrgID(orgID: string | undefined, ctx: IContext) {
  if (ctx.user?.hasRole(RoleCode.CR)) {
    ctx.logger.info("Endpoint invoked by CR...");

    if (!orgID) throw new Error("required parameter: orgID");

    _.set(ctx, "user.orgID", orgID);
  } else if (!ctx.user?.orgID) {
    throw new Error("required parameter: orgID");
  }

  return ctx.user.orgID;
}
