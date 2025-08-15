import assert from "assert";
import type { AxiosRequestConfig } from "axios";
import ClientOAuth2 from "client-oauth2";
import _ from "lodash";

import {
  CostCenters,
  Forms as FormsClient,
  GeneralLedger,
  type ICostCenter,
  type IExpenseType,
  type IGeneralLedgerAccount,
} from "@core/center-sdk";
import type { IField, IListItem, IListItemInput } from "@core/center-sdk/src/forms/IField";
import { Utils as CIDUtils, Time, type IContext } from "@core/common";
import { getDBClient } from "@core/dynamodb";

import type { IChange } from "../../changelist/ChangeList";
import { Forms, type IFieldInput, type IFieldValue } from "../../external-services/Forms";
import Utils from "../../Utils";
import { AuthError } from "../errors/AuthError";
import { PermissionError } from "../errors/PermissionError";
import { CUSTOM_FIELD_TYPE } from "../netsuite/CUSTOM_FIELD_TYPE";
import { BUILTIN_SOURCE_TYPE } from "./BUILTIN_SOURCE_TYPE";
import type { IDimensionValue, IDimensionValues } from "./CenterDataFormat";
import type { ERP_TYPE_CODE } from "./ERP_TYPE_CODE";
import { ERR_TYPE } from "./ERR_TYPE";
import type { IAccount } from "./IAccount";
import type { IConnectorInfo, IConnectorInstanceConfig } from "./IConnectorInfo";
import type { ICostCenter as IERPCostCenter } from "./ICostCenter";
import type { IERPCustomDimension } from "./IERPCustomDimension";
import type { ISourceType, IUpdateSourceTypes } from "./ISourceType";

type UpdateDimensionErrorInput = {
  dimensionType: string;
  err: Error;
  lastSyncCheck?: string;
};

export abstract class Connector {
  protected erpPageSize = 1000;
  connectorInfo: IConnectorInfo;

  // pagination may need to be reset after a certain amount of time.
  paginationTimeout: number;

  constructor(connectorInfo: IConnectorInfo) {
    assert(connectorInfo, "Missing connectorInfo");
    assert(connectorInfo.apiBaseURI, "apiBaseURI missing from connector info.");
    assert(connectorInfo.class, "class missing from connector info.");
    assert(connectorInfo.clientSecret, "clientSecret missing from connector info.");
    assert(connectorInfo.exportSettings, "exportSettings missing from connector info.");
    assert(connectorInfo.ID, "ID missing from connector info.");
    assert(connectorInfo.imageURI, "imageURI missing from connector info.");
    assert(connectorInfo.importSettings, "importSettings missing from connector info.");
    assert(connectorInfo.name, "name missing from connector info.");
    assert(connectorInfo.status, "status missing from connector info.");
    assert(connectorInfo.type, "type missing from connector info.");

    this.connectorInfo = connectorInfo;
    this.paginationTimeout = 5 * 60 * 60 * 1000;

    _.set(this, "connectorInfo.config.advancedSettings", connectorInfo.advancedSettings);
    _.set(this, "connectorInfo.config.exportSettings", connectorInfo.exportSettings);
    _.set(this, "connectorInfo.config.importSettings", connectorInfo.importSettings);
  }

  static async callAPI(params: AxiosRequestConfig, ctx: IContext, suppressLogging = false) {
    const methodAndUrl = `${params.method} ${params.url}`;

    try {
      const response = await ctx.params?.axiosInstance?.(params);
      if (suppressLogging) {
        //Log the endpoint and response status, but no bodies.
        ctx.logger.verbose(`${response?.status} ${methodAndUrl}`);
      } else {
        //Log the endpoint, response status, and response body.
        ctx.logger.verbose(`${response?.status} ${methodAndUrl}`, {
          headers: response?.headers ?? {},
          body: response?.data,
        });
      }

      return response;
    } catch (error) {
      ctx.logger.error(`ERROR ${methodAndUrl}`, { error });
      throw error;
    }
  }

  async disconnect(ctx: IContext) {
    const record = await getDBClient(ctx).get<IConnectorInstanceConfig>("ConnectorInstances", {
      ID: this.connectorInfo.ID,
    });

    if (record) {
      record.connected = false;
      record.configured = false;

      const params = {
        tableName: "ConnectorInstances",
        itemToPut: record,
      };

      await getDBClient(ctx).write(params);
      ctx.logger.verbose(`Existing ${this.getName()} connector instance updated successfully.`);
    }
  }

  getClass(): string {
    return this.connectorInfo.class;
  }

  getConfig(): any {
    return this.connectorInfo.config;
  }

  getID(): string {
    return this.connectorInfo.ID;
  }

  getImageURL(): string {
    return this.connectorInfo.imageURI;
  }

  getName(): string {
    return this.connectorInfo.name;
  }

  getAreCredentialsValid(): boolean {
    return Boolean(this.connectorInfo.areCredentialsValid);
  }

  getOAuthClient(connectorInfo: IConnectorInfo) {
    return new ClientOAuth2({
      accessTokenUri: connectorInfo.accessTokenURI,
      authorizationUri: connectorInfo.authorizationURI,
      clientId: connectorInfo.clientID,
      clientSecret: connectorInfo.clientSecret,
      redirectUri: connectorInfo.redirectURI,
      scopes: connectorInfo.scopes,
    });
  }

  getType(): ERP_TYPE_CODE {
    return this.connectorInfo.type;
  }

  getSyncableDimensions() {
    return this.connectorInfo?.importSettings?.dimensions ?? [];
  }

  isConfigured(connectorInfo: IConnectorInstanceConfig, ctx?: IContext): boolean {
    let isConfigured = true;

    const exportSettings = ["businessExpenses", "personalExpenses", "reimbursableExpenses"];
    exportSettings.forEach((settingName) => {
      const exportType = _.get(connectorInfo.config, `exportSettings.${settingName}.exportType`);
      if (exportType) {
        if (ctx)
          ctx.logger.verbose(`Export setting ${settingName} is set to ${exportType as string}.`);
      } else {
        isConfigured = false;
        if (ctx) ctx.logger.verbose(`Export setting ${settingName} is not set.`);
      }

      const creditAccount = _.get(
        connectorInfo.config,
        `exportSettings.${settingName}.accountToCredit`,
      );
      // @ts-expect-error TS2339
      if (creditAccount?.externalID) {
        if (ctx)
          ctx.logger.verbose(
            // @ts-expect-error TS2339
            `Account to credit for ${settingName} is set to ${creditAccount.name} (${creditAccount.externalID}).`,
          );
      } else {
        isConfigured = false;
        if (ctx) ctx.logger.verbose(`Account to credit for ${settingName} is not set.`);
      }
    });

    return isConfigured;
  }

