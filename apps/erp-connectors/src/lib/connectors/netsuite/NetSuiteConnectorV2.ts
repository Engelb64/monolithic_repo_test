import assert from "assert";
import _ from "lodash";

import { ApiResponse, isValidDateTime, Time, type IContext } from "@core/common";
import { getDBClient } from "@core/dynamodb";

import type { IChange } from "../../changelist/ChangeList";
import { NetsuiteClient } from "../../clients/NetsuiteClient";
import NetsuiteDataConverter from "../../clients/NetsuiteDataConverter";
import NetSuiteRequests from "../../clients/NetsuiteRequests";
import { NetSuiteSOAPClient } from "../../clients/NetSuiteSOAPClient";
import { NetSuiteVendorBill } from "../../clients/NetSuiteVendorBill";
import { Users } from "../../clients/Users";
import type { BUILTIN_SOURCE_TYPE } from "../base/BUILTIN_SOURCE_TYPE";
import type { IDimensionValues } from "../base/CenterDataFormat";
import { ClientCredentialsConnector } from "../base/ClientCredentialsConnector";
import { Connector } from "../base/Connector";
import type { IAccount } from "../base/IAccount";
import type { IConnectorInstanceConfig } from "../base/IConnectorInfo";
import type { ICostCenter } from "../base/ICostCenter";
import type { IERPCustomDimension } from "../base/IERPCustomDimension";
import type { ISourceType } from "../base/ISourceType";
import { AuthError } from "../errors/AuthError";
import { CUSTOM_FIELD_TYPE } from "./CUSTOM_FIELD_TYPE";
import { ERR_CODE } from "./ERR_CODE";

const NETSUITE_POSTING_DATE_TOGGLE = "erpconnectors.netsuite.postingDate";

export class NetSuiteConnectorV2 extends ClientCredentialsConnector {
  /**
   * Returns a value indicating if this specific connector version supports syncing dimensions.
   */
  isDimensionSyncSupported(): boolean {
    return true;
  }

  async upsertJournalEntryForReimbursibleExpense(change: IChange, ctx: IContext) {
    return this.upsertJournalEntry(change, ctx);
  }

  async upsertJournalEntryForPersonalExpense(change: IChange, ctx: IContext) {
    return this.upsertJournalEntry(change, ctx);
  }

  async upsertJournalEntryForBusinessExpense(change: IChange, ctx: IContext) {
    return this.upsertJournalEntry(change, ctx);
  }

  async upsertJournalEntry(change: IChange, ctx: IContext) {
    const credentials = await this.getERPCredentials(ctx);
    const sourceTypes = await this.getSourceTypes(ctx);
    const client = new NetsuiteClient(credentials);
    const { url, body, method } = NetSuiteRequests.upsertJournalEntry(
      change,
      sourceTypes,
      client.accountToUrl(),
    );

    if (ctx.user.hasToggle(NETSUITE_POSTING_DATE_TOGGLE)) {
      const postingDate = change?.data?.postingDate;
      body.tranDate = new Date(postingDate).toISOString();
    }

    ctx.logger.info("Sending request to NetSuite", { url, body, method });

    const response = await client.callAPI(ctx, {
      method,
      url,
      body,
    });

    NetSuiteConnectorV2.handleUpsertError(
      response,
      "Could not create/update the journal entry, an unknown error occurred.",
      ctx,
    );
  }

  async executeChange(change: IChange, ctx: IContext) {
    try {
      switch (change.entityType) {
        case "journalEntry":
          if (change?.data?.isOOP) {
            await this.upsertJournalEntryForReimbursibleExpense(change, ctx);
          } else if (change?.data?.isPersonal) {
            await this.upsertJournalEntryForPersonalExpense(change, ctx);
          } else {
            await this.upsertJournalEntryForBusinessExpense(change, ctx);
          }

          break;
        case "vendorBill": {
          await this.upsertVendorBill(change, ctx);
          break;
        }
        default:
          throw new Error("Invalid entityType.");
      }
    } catch (err) {
      if (err instanceof AuthError) {
        await this.updateAllDimensionError(err, ctx);
      }
      throw err;
    }
  }

  async getSourceTypes(ctx: IContext): Promise<ISourceType[]> {
    // Because NetSuite updates source types more often, and because users can add source types, it's important to
    // make sure that we still have an up-to-date version by retrieving them from DynamoDB.
    const response = await getDBClient(ctx).get<IConnectorInstanceConfig>("ConnectorInstances", {
      ID: this.getID(),
    });

    const { sourceTypes } = response;
    const modifiers = {
      costcenters: `Import Departments from ${this.connectorInfo.name}`,
      expensetypes: `Import Accounts from ${this.connectorInfo.name}`,
    };
    sourceTypes.forEach(
      (item) => (item.description = modifiers[item.sourceType] || item.description),
    );
    return sourceTypes || [];
  }

  /**
   * getSourceTypeUpdate takes data sent by a user and creates an object containing the ISourceType properties
   * that need to be updated.
   * @param data user provided data to create source type update from
   * @returns ISourceType properties to be updated
   */
  getUserEditableSourceTypeChanges(
    data: any,
  ): Partial<ISourceType> & { error: string; synced: boolean } {
    const update = super.getUserEditableSourceTypeChanges(data);
    const { mappingField, mappingName, synced, error, isNameField } = data;

    if (mappingField !== undefined) update.mappingField = mappingField;
    if (mappingName !== undefined) update.mappingName = mappingName;

    // We don't want to update sync information if only mapping was updated
    if (mappingName !== undefined && synced === undefined && error === undefined) {
      // @ts-expect-error TS2790
      delete update.error;
      delete update.syncEnabled;
      // @ts-expect-error TS2790
      delete update.synced;
    }

    if (isNameField !== undefined) Connector.copyPropertyAsBool(update, data, "isNameField");

    return update;
  }

  /**
   * getUserCreatableSourceTypeProperties takes data sent by a user and creates an object containing the ISourceType
   * properties that can be used to to create a source type. It throws an error if properties that are required aren't
   * present.
   * @param data an object containing the properties the user is trying to create a Source Type with
   * @returns ISourceType properties that can be used to create a source type
   */
  getUserCreatableSourceTypeProperties(
    data: any,
  ): Partial<ISourceType> & { name: string; sourceType: string } {
    const newSourceType = super.getUserCreatableSourceTypeProperties(data);
    const { type, sourceField, mappingField, mappingName } = data;

    if (type) newSourceType.type = type;
    if (sourceField) newSourceType.sourceField = sourceField;
    if (mappingField) newSourceType.mappingField = mappingField;
    if (mappingName) newSourceType.mappingName = mappingName;

    return newSourceType;
  }

  /**
   * This method updates sourceTypes array in the connector instance by adding or updating custom dimensions.
   * @param sourceTypeName Name of the dimension that is being added or updated
   * @param data Data that is being added or updated
   * @param ctx Context
   * @returns ISourceType structure that was added or updated
   */
  public async updateDimension(
    sourceTypeName: BUILTIN_SOURCE_TYPE,
    data: Partial<ISourceType>,
    ctx: IContext,
  ): Promise<ISourceType | undefined> {
    const sourceTypes = await this.getSourceTypes(ctx);

    // mutates sourceTypes and returns updates made to the given source type
    const sourceType = this.updateSourceType(sourceTypes, sourceTypeName, data);
    ctx.logger.verbose("updating netsuit dimension", { data });
    await this.saveConnectorInstanceSourceTypes(ctx.user.orgID, sourceTypes, ctx);

    return sourceType;
  }