  isConnected(): boolean {
    return this.connectorInfo.connected === true;
  }

  async saveConnectorInstanceConfig(orgID: string, config: any, ctx: IContext) {
    try {
      //Look for an existing instance before creating a new one.

      const records: IConnectorInstanceConfig[] = await getDBClient(ctx).read(
        "ConnectorInstances",
        {
          indexName: "orgID-index",
          key: {
            orgID,
          },
        },
      );

      const record = records.find((rec: IConnectorInstanceConfig) => rec.ID === this.getID());

      if (record) {
        record.config = config;
        record.configured = this.isConfigured(record, ctx);
        record.connected = true;
        record.areCredentialsValid = true;

        const params = {
          tableName: "ConnectorInstances",
          itemToPut: record,
        };

        await getDBClient(ctx).write(params);
        ctx.logger.verbose(`Existing ${this.getName()} connector instance updated successfully.`);
      } else {
        const itemToPut = {
          ID: CIDUtils.newID(),
          orgID,
          configured: false,
          connectorID: this.getID(),
          connected: true,
          config,
          areCredentialsValid: true,
          sourceTypes: this.getDefaultSourceTypes(),
          type: this.getType(),
        };
        const params = {
          tableName: "ConnectorInstances",
          itemToPut,
        };
        await getDBClient(ctx).write(params);

        ctx.logger.verbose(`${this.getName()} connector instance created successfully.`);
      }
    } catch (err) {
      ctx.logger.error("Failed to updated instance config", { error: err });
    }
  }

  protected getDefaultSourceTypes(): ISourceType[] {
    const dimensions = this?.connectorInfo?.importSettings?.dimensions ?? [];
    const standardFields = [
      {
        name: "Cost Centers",
        type: BUILTIN_SOURCE_TYPE.CostCenters,
      },
      {
        name: "Expense Types",
        type: BUILTIN_SOURCE_TYPE.ExpenseTypes,
      },
    ];

    // @ts-expect-error TS2339
    return [...standardFields, ...dimensions].map(({ name, type, sourceField, syncInternalID }) => {
      const sourceType: ISourceType = {
        // @ts-expect-error TS2322
        dateTime: null,
        description: `Import ${name} from ${this.connectorInfo.name}`,
        label: name,
        sourceType: type,
        syncInternalID, // TODO: Remove when we are off of NetSuite V1
        synced: false,
      };

      if (!standardFields.some((field) => field.type === type)) {
        sourceType.syncEnabled = false;
      }

      if (sourceField) {
        sourceType.sourceField = sourceField;
        sourceType.type = CUSTOM_FIELD_TYPE.StandardList;
      }

      return sourceType;
    });
  }

  async saveConnectorInstanceSourceTypes(orgID: string, sourceTypes: ISourceType[], ctx: IContext) {
    //Look for an existing instance before creating a new one.
    const records: IConnectorInstanceConfig[] = await getDBClient(ctx).read("ConnectorInstances", {
      indexName: "orgID-index",
      key: {
        orgID,
      },
    });

    const record = records.find((rec: IConnectorInstanceConfig) => rec.ID === this.getID());

    if (records) {
      // @ts-expect-error TS18048
      record.areCredentialsValid = Connector.areCredentialsValid(sourceTypes);
      // @ts-expect-error TS18048
      record.sourceTypes = sourceTypes;
      const params = {
        tableName: "ConnectorInstances",
        itemToPut: record,
      };

      await getDBClient(ctx).write(params);
      ctx.logger.verbose(`Existing ${this.getName()} connector instance updated successfully.`);
    }
  }

  /**
   * createDimension creates a new source type and adds it to the customers connector instance.
   * Connectors that need to create new source types should override this function with the
   * appropriate logic.
   * @param _data
   * @param ctx Center ID Context
   */
  createDimension(_data: Partial<ISourceType>, ctx: IContext): Promise<ISourceType> {
    const message = `Unsupported Feature: user created source types are not supported by the ${this.getType()} connector.`;
    ctx.logger.error(message);
    throw new Error(message);
  }

  async updateDimension(
    dimension: string,
    data: IUpdateSourceTypes,
    ctx: IContext,
  ): Promise<ISourceType | undefined> {
    const updatedSourceTypes = await this.updateDimensions([dimension], data, ctx);

    return updatedSourceTypes.find((item) => item.sourceType === dimension);
  }

  /**
   * updateDimensions updates multiple dimensions at once.
   * @param dimensions the dimensions to update
   * @param data the data to use to update the dimensions
   * @param ctx Center ID Context
   */
  async updateDimensions(
    dimensions: string[],
    data: IUpdateSourceTypes,
    ctx: IContext,
  ): Promise<ISourceType[]> {
    const sourceTypes = await this.getSourceTypes(ctx);
    const {
      paginationMeta,
      pagingStartedAt,
      lastSyncCheck,
      error,
      errorType,
      synced,
      syncEnabled,
      syncDateTime,
      forceSync,
    } = data;
    const lastSyncCheckOnly =
      _.isNil(syncEnabled) &&
      _.isNil(synced) &&
      _.isNil(error) &&
      _.isNil(paginationMeta) &&
      _.isNil(pagingStartedAt) &&
      !_.isNil(lastSyncCheck);
    const updatedSourceTypes: ISourceType[] = [];

    ctx.logger.info("current source types", { sourceTypes });

    sourceTypes.forEach((item) => {
      if (dimensions.includes(item.sourceType)) {
        const changes: Record<string, unknown> = lastSyncCheckOnly
          ? {
              lastSyncCheck,
              error: null,
              errorType: null,
            }
          : {
              dateTime: synced ? Time.now() : null,
              error: error || null,
              errorType: errorType || null,
              lastSyncCheck,
              paginationMeta,
              pagingStartedAt,
              synced,
              syncEnabled,
            };
        const isUpdatingSyncEnabled = !_.isNil(syncEnabled) && item.syncEnabled !== syncEnabled;
        changes.forceSync = Boolean(forceSync);
        if (isUpdatingSyncEnabled) {
          changes.syncEnabledOn = syncEnabled ? Time.now() : null;
        }

        if (synced) {
          changes.syncDateTime = syncDateTime || Time.now();
        }

        // don't clean error if sync is disabled and we don't update error and syncDateTime
        if (isUpdatingSyncEnabled && !syncEnabled && !error) {
          delete changes.forceSync;
          delete changes.error;
          delete changes.errorType;
          delete changes.syncDateTime;
        }

        // don't update syncDateTime when we enable sync
        if (isUpdatingSyncEnabled && syncEnabled && forceSync) {
          delete changes.syncDateTime;
        }

        const sourceType = _.merge(item, changes);
        updatedSourceTypes.push(sourceType);
      } else {
        updatedSourceTypes.push(item);
      }
    });

    await this.saveConnectorInstanceSourceTypes(ctx.user.orgID, updatedSourceTypes, ctx);

    ctx.logger.info("updated source types", { updatedSourceTypes });

    return updatedSourceTypes;
  }