  /**
   * createDimension takes ISourceType properties for creating a new ISourceType and creates it.
   * It returns the final source type that was created.
   * @param data takes ISourceType properties for creating a new ISourceType
   * @param ctx a Center ID context
   * @returns the created source type
   */
  public async createDimension(data: Partial<ISourceType>, ctx: IContext): Promise<ISourceType> {
    const sourceTypes = await this.getSourceTypes(ctx);

    // mutates sourceTypes and returns the created source type
    const sourceType = this.createSourceType(sourceTypes, data);

    await this.saveConnectorInstanceSourceTypes(ctx.user.orgID, sourceTypes, ctx);

    return sourceType;
  }

  /**
   * Takes a list of source types and returns a new list which has any links between a source type and the name field
   * severed.
   * @param sourceTypes list of source types
   * @returns the list of source types with all links to the name field removed
   */
  static clearNameFieldLinks(sourceTypes: ISourceType[]): ISourceType[] {
    return sourceTypes.map((sourceType) => {
      if (sourceType.isNameField) {
        delete sourceType.isNameField;
      }

      return sourceType;
    });
  }

  /**
   * Takes a list of source types and a source type name and data to updated. It mutates the original list and returns
   * the source type that it updated. If no source type with the given name is found, returns null.
   * @param sourceTypes list of source types to be updated
   * @param sourceTypeName name of the source type to be updated
   * @param data updates to be made to the source type
   * @returns the updated source type, null if no source type was found
   */
  updateSourceType(
    sourceTypes: ISourceType[],
    sourceTypeName: string,
    data: Partial<ISourceType>,
  ): ISourceType | undefined {
    // Only one source type can be linked to the "Name" field, so if we are linking one, we need to make sure to
    // clear any link that another source type might have.
    let adjustedSourceTypes = sourceTypes;
    if (data.isNameField) {
      adjustedSourceTypes = NetSuiteConnectorV2.clearNameFieldLinks(sourceTypes);
    }

    const target = adjustedSourceTypes?.find((item) => item.sourceType === sourceTypeName);

    if (!Connector.hasSourceType(adjustedSourceTypes, sourceTypeName)) {
      return undefined;
    }

    const isUpdatingSyncEnabled =
      data.syncEnabled !== undefined &&
      data.syncEnabled !== null &&
      target?.syncEnabled !== data.syncEnabled;

    if (isUpdatingSyncEnabled) {
      data.syncEnabledOn = data.syncEnabled ? Time.now() : null;
    }

    data.forceSync = Boolean(data.forceSync);

    const now = Time.now();

    if (!isUpdatingSyncEnabled || (isUpdatingSyncEnabled && data.error)) {
      data.syncDateTime = now;
    }

    if (data.synced) {
      data.dateTime = now;

      // if we synced successfully, then we can clear any previous errors.
      if (!data.error) {
        data.error = null;
        data.errorType = null;
      }
    }

    // don't clean error if sync is disabled and we don't update error and syncDateTime
    if (isUpdatingSyncEnabled && !data.syncEnabled && !data.error) {
      delete data.forceSync;
      delete data.error;
      delete data.errorType;
      delete data.syncDateTime;
    }

    // don't update syncDateTime when we enable sync
    if (isUpdatingSyncEnabled && data.syncEnabled && data.forceSync) {
      delete data.syncDateTime;
    }

    _.merge(target, data);

    return target;
  }

  /**
   * createSourceType take a list of source types and data to create a new source type with. It
   * mutates the original list and returns the source type that it created. If a source type with
   * the same name as the one being created is found, an error is thrown.
   * @param sourceTypes list of source types to be added to
   * @param data properties to create the source type with
   * @returns the created source type
   */
  createSourceType(sourceTypes: ISourceType[], data: Partial<ISourceType>): ISourceType {
    const { sourceType, syncEnabled, name, type, sourceField, mappingField, mappingName } = data;

    if (Connector.hasSourceType(sourceTypes, sourceType)) {
      throw new Error("Source type already exists");
    }

    const newSourceType = {
      dateTime: null,
      description: `Import ${name} from ${this.connectorInfo.name}`,
      label: name,
      sourceField,
      mappingField,
      mappingName,
      sourceType,
      synced: false,
      syncEnabled: syncEnabled ?? true,
      type,
    } as unknown as ISourceType;

    sourceTypes.push(newSourceType);

    return newSourceType;
  }

  async getAccounts(ctx: IContext): Promise<IAccount[]> {
    ctx.logger.verbose("Getting accounts from Netsuite...");
    const auth = await this.getERPCredentials(ctx);
    const client = new NetsuiteClient(auth);
    return await client.getAccounts(ctx);
  }

  async getCostCenters(ctx: IContext): Promise<ICostCenter[]> {
    ctx.logger.verbose("Getting departments from Netsuite...");
    const auth = await this.getERPCredentials(ctx);
    const client = new NetsuiteClient(auth);
    return await client.getDepartments(ctx);
  }

  async getDimensionValuesFromERP(
    sourceType: ISourceType,
    ctx: IContext,
  ): Promise<IDimensionValues> {
    const featureFlags = ctx.params?.featureFlags;
    if (!featureFlags) {
      throw ApiResponse.serverError("Feature flags not available");
    }
    // The name of the resource we are looking up depends on the type of dimension we are looking for. Standard
    // dimensions should have a meta.parameter field that will tell us what to look up. Custom Segments and
    // Custom Lists are looked up by their scriptID.
    const resourceName = this.getResourceName(sourceType);
    const lastSyncCheck = sourceType.lastSyncCheck ?? null;
    ctx.logger.info(
      `Getting values from Netsuite. Source type: '${sourceType.sourceType}', Synced: ${lastSyncCheck}`,
    );

    const { paginationMeta, sourceField } = sourceType;
    ctx.logger.info(`Pagination: ${JSON.stringify(paginationMeta)}`);

    const auth = await this.getERPCredentials(ctx);
    const client = new NetsuiteClient(auth);
    const offset = Number.parseInt(paginationMeta?.offset ?? "0");
    const nameProperty = sourceField?.meta?.nameProperty ?? "name";
    const lastModifiedPropertyName =
      sourceType.type === CUSTOM_FIELD_TYPE.CustomSegment ? "lastmodified" : "lastmodifieddate";
    let isAlwaysActive = false;

    // TODO: Ideally this would not be hardcoded and would be congifured on the Connector somehow.
    //       I am hardcoding it here because this is an issue that arose so close to our deadline
    //       for releaseing Netsuite. The issue here is that "task", unlike the ohter standard fields,
    //       does not have the "isinactive" property, so we need to avoid querying for that property.
    if (resourceName === "task") {
      isAlwaysActive = true;
    }

    let sinceDate;
    if (lastSyncCheck && sourceType.type !== "customList") {
      const date = new Date(lastSyncCheck);
      date.setUTCHours(date.getUTCHours() - 1);
      sinceDate = NetSuiteConnectorV2.formatDate(date.toString());
    }

    const orgFlags = await featureFlags.getAllFlags({
      organization: { key: ctx.user.orgID },
    });
    const shouldPrependID = orgFlags["configure-netsuite-prepend-list-item-with-id"];
    const shouldAppendID = orgFlags["configure-netsuite-append-list-item-with-id"];
    const [values, hasMore, pageSize, newOffset] = await client.getDimensionValues(ctx, {
      dimensionName: resourceName,
      nameProperty,
      lastModifiedPropertyName,
      alwaysActive: isAlwaysActive,
      sinceDate,
      offset,
      shouldPrependID,
      shouldAppendID,
    });

    return {
      values,
      lastPage: !hasMore,
      paginationMeta: { pageSize: pageSize.toString(), offset: newOffset.toString() },
    };
  }

  async getCustomFormsByType(formType: string, ctx: IContext) {
    ctx.logger.verbose(`Getting custom forms of type '${formType}' from Netsuite...`);
    const clientInfo = await this.getERPCredentials(ctx);
    const client = new NetSuiteSOAPClient(clientInfo);
    const response = await client.getCustomForms(formType, ctx);
    return NetsuiteDataConverter.convertGetAllCustomForms(response);
  }