  async syncAccounts({ ctx, syncNew }: { ctx: IContext; syncNew: boolean }): Promise<boolean> {
    const erpAccounts = await this.getAccounts(ctx);

    const { items: glAccounts } = await GeneralLedger.get(ctx);
    let glAccountsExternalIDMap: Record<string, IGeneralLedgerAccount> = glAccounts.reduce(
      (acc, item) => (item.externalID && (acc[item.externalID] = item), acc),
      {},
    );
    let glAccountsCodeMap: Record<string, IGeneralLedgerAccount> = glAccounts.reduce(
      (acc, item) => (item.code && (acc[item.code] = item), acc),
      {},
    );
    let glAccountsNameWithoutCodeMap: Record<string, IGeneralLedgerAccount> = glAccounts
      .filter((item) => !item.code)
      .reduce((acc, item) => ((acc[item.name] = item), acc), {});

    const accountsToUpdate: IGeneralLedgerAccount[] = [];
    erpAccounts.forEach((erpAccount) => {
      const glAccount =
        glAccountsExternalIDMap[erpAccount.ID] ??
        glAccountsCodeMap[erpAccount.code] ??
        glAccountsNameWithoutCodeMap[erpAccount.name];

      if (glAccount) {
        if (!syncNew && !glAccount.externalID) {
          ctx.logger.warn("skipping previously not imported GL Account", {
            glAccount,
            erpAccount,
          });
          return;
        }
        if (glAccount.externalID && glAccount.externalID !== erpAccount.ID) {
          ctx.logger.warn("skipping duplicate GL Account", { glAccount, erpAccount });
          return;
        }

        if (
          glAccount.name !== erpAccount.name ||
          glAccount.code !== erpAccount.code ||
          !glAccount.externalID ||
          glAccount.isDeleted
        ) {
          accountsToUpdate.push({
            ...glAccount,
            name: erpAccount.name,
            code: erpAccount.code,
            externalID: erpAccount.ID,
            connectorID: this.getID(),
            connectorTypeCode: this.getType(),
          });
        }
      } else if (syncNew) {
        accountsToUpdate.push({
          name: erpAccount.name,
          code: erpAccount.code,
          externalID: erpAccount.ID,
          connectorID: this.getID(),
          connectorTypeCode: this.getType(),
        });
      }
    });
    const response = await GeneralLedger.bulkCreate(ctx, accountsToUpdate);
    ctx.logger.verbose("General ledger bulk upsert result", response);

    const { items: glAccountsAfter } = await GeneralLedger.get(ctx);
    const glAccountsIDMap: Record<string, IGeneralLedgerAccount> = glAccountsAfter.reduce(
      (acc, item) => ((acc[item.ID!] = item), acc),
      {},
    );
    glAccountsExternalIDMap = glAccountsAfter.reduce(
      (acc, item) => (item.externalID && (acc[item.externalID] = item), acc),
      {},
    );
    glAccountsCodeMap = glAccountsAfter.reduce(
      (acc, item) => (item.code && (acc[item.code] = item), acc),
      {},
    );
    glAccountsNameWithoutCodeMap = glAccountsAfter
      .filter((item) => !item.code)
      .reduce((acc, item) => ((acc[item.name] = item), acc), {});

    const { items: expenseTypes }: { items: (IExpenseType & IListItem)[] } =
      await FormsClient.getFieldItemsByProperty(ctx, "expenseTypeID", {
        // there is a bug in forms service
        // it converts limit=-1 into limit=0 and then into limit=100
        // but paginated response thinks limit is -1,
        // thus returning only single page.
        // Don't want to break anything else accidentally
        // So will just avoid using limit: -1
        limit: 9900,
        showHidden: true,
        showDeleted: true,
      });
    const expenseTypeField: IField[] = await FormsClient.getExpenseFields(ctx, {
      filter: "property[eq]:expenseTypeID",
    });
    const fieldID = expenseTypeField[0]!.ID;
    const expenseTypesExternalIDMap: Record<string, IExpenseType & IListItem> = expenseTypes.reduce(
      (acc, item) => (item.externalID && (acc[item.externalID] = item), acc),
      {},
    );
    const expenseTypesGLCodeIDNameMap: Record<string, IExpenseType & IListItem> = expenseTypes
      .filter((item) => glAccountsIDMap[item.glCodeID])
      .reduce(
        (acc, item) => (
          (acc[`${glAccountsIDMap[item.glCodeID]?.code ?? ""}:${item.name}`] = item), acc
        ),
        {},
      );

    const expenseTypesToCreate: Partial<IListItemInput>[] = [];
    const expenseTypesToUpdate: Partial<IListItemInput>[] = [];
    erpAccounts.forEach((erpAccount) => {
      const expenseType =
        expenseTypesExternalIDMap[erpAccount.ID] ??
        expenseTypesGLCodeIDNameMap[`${erpAccount.code || ""}:${erpAccount.name}`];

      const glAccount =
        glAccountsExternalIDMap[erpAccount.ID] ??
        glAccountsCodeMap[erpAccount.code] ??
        glAccountsNameWithoutCodeMap[erpAccount.name];

      if (expenseType) {
        if (!syncNew && !expenseType.externalID && !glAccount?.externalID) {
          ctx.logger.warn("skipping previously not imported Expense Type", {
            expenseType,
            erpAccount,
          });
          return;
        }
        if (expenseType.externalID && expenseType.externalID !== erpAccount.ID) {
          ctx.logger.warn("skipping duplicate Expense Type", { expenseType, erpAccount });
          return;
        }

        const currentGLAccount = glAccountsIDMap[expenseType.glCodeID];

        if (
          (glAccount && currentGLAccount !== glAccount) ||
          expenseType.name !== erpAccount.name ||
          !expenseType.externalID ||
          expenseType.isDeleted
        ) {
          expenseTypesToUpdate.push({
            ...expenseType,
            name: erpAccount.name,
            externalID: erpAccount.ID,
            isDeleted: false,
            glCodeID: glAccount?.ID ?? expenseType.glCodeID,
          });
        }
      } else if (glAccount?.externalID || syncNew) {
        expenseTypesToCreate.push({
          name: erpAccount.name,
          externalID: erpAccount.ID,
          glCodeID: glAccount?.ID,
        });
      }
    });
    if (expenseTypesToCreate.length) {
      const result = await FormsClient.createListItems(ctx, {
        fieldID,
        orgID: ctx.user.orgID,
        values: expenseTypesToCreate,
      });
      ctx.logger.verbose("Create expense types result", result);
    }
    if (expenseTypesToUpdate.length) {
      const result = await FormsClient.updateListItems(ctx, {
        fieldID,
        orgID: ctx.user.orgID,
        values: expenseTypesToUpdate,
      });
      ctx.logger.verbose("Update expense types result", result);
    }

    return true;
  }

  async syncCostCenters({ ctx, syncNew }: { ctx: IContext; syncNew: boolean }): Promise<boolean> {
    const erpCostCenters = await this.getCostCenters(ctx);
    const erpCostCentersMap: Record<string, IERPCostCenter> = erpCostCenters.reduce(
      (acc, item) => ((acc[item.ID] = item), acc),
      {},
    );
    const getLevel = (costCenter: IERPCostCenter): number => {
      let item: IERPCostCenter | undefined = costCenter;
      let level = 0;
      while (item?.parentID) {
        ++level;
        item = erpCostCentersMap[item.parentID];
      }
      return level;
    };
    // sort erpCostCenters in order from less nested to more nested (to make sure parents are created first)
    erpCostCenters.sort((item1, item2) => getLevel(item1) - getLevel(item2));

    const costCenters = await CostCenters.get(ctx, {});
    const rootCostCenter = costCenters.find((item) => !item.parentID);

    const costCentersIDMap: Record<string, ICostCenter> = costCenters.reduce(
      (acc, item) => ((acc[item.ID] = item), acc),
      {},
    );
    const costCentersExternalIDMap: Record<string, ICostCenter> = costCenters.reduce(
      (acc, item) => (item.externalID && (acc[item.externalID] = item), acc),
      {},
    );
    const costCentersParentExternalIDNameMap: Record<string, ICostCenter> = costCenters.reduce(
      (acc, item) => {
        // don't add root cost center to this mapping
        if (item.parentID) {
          const parentExternalID = costCentersIDMap[item.parentID]?.externalID;
          if (parentExternalID || item.parentID === rootCostCenter?.ID) {
            // only add children if parent has an external ID or is a root cost center
            acc[`${parentExternalID ?? ""}:${item.name}`] = item;
          }
        }
        return acc;
      },
      {},
    );

    const promises = erpCostCenters.map(async (erpCostCenter) => {
      const costCenter =
        costCentersExternalIDMap[erpCostCenter.ID] ??
        costCentersParentExternalIDNameMap[`${erpCostCenter.parentID ?? ""}:${erpCostCenter.name}`];
      // parent matched by external ID
      const parentCostCenter = erpCostCenter.parentID
        ? costCentersExternalIDMap[erpCostCenter.parentID]
        : rootCostCenter;
      if (costCenter) {
        if (!syncNew && !costCenter.externalID) {
          ctx.logger.warn("skipping previously not imported Cost Center", {
            costCenter,
            erpCostCenter,
          });
          return;
        }
        if (costCenter.externalID && costCenter.externalID !== erpCostCenter.ID) {
          ctx.logger.warn("skipping duplicate Cost Center", { costCenter, erpCostCenter });
          return;
        }
        if (!costCenter.parentID) {
          ctx.logger.warn("Can't update root Cost Center", { costCenter, erpCostCenter });
          return;
        }
        // current parent
        const currentParentCostCenter = costCentersIDMap[costCenter.parentID];
        if (
          (parentCostCenter && currentParentCostCenter !== parentCostCenter) ||
          costCenter.name !== erpCostCenter.name ||
          !costCenter.externalID ||
          costCenter.archived
        ) {
          await CostCenters.update(ctx, costCenter.ID, {
            parentID: parentCostCenter?.ID ?? costCenter.parentID,
            name: erpCostCenter.name,
            externalID: erpCostCenter.ID,
            archived: false,
          });
        }
      } else if (syncNew) {
        if (!parentCostCenter) {
          ctx.logger.warn("skipping new Cost Center with missing parent", {
            costCenter,
            parentCostCenter,
            erpCostCenter,
          });
          return;
        }
        await CostCenters.create(ctx, {
          name: erpCostCenter.name,
          externalID: erpCostCenter.ID,
          parentID: parentCostCenter.ID,
        });
      }
    });
    const result = await Promise.allSettled(promises);
    ctx.logger.verbose("Execution results", result);

    return true;
  }