  async validateCredentials(
    credentials: Record<string, string>,
    ctx: IContext,
  ): Promise<Record<string, string>> {
    const client = new NetsuiteClient(credentials);
    const isValidClient = await client.isValidClient(ctx);
    if (isValidClient) {
      return credentials;
    } else {
      throw new Error("Invalid Netsuite credentials.");
    }
  }

  static formatDate(isoDate: string): string {
    assert(isValidDateTime(isoDate), `Invalid date: ${isoDate}.`);

    const date = new Date(isoDate);
    const month = _.padStart(String(date.getMonth() + 1), 2, "0");
    const day = _.padStart(String(date.getDate()), 2, "0");
    const year = String(date.getFullYear());

    return `${month}/${day}/${year}`;
  }

  /**
   * getFilteredDimensionsByType makes a call to NetSuite and returns a list of dimensions which
   * (a) are of a kind we can import for NetSuite, and (b) have not already been imported.
   * @param dimensionType the kind of dimension to be imported (e.g. "Custom Segment", "Custom List")
   * @param ctx a Center ID Context
   * @returns a list of dimensions of the given type which can be imported
   */
  public async getFilteredDimensionsByType(
    dimensionType: string,
    ctx: IContext,
  ): Promise<IERPCustomDimension[]> {
    const auth = await this.getERPCredentials(ctx);
    const client = new NetsuiteClient(auth);
    if (dimensionType === "transactionColumnCustomField") {
      const response = await client.getDimensionMapping(ctx);
      return NetsuiteDataConverter.convertERPCustomDimensions(response, dimensionType);
    } else {
      const response = await client.getCustomDimensions(ctx, dimensionType);
      const customDimensions = NetsuiteDataConverter.convertERPCustomDimensions(
        response,
        dimensionType,
      );
      const sourceTypes = await this.getSourceTypes(ctx);
      return Connector.filterOutAlreadyAddedDimensions(customDimensions, sourceTypes);
    }
  }