  /**
   * syncERPDimension gets values for both the field in Center, and the dimension in the ERP that
   * corresponds with the given dimension. It compares the two sets of values to see if Center is
   * missing any, or aren't the same as the ERP values. If the value is missing, or has changed,
   * then the ERP is considered the source of truth, and Centers field value is updated to match
   * the ERP value.
   */
  async syncERPDimension({
    ctx,
    dimension,
    forceManualSync,
    reset,
  }: {
    ctx: IContext;
    dimension: string;
    forceManualSync?: boolean;
    reset?: boolean;
  }): Promise<boolean | undefined> {
    // source type info
    const sourceTypes = await this.getSourceTypes(ctx);
    const sourceType = sourceTypes.find((s) => s.sourceType === dimension);
    const lastSyncCheck = sourceType?.lastSyncCheck;

    try {
      // connector info
      const connectorType = this.getType();
      const connectorName = this.getName();

      const syncStartTime = Time.now();
      const forceSync = forceManualSync || sourceType?.forceSync;

      // flags
      let error: string | null = "";
      let updated = false;
      let fieldID: string;

      if (!sourceType) throw new Error(`Unknown dimension: ${dimension}.`);

      const isExpenseTypesSourceType =
        sourceType?.sourceType === (BUILTIN_SOURCE_TYPE.ExpenseTypes as string);
      const isCostCentersSourceType =
        sourceType?.sourceType === (BUILTIN_SOURCE_TYPE.CostCenters as string);
      const notSyncable = isExpenseTypesSourceType || isCostCentersSourceType;

      if (notSyncable) {
        if (!forceManualSync) {
          throw new Error(`${dimension} is not a syncable dimension.`);
        }
        if (isExpenseTypesSourceType) {
          return await this.syncAccounts({ ctx, syncNew: false });
        }
        if (isCostCentersSourceType) {
          return await this.syncCostCenters({ ctx, syncNew: false });
        }
      }

      if (sourceType.syncEnabled === false && !forceSync) {
        ctx.logger.verbose(`The '${sourceType.label}' dimension auto-sync is disabled.`);
        return;
      }

      if (this.connectorInfo.areCredentialsValid === false && !forceSync) {
        ctx.logger.verbose(
          `The '${sourceType.label}' dimension auto-sync is disabled because the connector credentials are invalid.`,
        );
        return;
      }

      const pagination = sourceType?.paginationMeta ?? {};

      // Make sure we only call the ERP when it's truly time to sync. Sync interval can be configured for each
      // dimension for each connector instance. The default sync interval is one day.
      // Make sure also that we continue paginating once started
      // We can not rely on lastSyncCheck alone, because it gets updated
      // as soon as first page of items is requested
      const nextSyncDateTime = Connector.getNextSyncTime(sourceType);
      if (_.isEmpty(pagination) && nextSyncDateTime.getTime() > Date.now() && !forceSync) {
        ctx.logger.verbose(
          `The '${sourceType.label}' dimension in ${
            ctx.user.orgID
          } org will be sync'd on or after ${nextSyncDateTime.toString()}.`,
        );
        return;
      }

      // lookup the values for this dimension in the ERP.
      const erpResponse = await this.getDimensionValuesFromERP(
        {
          ...sourceType,
          paginationMeta: pagination,
          lastSyncCheck: reset ? undefined : sourceType.lastSyncCheck,
        },
        ctx,
      );
      const { lastPage, paginationMeta, values: erpValues } = erpResponse;

      ctx.logger.verbose(`Retrieved ${erpValues.length} values for ${dimension}`);
      ctx.logger.verbose(
        `lastPage: ${lastPage}, paginationMeta: ${JSON.stringify(paginationMeta)}`,
      );

      // If the Forms services receives a request that contains duplicate values, it will return
      // a 400. So first, duplicates need to be removed.
      const duplicates = Connector.removeDuplicates(erpValues);

      if (erpValues.length === 0 && lastPage) {
        // don't sync if dimension isn't used
        ctx.logger.verbose(
          `No values found in the ERP for '${sourceType.label}' dimension in ${ctx.user.orgID} org. Nothing to sync. Updating last sync time`,
        );
        await this.updateDimension(
          dimension,
          { lastSyncCheck: syncStartTime, error: null, errorType: null },
          ctx,
        );
        return;
      }

      const formsService = new Forms(ctx);

      // lookup the field in Center by its connectorDimension property plus its connectorTypeCode
      const fields = await formsService.getFieldsByDimension(dimension, connectorType);
      const activeField = fields.find(({ isDeleted }) => !isDeleted);

      if (!activeField && fields.length) {
        ctx.logger.verbose(
          `The ${sourceType.label} field is deactivated in Center in ${ctx.user.orgID} org. Updating last sync time`,
        );
        await this.updateDimension(dimension, { lastSyncCheck: syncStartTime }, ctx);
        return;
      }

      if (activeField) {
        fieldID = activeField.ID;
        ctx.logger.verbose(`Updating fieldID: ${fieldID} in ${ctx.user.orgID} org`);

        // Get the values for the field retrieved above then make a map so they can be looked
        // up by the dimension IDs.
        const externalIDs = erpValues.map(({ externalID }) => externalID);
        const fieldValues = await formsService.getFormFieldValuesByExternalIDs(
          fieldID,
          externalIDs,
        );
        const fieldValuesMap = _.keyBy(fieldValues, "externalID");

        // Updated and created payloads are slightly different: updated payloads have an ID.
        const foundUpdates: ({ ID: string } & IDimensionValue)[] = [];
        const foundCreates: IDimensionValue[] = [];

        // Iterate over all the values taken from the ERP. Check if it exists in the field
        // value map created above. If the field exists, or if it's new.
        //
        // If it's new, push it in the created array.
        //
        // If it's not new, check if it's different from what we already have. If it isn't, do
        // nothing. If it is, push the new value + the field ID into the updated array.
        for (const erpValue of erpValues) {
          const centerFieldValue = fieldValuesMap[erpValue.externalID];

          if (!centerFieldValue) {
            foundCreates.push(erpValue);
          } else if (Connector.hasDifference(centerFieldValue, erpValue)) {
            foundUpdates.push({ ID: centerFieldValue.ID, ...erpValue });
          }
        }

        const APIUpdates =
          foundUpdates.length > 0 ? formsService.updateFieldValues(fieldID, foundUpdates) : null;

        const APICreates =
          foundCreates.length > 0 ? formsService.createFieldValues(fieldID, foundCreates) : null;

        if (APICreates === null && APIUpdates === null) {
          ctx.logger.verbose("No updates or new items to sync.");
          // Need to update lastSyncCheck
          updated = true;
        } else {
          ctx.logger.verbose(
            `Awaiting ${foundCreates.length} creates and ${foundUpdates.length} updates.`,
          );
          updated = true;
          const responses = await Promise.all([APIUpdates, APICreates]);

          // We could potentially accumulate a lot of errors if there are a lot of fields that
          // don't sync. We pass these as one string, though. We need to synthesize the errors
          // into something reasonable that can be concatenated to this error string. The full
          // issue will be logged.
          for (const res of responses) {
            if (res) {
              if (res.errorMessage) {
                ctx.logger.error("error when updating or creating form field values", {
                  error: res.errorMessage,
                });
                error += `Response Error: ${res.errorMessage}\n`;
              }

              if (res.notAppliedChanges.length !== 0) {
                // @ts-expect-error TS2345
                duplicates.push(...res.notAppliedChanges.map(({ changes }) => changes));
              }
            }
          }
        }
      } else {
        // If there is no field, then it must not have been created for this dimension yet.
        // Create one now.
        ctx.logger.verbose(
          `Creating new field for dimension: ${dimension} in ${ctx.user.orgID} org`,
        );

        const fieldName = sourceType.label;
        const newField: IFieldInput = {
          name: fieldName,
          description: `${fieldName} from ${connectorName}`,
          uiType: "input-dropdown-list-search",
          useMultiSetMap: false,
          connectorTypeCode: connectorType,
          connectorDimension: dimension,
          values: erpValues,
        };

        ctx.logger.verbose(`Creating new field with ${newField.values?.length} items attached.`);

        try {
          const response = await formsService.createField(newField);
          fieldID = response.ID;
          updated = true;
        } catch (err) {
          ctx.logger.error(`Unable to create new field: ${newField.name}`, { error: err });
          // @ts-expect-error TS18046
          error = err.message;
        }
      }

      if (duplicates.length) {
        // This log should trigger an alert for customer service.
        ctx.logger.warn("Cannot add duplicate values", { duplicates });
      }

      // pass null instead of ""
      if (!error) {
        error = null;

        const sTypes = await this.getSourceTypes(ctx);
        const dim = sTypes.find(({ sourceType: type }) => type === dimension);

        // @ts-expect-error TS18048
        if (dim.error) {
          ctx.logger.verbose("There is a prior error. Make sure update is set to true.");
          updated = true;
        }
      }

      let { pagingStartedAt } = sourceType;

      // if there was an update, or this sync is part of a larger sync, then update the
      // source type. If there is a paginated sync in progress, even if nothing got updated,
      // the source type MUST be updated in order to make progress on the paginated sync.
      if (updated || !lastPage || !_.isEmpty(pagination)) {
        if (!_.isNil(error)) {
          ctx.logger.info("Updating sync status with error: ", { error });
        }

        let syncCheck: string | undefined;

        if (!_.isEmpty(pagination) && !lastPage) {
          // If this sync was part of an already-in-progress paginated sync, then we need to keep
          // the previously saved timestamp
          syncCheck = lastSyncCheck;
        } else if (!_.isNil(error)) {
          // If there is an error we don't want to retry every 5 minutes,
          // because it can cost us a lot of money
          // to use external systems above certain limits.
          // Instead user will be given ability to trigger sync manually
          syncCheck = syncStartTime;
        } else if (lastPage) {
          // If this is the last page of a sync (or it's the only page) then it's time to
          // update lastSyncCheck. It needs to be updated to the time that the first page
          // started syncing.
          //
          // In the case where this is the only page of the first dimension sync, pagingStartedAt
          // won't ever have been set, and it needs to be set to now.
          syncCheck = pagingStartedAt ?? Time.now();
          pagingStartedAt = null;
        } else {
          // If this is not the last page, and we have no pagination data, then this is the
          // very first page of what will be an ongoing sync. We need to save the current time
          // so we can update lastSyncCheck when paging has been completed.
          pagingStartedAt = Time.now();
        }

        const dimensionData: IUpdateSourceTypes = {
          error,
          lastSyncCheck: syncCheck,
          pagingStartedAt,
          paginationMeta: lastPage ? null : paginationMeta,
          synced: true,
        };

        if (!_.isEmpty(pagination) && !lastPage && forceSync) {
          dimensionData.forceSync = true;
        }

        ctx.logger.verbose(
          `dimension (${dimension}) data that will be used to update the source type`,
          dimensionData,
        );

        await this.updateDimension(dimension, dimensionData, ctx);

        // sync is complete when last page is processed
        return lastPage;
      }
    } catch (err) {
      ctx.logger.verbose("Raw error data", err);
      await this.updateDimensionError(ctx, {
        dimensionType: dimension,
        err: err as Error,
      });

      throw err;
    }
  }

  /**
   * Sync interval is the amount of minutes to wait before allowing another sync.
   * The default is 1440 minutes (one day). The minimum is 15 minutes.
   * @param sourceType an ISourceType which has an optional interval setting in it
   * @returns the sync interval in minutes
   */
  public static getSyncIntervalInMinutes(sourceType: ISourceType) {
    let syncIntervalInMinutes = _.get(sourceType, "syncIntervalInMinutes", 1440);
    if (syncIntervalInMinutes < 15) syncIntervalInMinutes = 15;

    return syncIntervalInMinutes;
  }

  /**
   * Returns the next possible sync date & time for the specified source type
   * @param sourceType The name of a source type specified on the connector
   * @returns a Date object with the next possible sync date & time
   */
  public static getNextSyncTime(sourceType: ISourceType): Date {
    const syncIntervalInMinutes = this.getSyncIntervalInMinutes(sourceType);

    //Get the last time we sync'd the specified dimension.
    const lastSyncCheckString = sourceType?.lastSyncCheck || null;
    // @ts-expect-error TS2769
    const lastSyncDateTime = new Date(lastSyncCheckString).getTime();

    //Calculate the next sync time.
    const syncIntervalInMilliseconds = syncIntervalInMinutes * 60 * 1000;
    const nextSyncDateTimeInMilliseconds = lastSyncDateTime + syncIntervalInMilliseconds;

    return new Date(nextSyncDateTimeInMilliseconds);
  }

  // getStoredDimension grabs a list of possible dimensions that are saved in the database.
  protected getStoredDimension(dimension: string) {
    const connectorDimensions = this.getSyncableDimensions();

    return connectorDimensions.find(({ type }) => type === dimension);
  }

  // ctx maybe be needed by connectors that override this function, but it is not needed by this base version.
  getSourceTypes(ctx: IContext): Promise<ISourceType[]> {
    assert(ctx);

    return Promise.resolve(this.connectorInfo.sourceTypes ?? []);
  }