  /**
   * Creates or updates a vendor bill in the ERP system.
   * NOTE: This method is an IO function. Do not unit test.
   * @param change                The change from the changeset
   * @param ctx                   Center context
   */
  async upsertVendorBill(change: IChange, ctx: IContext) {
    assert(change, "Missing change.");
    assert(ctx, "Missing ctx.");

    const credentials = await this.getERPCredentials(ctx);
    const sourceTypes = await this.getSourceTypes(ctx);
    const client = new NetsuiteClient(credentials);
    const allowCustomPostingDate = ctx.user.hasToggle(NETSUITE_POSTING_DATE_TOGGLE);

    const {
      amount: rawAmount,
      businessPurpose,
      costCenter,
      expenseAccount,
      merchantName,
      paymentAccount,
      transactionDate,
      postingDate,
      formID: customFormID,
    } = change.data ?? {};

    //Built-in properties
    const amount = rawAmount / 100;
    const departmentID = costCenter?.externalID;
    const creditAccountID = paymentAccount.externalID;
    const debitAccountID = expenseAccount.externalID;

    //OOTB custom field values
    const classID = NetSuiteRequests.getClassValue(change, sourceTypes);
    const locationID = NetSuiteRequests.getLocationValue(change, sourceTypes);
    const subsidiaryID = NetSuiteRequests.getSubsidiaryValue(change, sourceTypes);

    //Custom fields
    const customFields = NetSuiteRequests.getCustomFieldsByScriptID(change, sourceTypes);

    //Make sure we have a vendor to assign to the vendor bill...
    const spender = await Users.get(change.data.spender.ID, ctx);
    const vendorID = await client.ensureVendorExists(ctx, {
      externalID: spender.ID,
      fullName: `${spender.firstName} ${spender.lastName}`,
      emailAddress: spender.emailAddress,
      subsidiaryID,
    });

    //Create a unique identifier for this vendor bill.
    const billNumber = NetSuiteRequests.createExternalID(change, "VB", subsidiaryID) + vendorID;

    const vendorBill = new NetSuiteVendorBill({
      externalID: billNumber,
      transactionDate: new Date(allowCustomPostingDate ? postingDate : transactionDate),
      vendorID,
      accountID: creditAccountID,
      // @ts-expect-error TS2345
      customFormID,
    });
    if (subsidiaryID) vendorBill.subsidiaryID = subsidiaryID;
    if (classID) vendorBill.classID = classID;
    if (locationID) vendorBill.locationID = locationID;

    const defaultMemo = `${spender.firstName} ${spender.lastName}-${merchantName}-${businessPurpose}`;

    const creditMemo = change.data.creditMemo || defaultMemo;
    const debitMemo = change.data.debitMemo || defaultMemo;

    if (amount < 0) {
      const credit = vendorBill.addExpense({
        amount,
        accountID: creditAccountID,
        memo: creditMemo,
        classID,
        locationID,
        customFields,
      });
      // @ts-expect-error TS2345
      credit.type = "credit";
      if (classID) credit.classID = classID;
      if (departmentID) credit.departmentID = departmentID;

      const debit = vendorBill.addExpense({
        amount: -amount,
        accountID: debitAccountID,
        memo: debitMemo,
        classID,
        locationID,
        customFields,
      });
      // @ts-expect-error TS2345
      debit.type = "debit";
      if (classID) debit.classID = classID;
      if (departmentID) debit.departmentID = departmentID;
    } else {
      const line = vendorBill.addExpense({
        amount,
        accountID: debitAccountID,
        memo: debitMemo,
        classID,
        locationID,
        customFields,
      });
      if (classID) line.classID = classID;
      if (departmentID) line.departmentID = departmentID;
    }

    const response = await client.upsertVendorBill(billNumber, vendorBill, ctx);

    NetSuiteConnectorV2.handleUpsertError(
      response,
      "Unexpected error. Vendor bill could not be created or updated.",
      ctx,
    );
  }

  /**
   * The name of the resource we are looking up depends on the type of dimension we are looking for. Standard
   * dimensions should have a 'meta.parameter' field that will tell us what to look up. Custom Segments and
   * Custom Lists are looked up by their scriptID.
   * @param sourceType the sourceType property from source types
   * @returns the name of the resource to query in NetSuite
   */
  public getResourceName(sourceType: ISourceType): string {
    assert(
      sourceType.sourceField,
      "Source type is missing a sourceField and cannot be automatically synced.",
    );

    const { type, sourceField } = sourceType;
    let resource: string | undefined;

    switch (type) {
      case CUSTOM_FIELD_TYPE.StandardList:
      case CUSTOM_FIELD_TYPE.TransactionColumn:
        resource = sourceField?.meta?.parameter;
        break;

      case CUSTOM_FIELD_TYPE.CustomSegment:
        if (sourceField?.meta?.scriptID) {
          resource = `CUSTOMRECORD_${sourceField.meta.scriptID}`;
        }

        break;

      case CUSTOM_FIELD_TYPE.CustomList:
        resource = sourceField?.meta?.scriptID;
        break;

      default:
        throw new Error(
          `Unexpected Data: type "${type}" from sourceType is not an automatically syncable type.`,
        );
    }

    if (!resource) {
      throw new Error(
        `Unexpected Data: sourceType "${type}" does not have the expected sourceField for its type.`,
      );
    }

    return resource;
  }

  static handleUpsertError(response: any, defaultMessage: string, ctx: IContext) {
    if (response.status === 204) return;

    const message = response.data?.["o:errorDetails"]?.[0]?.detail ?? defaultMessage;

    ctx.logger.error(message, { error: response });

    if (response.status === ERR_CODE.AUTH_ERROR) {
      throw new AuthError(message);
    }

    throw new Error(message);
  }
}