  /**
   * getDimensionTypes returns this connectors dimension tyopes, or an empty array if none are found.
   * @returns the dimension types for this connector
   */
  getDimensionTypes() {
    return _.get(this.connectorInfo, "importSettings.dimensionTypes", []);
  }

  /**
   * getUserEditableSourceTypeChanges takes data sent by a user and creates an object containing the
   * ISourceType properties that may be updated by the user.
   * @param data user provided data to create source type update from
   * @returns ISourceType properties to be updated
   */
  getUserEditableSourceTypeChanges(
    data: any,
  ): Partial<ISourceType> & { error: string; synced: boolean } {
    const updatedSourceType: Partial<ISourceType> & { error: string; synced: boolean } = {
      error: data.error ?? null,
      synced: data.synced ?? true,
    };

    if (data.forceSync !== undefined) {
      Connector.copyPropertyAsBool(updatedSourceType, data, "forceSync");
    }

    if (data.syncEnabled !== undefined) {
      Connector.copyPropertyAsBool(updatedSourceType, data, "syncEnabled");
    }

    return updatedSourceType;
  }

  /**
   * getSourceTypeCreateProperties takes data sent by a user and creates an object containing the
   * ISourceType properties that may be created by the user. If required properties are missing
   * from the users input, then an error is thrown.
   * @param data user provided data to create a new source type from
   * @returns ISourceType properties for new source type
   */
  getUserCreatableSourceTypeProperties(
    data: any,
  ): Partial<ISourceType> & { name: string; sourceType: string } {
    const { name, sourceType, syncIntervalInMinutes } = data;

    // check for required properties and throw a descriptive error if any are missing
    const missingFields: string[] = [];
    if (!sourceType) missingFields.push("sourceType");
    if (!name) missingFields.push("name");
    if (missingFields.length > 0) {
      throw new Error(`Missing field(s): ${missingFields.join(", ")}.`);
    }

    // create newSourceType with required properties
    const newSourceType: Partial<ISourceType> & { name: string; sourceType: string } = {
      sourceType,
      name,
      synced: false, // can't have synced before it was created.
    };

    // add any provided optional properties
    if (syncIntervalInMinutes) newSourceType.syncIntervalInMinutes = syncIntervalInMinutes;

    Connector.copyPropertyAsBool(newSourceType, data, "syncEnabled");

    return newSourceType;
  }

  private getErrorTypeByError(err: Error): ERR_TYPE {
    return err instanceof AuthError
      ? ERR_TYPE.CredentialError
      : // eslint-disable-next-line unicorn/no-nested-ternary
        err instanceof PermissionError
        ? ERR_TYPE.PermissionError
        : ERR_TYPE.ServerError;
  }

  private getErrorMessageByError(err: Error): string {
    if (err instanceof AuthError) {
      return `We have encountered an issue connecting to ${this.connectorInfo.name}. Please check that the credentials configured are still valid. Contact your Account Manager for additional informations on how to resolve this issue.`;
    } else if (err instanceof PermissionError) {
      return `We have encountered an issue connecting to ${this.connectorInfo.name}. Please check that the credentials configured have permissions to sync this data. Contact your Account Manager for additional informations on how to resolve this issue.`;
    } else {
      return "We have encountered a technical issue in our backend systems. This error has been reported to our development teams and will be resolved as soon as possible.";
    }
  }

  private getDimensionsFromSourceTypesForUpdate(sourceTypes: ISourceType[]) {
    const dimensions = sourceTypes
      .filter((sourceType) => !this.buildInSourceTypes.includes(sourceType.sourceType)) // TODO: filter built-in source types will be removed in the CV3-17521
      .map((sourceType) => sourceType.sourceType);
    return dimensions;
  }

  // TODO: remove this after reworking auth exception handling
  async updateAllDimensionError(err: Error, ctx: IContext) {
    const sourceTypes = await this.getSourceTypes(ctx);
    const error = this.getErrorMessageByError(err);
    const errorType = this.getErrorTypeByError(err);
    const dimensions = this.getDimensionsFromSourceTypesForUpdate(sourceTypes);
    const paginationMeta = null;
    const pagingStartedAt = null;

    return this.updateDimensions(
      dimensions,
      { error, errorType, paginationMeta, pagingStartedAt },
      ctx,
    );
  }

  async updateDimensionError(
    ctx: IContext,
    { dimensionType, err, lastSyncCheck }: UpdateDimensionErrorInput,
  ) {
    const sourceTypes = await this.getSourceTypes(ctx);
    const synced = true;

    if (!Connector.hasSourceType(sourceTypes, dimensionType)) {
      return;
    }

    const error = this.getErrorMessageByError(err);
    const errorType = this.getErrorTypeByError(err);

    const paginationMeta: Record<string, string> | null = null;
    const pagingStartedAt = null;

    if (err instanceof PermissionError) {
      const syncEnabled = false;

      return this.updateDimension(
        dimensionType,
        { error, errorType, syncEnabled, paginationMeta, pagingStartedAt, lastSyncCheck, synced },
        ctx,
      );
    }

    if (err instanceof AuthError) {
      const { dimensions } = sourceTypes.reduce(
        (acc, { sourceType, syncEnabled, forceSync }) => {
          if (
            !this.buildInSourceTypes.includes(sourceType) &&
            (syncEnabled !== false || forceSync === true)
          ) {
            // @ts-expect-error TS2345
            acc.dimensions.push(sourceType);
          }
          return acc;
        },
        {
          dimensions: [],
        },
      );

      return this.updateDimensions(
        dimensions,
        { error, errorType, paginationMeta, pagingStartedAt, synced },
        ctx,
      );
    }

    return this.updateDimension(
      dimensionType,
      { error, errorType, paginationMeta, pagingStartedAt, lastSyncCheck, synced },
      ctx,
    );
  }

  async resetAuthErrorForAllDimensions(ctx: IContext) {
    const sourceTypes = await this.getSourceTypes(ctx);
    const selectedSourceTypes = _.cloneDeep(
      sourceTypes.filter((sourceType) => sourceType.errorType === ERR_TYPE.CredentialError),
    );
    const dimensions = selectedSourceTypes.map(({ sourceType }) => sourceType);

    return this.updateDimensions(dimensions, { error: null, errorType: null }, ctx);
  }

  /**
   * shouldPrependID takes and ISouceType and determines if the name should be prepended with a dimension
   * ID when the imported dimension values are converted to the Center format.
   * @param sourceType the sourceType
   * @returns true if the source type has prependID set to true
   */
  static shouldPrependID(sourceType: ISourceType) {
    return !!sourceType?.prependID;
  }

  /**
   * prependID correctly prepends the given ID to the given name. This function is important
   * because the difference a dash (-), an en dash (–) and an em dash (—) is not obvious in a
   * text editor but they are, in fact, completely diffrent characters. It's important that we
   * don't mix them up.
   * @param ID the dimension value ID
   * @param name the dimension value name
   * @returns the correctly prepended dimension value name
   */
  static prependID(ID: string, name: string) {
    return `${ID} - ${name}`;
  }

  /**
   * appendID correctly appends the given ID to the given name. This function is important
   * because the difference a dash (-), an en dash (–) and an em dash (—) is not obvious in a
   * text editor but they are, in fact, completely diffrent characters. It's important that we
   * don't mix them up.
   * @param ID the dimension value ID
   * @param name the dimension value name
   * @returns the correctly appended dimension value name
   */
  static appendID(ID: string, name: string) {
    return `${name} - ${ID}`;
  }

  // Cloudsnap endpoints that return an array will sometimes return an object instead if there is
  // only one items to return. This function checks a value to see if it is an array and wraps it
  // in an array if it isn't.
  static wrapSingleItem<T = any>(items: T | T[]): T[] {
    if (Array.isArray(items)) {
      return items;
    } else if (_.isEmpty(items)) {
      return [];
    } else {
      return [items];
    }
  }

  // hasDifference checks to see if the relevant properties on the field value in Center are
  // different from the ERP value.
  private static hasDifference(centerDim: IFieldValue, erpDim: IDimensionValue): boolean {
    if (centerDim.name !== erpDim.name) return true;
    if (centerDim.isDeleted !== erpDim.isDeleted) return true;

    return false;
  }

  private static removeDuplicates(erpValues: IDimensionValue[]) {
    const seenValues = new Set();
    const duplicates = [];
    let i = 0;

    while (i < erpValues.length) {
      const value = erpValues[i];
      // @ts-expect-error TS18048
      if (seenValues.has(value.name.toLowerCase())) {
        // @ts-expect-error TS2345
        duplicates.push(value);
        erpValues.splice(i, 1);
      } else {
        // @ts-expect-error TS18048
        seenValues.add(value.name.toLocaleLowerCase());
        i++;
      }
    }

    return duplicates;
  }

  //NOTE: Clients MUST implement the following methods:
  abstract executeChange(change: IChange, ctx: IContext); //NOTE: We eventually want to move the implementation up
  abstract getAccounts(ctx: IContext): Promise<IAccount[]>;
  abstract getCostCenters(
    ctx: IContext,
    queryParams?: Record<string, string>,
  ): Promise<IERPCostCenter[]>;

  abstract getDimensionValuesFromERP(
    sourceType: ISourceType,
    ctx: IContext,
  ): Promise<IDimensionValues>;

  abstract isDimensionSyncSupported(): boolean;

  // NOTE: The following methods are not required, but must be implemented to enable certain connector featuers.

  /**
   * getFilteredDimensionsByType must be implemented to support adding a custom dimension to a connectors
   * source types. It takes a dimensions type, which enables the caller to distinguish between different
   * kinds of custom dimensions (if that is something the ERP supports), and it returns a list of
   * IERPCustomDimensions, which represent the custom dimensions in the users ERP.
   * @param dimensionType type of dimension if the ERP supports different types of custom dimension
   * @param ctx Center ID Context
   * @returns an array of IERPCustomDimensions
   */
  getFilteredDimensionsByType(
    _dimensionType: string,
    ctx: IContext,
  ): Promise<IERPCustomDimension[]> {
    const message = `Unsupported Feature: importing ERP source type is not supported by the ${this.getType()} connector.`;
    ctx.logger.error(message);
    throw new Error(message);
  }

  /**
   * copyPropertyAsBool takes two objects and copies a property from one to the other if it exists, ensuring that
   * the property it is copying is a boolean.
   * @param object object to be copied into
   * @param input object to be copied from
   * @param propertyName name of the property
   */
  static copyPropertyAsBool(object: any, input: any, propertyName: string) {
    let value = input[propertyName];

    if (value == undefined) {
      object[propertyName] = null;
      return;
    }

    if (typeof value !== "boolean") {
      value = CIDUtils.asBool(value);
    }

    object[propertyName] = value;
  }

  /**
   * hasSourceType takes a source type array and a string and searches to see if any source types in
   * the list have the given sourceTypeName as their sourceType property.
   * @param sourceTypes the source types to search
   * @param sourceTypeName the sourceType property value to compare for
   * @returns true of the source type was found by it's source type property, otherwise false
   */
  static hasSourceType(sourceTypes: ISourceType[], sourceTypeName?: string): boolean {
    return sourceTypes.some(({ sourceType }) => sourceTypeName === sourceType);
  }

  /**
   * This function filters out dimensions present in sourceTypes array and returns the remaining dimensions
   * @param dimensions
   * @param sourceTypes
   * @returns an array of dimensions that have not yet been added to the source types array
   */
  public static filterOutAlreadyAddedDimensions(
    dimensions: IERPCustomDimension[],
    sourceTypes: ISourceType[],
  ) {
    const filteredDimensions: IERPCustomDimension[] = _.filter(dimensions, (dimension) => {
      const dimensionMatch = sourceTypes?.find((sourceType) => {
        const sourceTypeKey = sourceType.sourceField
          ? sourceType.sourceField.key
          : sourceType.internalID;
        const dimensionKey = dimension.key ?? dimension.internalID;

        return sourceTypeKey === dimensionKey;
      });

      return dimensionMatch == null;
    });

    return filteredDimensions;
  }

  static areCredentialsValid(sourceTypes: ISourceType[]): boolean {
    return sourceTypes.every((sourceType) => sourceType.errorType !== ERR_TYPE.CredentialError);
  }

  get buildInSourceTypes(): string[] {
    return [BUILTIN_SOURCE_TYPE.ExpenseTypes, BUILTIN_SOURCE_TYPE.CostCenters];
  }
}
