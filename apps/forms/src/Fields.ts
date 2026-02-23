import { detect } from "chardet";
import _ from "lodash";

import { extract } from "@core/cache-injector";
import { GeneralLedger, Policies, Users, type ISearchListItemParams } from "@core/center-sdk";
import {
  ApiResponse,
  parseIfJSON,
  RoleCode,
  Time,
  Utils,
  type IContext,
  type IUser,
} from "@core/common";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { CIDElasticClient, type IESFieldListItemsResponse, type IESListItem } from "./Elastic";
import { type ExportListItemsInput } from "./importCSV/Types";
import { Utils as ImportUtils } from "./importCSV/Utils";
import {
  CanBeUsedOnType,
  FormFieldItemType,
  Snapshots,
  standardItemsOrgID,
  Status,
  type ISnapshotResponse,
} from "./Snapshots";
import {
  FieldUIType,
  RuleType,
  Service,
  ValuesDataSource,
  type IEvaluatedFormField,
  type IExpense,
  type IField,
  type IFieldEvaluation,
  type IFieldRecord,
  type IListItem,
  type IListItemBase,
  type IListItemChanges,
  type IListItemCount,
  type IListItemUpdatingResult,
} from "./Types";
import { applyExternalIDFromValue, findExistingRule, forEachBatch, getBucketName } from "./utils";

const VALUES_NUMBER_LIMIT = 9999;
const DELAY = 1000;

export class Fields {
  static convertRecordsToAnApiObject(records: IFieldRecord[]): IField[] {
    return records.map((record) => {
      const field: IField = {
        creatorID: record.creatorID,
        name: record.name,
        description: record.description,
        createdDateTime: record.createdDateTime,
        updatedDateTime: record.updatedDateTime,
        importedDateTime: record.importedDateTime,
        isDeleted: record.isDeleted,
        uiType: record.uiType,
        ID: record.ID,
        isUserDefined: record.isUserDefined,
        property: record.property,
        canBeUsedOn: record.canBeUsedOn,
        defaultValue: record.defaultValue,
        checkParent: record.checkParent,
        visibilityRules: record.visibilityRules,
        useMultiSetMap: !!record.useMultiSetMap,
        mappingRuleID: record.mappingRuleID,
        connectorID: record.connectorID,
        connectorTypeCode: record.connectorTypeCode,
        connectorDimension: record.connectorDimension,
        valuesDataSource: record.valuesDataSource,
        importStartedDateTime: record.importStartedDateTime,
        rules: record.rules,
        isCenterManaged: record.isCenterManaged,
        status: record.status,
        valueType: record.valueType,
        visibilityRuleFields: record.visibilityRuleFields,
      };

      if (
        _.isNil(record.valuesDataSource) &&
        (field.uiType === FieldUIType.list || field.uiType === FieldUIType.listSearch)
      ) {
        field.valuesDataSource = ValuesDataSource.formsResponse;
      }

      if (_.isArray(record.values) && !_.isEmpty(record.values)) {
        field.values = record.values;
        if (record.offset) {
          field.offset = record.offset;
        }

        if (record.totalValuesSize) {
          field.totalValuesSize = record.totalValuesSize;
        }
      }

      return field;
    });
  }

  static generateFieldObject(body: IField, orgID: string, ctx: IContext): IFieldRecord {
    const uniqueId = Utils.newID();
    let property;
    let isCenterManaged = false;
    let isUserDefined = true;
    let creatorID = ctx.user.ID;
    const {
      property: bodyProperty,
      name,
      description,
      uiType,
      defaultValue,
      checkParent,
      useMultiSetMap: bodyUseMultiSetMap,
      mappingRuleID,
      connectorID,
      connectorTypeCode,
      connectorDimension,
      values,
    } = body;
    if (ctx.user.hasRole(RoleCode.CR) && bodyProperty) {
      property = bodyProperty;
      isCenterManaged = _.get(body, "isCenterManaged", false);
      isUserDefined = _.get(body, "isUserDefined", true);
      creatorID = _.get(body, "creatorID", ctx.user.ID);
    } else {
      // Sanitize and format name, using `_` as delimited, as `.` might be resolved as a "property of"
      property = `customFields.${_.camelCase(name).replace(/[\W_]+/g, "")}_${uniqueId}`;
    }

    const field: IFieldRecord = {
      creatorID,
      name,
      description,
      createdDateTime: Time.now(),
      updatedDateTime: Time.now(),

      // @ts-expect-error TS2322
      importedDateTime: null,
      isDeleted: false,
      uiType,
      ID: uniqueId,
      orgID,
      isUserDefined,
      property,
      type: FormFieldItemType.FIELD,
      canBeUsedOn: [CanBeUsedOnType.Export, CanBeUsedOnType.ExpenseDetails],
      defaultValue,
      checkParent,
      useMultiSetMap: !!bodyUseMultiSetMap,
      mappingRuleID,
      connectorID,
      connectorTypeCode,
      connectorDimension,
      isCenterManaged,
      status: Status.Active,

      // @ts-expect-error TS2322
      importStartedDateTime: null,
    };

    if (field.uiType === FieldUIType.list || field.uiType === FieldUIType.listSearch) {
      if (_.isArray(values) && !_.isEmpty(values)) {
        field.values = values;
      }
      field.canBeUsedOn.push(
        CanBeUsedOnType.ApprovalRule,
        CanBeUsedOnType.VisibilityRule,
        CanBeUsedOnType.SearchCriteria,
        CanBeUsedOnType.Insights,
        CanBeUsedOnType.MappingConfiguration,
      );
    }

    if (ctx.user.hasRole(RoleCode.CR)) {
      const additionalProperties = [
        "rules",
        "status",
        "valuesDataSource",
        "canBeUsedOn",
        "valueType",
        "values",
      ];
      additionalProperties.forEach((prop) => {
        if (body[prop]) {
          field[prop] = body[prop];
        }
      });
    }
    const hasDuplicates = Fields.hasDuplicatesInList(values);

    if (hasDuplicates) {
      throw ApiResponse.invalidRequest("List items duplicated.");
    }

    return field;
  }

  static async createNewFieldObject(
    field: IFieldRecord,
    orgID: string,
    ctx: IContext,
  ): Promise<IFieldRecord> {
    const { values } = field;

    if (!_.isEmpty(values)) {
      // @ts-expect-error TS18048
      if (values.length > VALUES_NUMBER_LIMIT) {
        throw new Error(
          `Too many values! Number of values is limited to: ${VALUES_NUMBER_LIMIT}. Please contact Center support`,
        );
      }

      // @ts-expect-error TS2345
      await Fields.addListItemsTo({ field, values, orgID, ctx });

      delete field.values;
    }

    await Snapshots.writeEventAndSnapshot({
      orgID,
      entityType: "field",
      eventType: "create",
      item: field,
      // @ts-expect-error TS2345
      snapshot: null,
      ctx,
    });
    return field;
  }

  static async findDuplicatesFor<TListItem extends IListItemBase>({
    listItems,
    orgID,
    field,
    ctx,
    fetchPrevNames = false,
    size,
  }: {
    ctx: IContext;
    field: IFieldRecord;
    listItems: TListItem[];
    orgID: string;
    fetchPrevNames?: boolean;
    size?: number;
  }): Promise<{
    duplicated: TListItem[];
    inactiveDuplicated: TListItem[];
    new: TListItem[];
    updatedListItems: TListItem[];
  }> {
    const { ID: fieldID } = field;

    const duplicatesArray: { externalID: string; isDeleted: boolean; name: string }[][] =
      await forEachBatch(listItems, (items) =>
        CIDElasticClient.getInstance(ctx).QueryListItemDuplicates({
          orgID,
          fieldID,
          listItems: items,
          size,
        }),
      );

    const duplicates = duplicatesArray.flat();
    const activeExternalIDs = new Set<string>();
    const activeNames = new Set<string>();
    const inactiveExternalIDs = new Set<string>();
    const inactiveNames = new Set<string>();

    for (const { name, externalID, isDeleted } of duplicates) {
      if (isDeleted) {
        inactiveNames.add(name);
        if (externalID) inactiveExternalIDs.add(externalID);
      } else {
        activeNames.add(name);
        if (externalID) activeExternalIDs.add(externalID);
      }
    }

    const newListItems: TListItem[] = [];
    const duplicatedListItems: TListItem[] = [];
    const inactiveDuplicatedListItems: TListItem[] = [];

    listItems.forEach((item) => {
      const nameLower = item.name.toLowerCase();
      const extID = item.externalID;

      if (activeNames.has(nameLower) || (extID && activeExternalIDs.has(extID))) {
        duplicatedListItems.push(item);
      } else if (inactiveNames.has(nameLower) || (extID && inactiveExternalIDs.has(extID))) {
        inactiveDuplicatedListItems.push(item);
      } else {
        newListItems.push(item);
      }
    });

    let updatedListItems: TListItem[] = [];

    if (fetchPrevNames) {
      updatedListItems = await Promise.all(
        newListItems.map(async (item) => {
          const response = await Fields.getListItemByID({
            orgID: ctx.user.orgID,
            fieldID,
            ID: item.ID,
            showdeleted: true,
            ctx,
          });
          return {
            ...item,
            prevName: response?.name,
          };
        }),
      );
    }

    return {
      new: newListItems,
      updatedListItems,
      duplicated: duplicatedListItems,
      inactiveDuplicated: inactiveDuplicatedListItems,
    };
  }

  static hasDuplicatesInList(values: IListItem[] = []): boolean {
    const nameSet = new Set<string>();
    const externalIDSet = new Set<string>();
    for (const { name, externalID } of values) {
      // @ts-expect-error TS2345
      if (nameSet.has(name.toLowerCase()) || externalIDSet.has(externalID)) {
        return true;
      } else {
        if (name) {
          nameSet.add(name.toLowerCase());
        }

        if (externalID) {
          externalIDSet.add(externalID);
        }
      }
    }

    return false;
  }

  static async addListItemsTo({
    field,
    values,
    orgID,
    ctx,
  }: {
    ctx: IContext;
    field: IFieldRecord;
    orgID: string;
    values: IListItem[];
  }): Promise<IListItemUpdatingResult> {
    const preparedValues = this.prepareListItemsNames(values);

    const {
      new: newListItems,
      duplicated: duplicatedListItems,
      inactiveDuplicated: inactiveListItems,
    } = await Fields.findDuplicatesFor({
      listItems: preparedValues,
      orgID,
      field,
      ctx,
      // the search will be split in batches by 1000 items but
      // since we search by name and externalID it's safer to have size 2000
      size: 2000,
    });

    let listItemsToAdd = [];
    if (!_.isEmpty(newListItems)) {
      // @ts-expect-error TS2322
      listItemsToAdd = newListItems.map((item) =>
        Fields.createListItem({ ctx, orgID, fieldID: field.ID, value: item }),
      );
      await CIDElasticClient.getInstance(ctx).PostListItems({
        orgID,
        items: listItemsToAdd,
        fieldID: field.ID,
      });
    }

    // Reactivate items that exist but are inactive (isDeleted=true), replicating the UI bulk behavior
    if (!_.isEmpty(inactiveListItems)) {
      ctx.logger.verbose(
        `Reactivating ${inactiveListItems.length} inactive list items in field ${field.ID}`,
      );
      await forEachBatch(inactiveListItems, (items) =>
        CIDElasticClient.getInstance(ctx).UpdateListItemsStatusByNames({
          fieldID: field.ID,
          names: items.map((item) => item.name),
          queryStatus: true,
          newStatus: false,
        }),
      );
    }

    return {
      appliedChanges: listItemsToAdd,
      reactivatedChanges: inactiveListItems,
      notAppliedChanges: duplicatedListItems.map((changes) => ({
        changes,
        reason: `Duplicated. Item with name '${changes.name}'${
          changes.externalID ? ` or externalID '${changes.externalID}'` : ""
        } already exists.`,
      })),
    };
  }

  static async updateListItemsStatus({
    fieldID,
    listItemIDs,
    isDeleted,
    ctx,
  }: {
    ctx: IContext;
    fieldID: string;
    isDeleted: boolean;
    listItemIDs: string[];
  }) {
    return await CIDElasticClient.getInstance(ctx).UpdateListItemsStatus(
      fieldID,
      listItemIDs,
      isDeleted,
    );
  }

  static removeListItems(fieldID: string, orgID: string, ctx: IContext) {
    return CIDElasticClient.getInstance(ctx).DeleteAllItemsForField(fieldID, orgID);
  }

  static removeItemById(fieldID: string, itemID: string, ctx: IContext) {
    return CIDElasticClient.getInstance(ctx).DeleteItemById(fieldID, itemID, ctx.user.orgID);
  }

  static async getListItemsByField({
    orgID,
    field,
    limit,
    offset,
    contains,
    showdeleted,
    showHidden,
    visibilityRuleIDs,
    ctx,
    externalIDs,
  }: {
    contains: string;
    ctx: IContext;
    field: IFieldRecord;
    limit: number;
    offset: string;
    orgID: string;
    showHidden: boolean;
    showdeleted: boolean;
    visibilityRuleIDs: string[];
    externalIDs?: string[];
  }): Promise<IESFieldListItemsResponse> {
    ctx.logger.verbose(`Getting list items for ${field.ID} in org ${orgID}`, {
      fieldProperty: field.property,
    });
    if (Fields.isExternalField(field.property) && orgID !== standardItemsOrgID) {
      const result = await Fields.getExternalFieldValues(ctx, field.property, showdeleted);

      // @ts-expect-error TS2322
      return { items: result, offset: null, totalCount: result?.length };
    } else if (field.property === "fields.travel.travelerID") {
      const request = Utils.getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0/travelers", ctx);
      request.queryParams = { prefix: contains };
      if (offset) {
        request.queryParams.offset = offset?.split("|")?.[1];
      }
      const response = await request.send();
      return {
        items: response.items.map((item) => ({
          ID: item.ID,
          name: item.fullName,
        })),
        offset: response?.pagination?.offset && `fullName|${response?.pagination?.offset}`,
        totalCount: response?.pagination?.totalItems,
      };
    } else {
      const response = await CIDElasticClient.getInstance(ctx).QueryListItemsByFieldID({
        fieldID: field.ID,
        limit,
        offset,
        contains,
        showdeleted,
        showHidden,
        orgID,
        ruleIDs: visibilityRuleIDs,
        externalIDs,
      });
      let responseBody = response.get(field.ID);
      if (!responseBody?.items?.length && field?.values?.length) {
        const items =
          _.filter(field.values as IESListItem[], (item) => {
            const conditions: boolean[] = [];

            if (!showdeleted) {
              conditions.push(!item.isDeleted);
            }

            if (contains) {
              conditions.push(item.name.toLowerCase().includes(contains.toLowerCase()));
            }

            return conditions.every(Boolean);
          }) || [];

        // @ts-expect-error TS2322
        responseBody = { items, totalCount: items?.length, offset: null, backOffset: null };
      }
      ctx.logger.verbose(`List items for ${field.ID} in org ${orgID} property: ${field.property}`, {
        responseBody,
      });

      // @ts-expect-error TS2322
      return responseBody;
    }
  }

  static async getListItemsCount(
    ctx: IContext,
    orgID: string,
    fieldID: string,
  ): Promise<IListItemCount> {
    return CIDElasticClient.getInstance(ctx).getListItemsCount(orgID, fieldID);
  }

  static isExternalField(property: string) {
    const externalPropertyTypes = ["costCenterID", "userID", "glCode"];
    const isForexField = !!property?.includes("forex.originatingCurrency.name");

    return (property && externalPropertyTypes.includes(property)) || isForexField;
  }

  static async getListItemByID({
    orgID,
    fieldID,
    ID,
    showdeleted,
    ctx,
  }: {
    ID: string;
    ctx: IContext;
    fieldID: string;
    orgID: string;
    showdeleted: boolean;
  }): Promise<IESListItem | undefined> {
    ctx.logger.verbose(`Getting list item ${ID} for ${fieldID} in org ${orgID}..`);

    return await CIDElasticClient.getInstance(ctx).QueryListItem({
      ID,
      fieldID,
      showDeleted: showdeleted,
      orgID,
    });
  }

  static async getListItemsByIDs({
    orgID,
    IDs,
    showDeleted,
    ctx,
    formatResult,
  }: {
    IDs: string[];
    ctx: IContext;
    orgID: string;
    showDeleted: boolean;
    formatResult?: boolean;
  }): Promise<IESListItem[]> {
    ctx.logger.verbose("Getting by list items IDs: ", { IDs });
    return await CIDElasticClient.getInstance(ctx).QueryListItemsByIDs({
      IDs,
      showDeleted,
      orgID,
      formatResult,
    });
  }

  static async getByID({
    orgID,
    fieldID,
    ctx,
    insertListItems = false,
    insertVisibilityRules = false,
    showDeleted = true,
  }: {
    ctx: IContext;
    fieldID: string;
    orgID: string;
    insertListItems?: boolean;
    insertVisibilityRules?: boolean;
    showDeleted?: boolean;
  }): Promise<IFieldRecord> {
    ctx.logger.verbose(`Getting current snapshot for ${fieldID} in org ${orgID}..`);
    const fields = (await Snapshots.getItemsBy({
      itemID: fieldID,
      ctx,
      status: Status.Active,
    })) as IFieldRecord[];
    if (fields.length > 1) {
      ctx.logger.warn(`Expected 1 item in response, received ${fields.length}`);
    }
    const [field] = fields;

    if (field) {
      // If CR wants to change a field and gives an mismatching orgID, we need to detect that
      // when we are getting the field and send back a 404.
      const fieldOrgID = _.get(field, "orgID");

      // @ts-expect-error TS2322
      if (fieldOrgID !== standardItemsOrgID && fieldOrgID !== orgID) return null;

      if (insertListItems && Fields.hasValues(field)) {
        const response = await CIDElasticClient.getInstance(ctx).QueryListItemsByFieldID({
          fieldID,
          // @ts-expect-error TS2322
          contains: null,
          showdeleted: showDeleted,
          showHidden: true,
          orgID,
          // @ts-expect-error TS2322
          ruleIDs: null,
        });
        const responseField = response.get(fieldID);
        if (!responseField?.items?.length && field?.values?.length) {
          // @ts-expect-error TS2322
          field.offset = null;
          field.totalValuesSize = field.values.length;
        } else {
          // @ts-expect-error TS18048
          field.offset = responseField.offset;

          // @ts-expect-error TS18048
          field.values = responseField.items;

          // @ts-expect-error TS18048
          field.totalValuesSize = responseField.totalCount;
        }
      }

      if (insertVisibilityRules) {
        try {
          // get visibility rules from ES and rewrite those ones for the field
          field.visibilityRules = await CIDElasticClient.getInstance(
            ctx,
          ).QueryAllVisibilityRulesByFieldID(field.ID, orgID, 10000);
        } catch (error) {
          ctx.logger.error(`Failed getting visibility rules from ES for field ${field.ID}: `, {
            error,
          });
        }

        if (_.isNil(field.visibilityRules)) {
          field.visibilityRules = [];
        }
      } else {
        delete field.visibilityRules;
      }
    } else {
      ctx.logger.warn(`Field ${fieldID} not found!`);

      // @ts-expect-error TS2322
      return null;
    }
    return field;
  }

  static async getByProperty(
    orgID: string,
    fieldProperty: string,
    ctx: IContext,
  ): Promise<IFieldRecord[]> {
    ctx.logger.verbose(`Getting current snapshot for ${fieldProperty} in org ${orgID}..`);
    const fields = (await Snapshots.getItemsByProperty(
      fieldProperty,
      ctx,
      orgID,
    )) as IFieldRecord[];

    if (_.isEmpty(fields)) {
      ctx.logger.warn(`Field ${fieldProperty} not found!`);

      // @ts-expect-error TS2322
      return null;
    }

    return fields;
  }

  static async getListItemByItemID(orgID: string, ID: string, ctx: IContext): Promise<IESListItem> {
    ctx.logger.verbose(`Getting list item ${ID} in org ${orgID}..`);

    const arrayResult = await CIDElasticClient.getInstance(ctx).QueryListItemsByIDs({
      IDs: [ID],
      showDeleted: false,
      orgID,
    });

    // @ts-expect-error TS2322
    return arrayResult[0];
  }

  static async getByOrgID({
    orgID,
    ctx,
    showDeleted = false,
    insertListItems = false,
    showCenterManagedFields,
    insertVisibilityRules = false,
    standardSectionsSync,
  }: {
    ctx: IContext;
    insertListItems: boolean;
    orgID: string;
    showCenterManagedFields: boolean;
    showDeleted: boolean;
    insertVisibilityRules?: boolean;
    standardSectionsSync?: boolean;
  }): Promise<IFieldRecord[]> {
    const snapshotData = await Snapshots.getAllBy({
      orgID,
      includeDeletedFields: showDeleted,
      includeCenterManagedFields: showCenterManagedFields,
      ctx,
      // @ts-expect-error TS2345
      filter: null,
      standardSectionsSync,
    });

    let fields = (snapshotData[FormFieldItemType.FIELD] as IFieldRecord[]) || [];

    if (insertListItems || insertVisibilityRules) {
      // in case if we're going to insert something into fields
      // we create copy of these fields to modify
      // in order to not update standard items in cache
      fields = _.cloneDeep(fields);
    }

    if (insertListItems) {
      await this.insertListItemsInto({
        fields: fields as any,
        filterByRuleIDs: null,
        // @ts-expect-error TS2345
        fieldItemsLimit: null,
        showHidden: true,
        orgID,
        ctx,
      });
    }

    if (insertVisibilityRules) {
      try {
        // get visibility rules from ES
        const fieldsWithVisibilityRules = fields.filter((field) =>
          [FieldUIType.listSearch, FieldUIType.list].includes(field.uiType),
        );
        const fieldIDs = fieldsWithVisibilityRules.map(({ ID }) => ID);
        ctx.logger.verbose("Getting visibility rules from ES for the following fields: ", {
          fieldIDs,
        });

        if (fieldsWithVisibilityRules.length) {
          const visibilityRulesFromES = await CIDElasticClient.getInstance(
            ctx,
          ).QueryAllVisibilityRulesByFieldIDs(fieldIDs, ctx.user.orgID, 10000);
          fieldsWithVisibilityRules.forEach((field) => {
            field.visibilityRules = visibilityRulesFromES[field.ID] ?? [];
          });
        }
      } catch (error) {
        ctx.logger.error("Failed getting visibility rules from ES", { error });
      }
    }

    ctx.logger.verbose(`Found ${fields.length} fields in orgID ${orgID}`);
    return fields;
  }

  /**
		Due to FormsFields DB table design, we are getting items of all types in `getByOrgID` but we are not using other items
		that were returned, this method below will return Fields result + other items. It will be very beneficial from performance
		perspective
	 */
  static async getByOrgIDWithOtherItems({
    orgID,
    ctx,
    showDeleted = false,
    insertListItems = false,
    showCenterManagedFields,
    insertVisibilityRules = false,
    standardSectionsSync,
  }: {
    ctx: IContext;
    insertListItems: boolean;
    insertVisibilityRules: boolean;
    orgID: string;
    showCenterManagedFields: boolean;
    showDeleted: boolean;
    standardSectionsSync?: boolean;
  }): Promise<{ fields: IFieldRecord[]; items: ISnapshotResponse }> {
    const dbResult: ISnapshotResponse = await Snapshots.getAllBy({
      orgID,
      includeDeletedFields: showDeleted,
      includeCenterManagedFields: showCenterManagedFields,
      ctx,
      // @ts-expect-error TS2345
      filter: null,
      standardSectionsSync,
    });

    let fields = (dbResult[FormFieldItemType.FIELD] as IFieldRecord[]) || [];
    if (insertListItems || insertVisibilityRules) {
      // in case if we're going to insert something into fields
      // we create copy of these fields to modify
      // in order to not update standard items in cache
      fields = _.cloneDeep(fields);
    }

    if (insertListItems) {
      await Fields.insertListItemsInto({
        fields: fields as unknown as IEvaluatedFormField[],
        filterByRuleIDs: null,
        // @ts-expect-error TS2345
        fieldItemsLimit: null,
        showHidden: true,
        orgID,
        ctx,
      });
    }

    if (insertVisibilityRules) {
      try {
        // get visibility rules from ES
        const fieldsWithVisibilityRules = fields.filter((field) =>
          [FieldUIType.listSearch, FieldUIType.list].includes(field.uiType),
        );
        const fieldIDs = fieldsWithVisibilityRules.map(({ ID }) => ID);
        ctx.logger.verbose("Getting visibility rules from ES for the following fields: ", {
          fieldIDs,
        });

        if (fieldsWithVisibilityRules.length) {
          const visibilityRulesFromES = await CIDElasticClient.getInstance(
            ctx,
          ).QueryAllVisibilityRulesByFieldIDs(fieldIDs, ctx.user.orgID, 10000);
          fieldsWithVisibilityRules.forEach((field) => {
            field.visibilityRules = visibilityRulesFromES[field.ID] ?? [];
          });
        }
      } catch (error) {
        ctx.logger.error("Failed getting visibility rules from ES", { error });
      }
    }

    ctx.logger.verbose(`Found ${fields.length} fields in orgID ${orgID}`);
    delete dbResult[FormFieldItemType.FIELD];
    return {
      fields,
      items: dbResult,
    };
  }

  static async changeListItemsName({
    orgID,
    field,
    listItems,
    ctx,
  }: {
    ctx: IContext;
    field: IFieldRecord;
    listItems: IListItemChanges[];
    orgID: string;
  }): Promise<IListItemUpdatingResult> {
    const { ID: fieldID, defaultValue } = field;
    const preparedListItems = this.prepareListItemsNames(listItems);
    const isDefaultValueDefined = !_.isNil(defaultValue);

    const {
      new: listItemsToUpdate,
      duplicated: duplicatedListItems,
      updatedListItems,
    } = await Fields.findDuplicatesFor({
      listItems: preparedListItems,
      orgID,
      field,
      ctx,
      fetchPrevNames: true,
    });

    if (!_.isEmpty(listItemsToUpdate)) {
      const defaultListItem =
        isDefaultValueDefined &&
        (await CIDElasticClient.getInstance(ctx).GetListItemByName(orgID, fieldID, defaultValue));
      await CIDElasticClient.getInstance(ctx).UpdateListItems(orgID, fieldID, listItemsToUpdate);

      if (isDefaultValueDefined) {
        const renamedDefaultListItem = listItemsToUpdate.find(
          (item) => item.ID === defaultListItem?.ID,
        );
        if (renamedDefaultListItem) {
          await Fields.update({
            orgID,
            field,
            updates: {
              defaultValue: renamedDefaultListItem.name,
              description: renamedDefaultListItem.description,
            },
            eventType: "update",
            ctx,
          });
        }
      }
    }

    return {
      appliedChanges: listItemsToUpdate,
      updatedListItems,
      notAppliedChanges: duplicatedListItems.map((changes) => ({
        changes,
        reason: `Duplicated. Item with name '${changes.name}' already exists.`,
      })),
    };
  }

  static async updateListItem({
    orgID,
    field,
    listItem,
    ctx,
  }: {
    ctx: IContext;
    field: IFieldRecord;
    listItem: IListItemChanges;
    orgID: string;
  }) {
    const { ID: fieldID, defaultValue } = field;
    let defaultListItem = null;
    const isDefaultValueDefined = !_.isNil(defaultValue);
    if (isDefaultValueDefined) {
      defaultListItem = await CIDElasticClient.getInstance(ctx).GetListItemByName(
        orgID,
        fieldID,
        defaultValue,
      );
    }

    await CIDElasticClient.getInstance(ctx).UpdateListItems(orgID, fieldID, [listItem]);

    // @ts-expect-error TS2339
    if (isDefaultValueDefined && defaultListItem && defaultListItem.ID === listItem.ID) {
      await Fields.update({
        orgID,
        field,
        updates: { defaultValue: listItem.name, description: listItem.description },
        eventType: "update",
        ctx,
      });
    }

    return listItem;
  }

  static async insertListItemsAfterEvaluatingVisibilityRulesUsing({
    expense,
    formFields,
    fieldItemsLimit,
    orgID,
    ctx,
    prioritizeRole,
  }: {
    ctx: IContext;
    expense: IExpense;
    fieldItemsLimit: number;
    formFields: IEvaluatedFormField[];
    orgID: string;
    prioritizeRole?: string | null;
  }) {
    await this.evaluateDefaultValueOfFields(orgID, formFields, ctx);
    await this.evaluateExpenseFieldValues({
      expense,
      orgID,
      fields: formFields,
      ctx,
    });

    const isExpenseHubView = prioritizeRole === RoleCode.FM;

    const ruleIDs = isExpenseHubView
      ? null
      : (() => {
          const ids: string[] = [];
          formFields.forEach((field) => {
            if (field.visibilityRuleIDs?.length) {
              ids.push(...field.visibilityRuleIDs);
            }
          });
          return ids;
        })();

    await this.insertListItemsInto({
      fields: formFields,
      filterByRuleIDs: ruleIDs,
      fieldItemsLimit,
      showHidden: isExpenseHubView,
      orgID,
      ctx,
    });
  }

  static async insertListItemsInto({
    fields,
    filterByRuleIDs,
    fieldItemsLimit,
    showHidden,
    orgID,
    ctx,
  }: {
    ctx: IContext;
    fieldItemsLimit: number;
    fields: IEvaluatedFormField[];
    filterByRuleIDs: string[] | null;
    orgID: string;
    showHidden;
  }) {
    const fieldIDs = new Array<string>();
    /**
     * Standard Fields that have list values in standard org need to be explicitly called out
     * NOTE: This is a non-obvious special case, we should re-visit how to make this more explicit for maintainability sake
     */
    const standardFieldsHasValues = new Set([
      "paymentType",
      "fields.mileage.distanceUnits",
      "expenseTypeID",
      "fields.travel.booking.type",
    ]);
    fields.forEach((field) => {
      if (
        (field.uiType === FieldUIType.listSearch || field.uiType === FieldUIType.list) &&
        (field.isUserDefined || standardFieldsHasValues.has(field.property))
      ) {
        fieldIDs.push(field.referenceID || field.ID);
      }
    });

    if (!_.isEmpty(fieldIDs)) {
      // @ts-expect-error TS2322
      let listItemsResponse: Map<string, IESFieldListItemsResponse> = null;

      listItemsResponse = await (_.isNil(filterByRuleIDs)
        ? CIDElasticClient.getInstance(ctx).QueryListItemsByFieldIDs({
            fieldIDs,
            limit: fieldItemsLimit,
            // @ts-expect-error TS2345
            offset: null,
            // @ts-expect-error TS2345
            contains: null,
            showDeleted: false,
            showHidden,
            orgID,
          })
        : CIDElasticClient.getInstance(ctx).QueryListItemsByRuleIDs({
            fieldIDs,
            ruleIDs: filterByRuleIDs,
            limit: fieldItemsLimit,
            // @ts-expect-error TS2345
            offset: null,
            // @ts-expect-error TS2345
            contains: null,
            orgID,
          }));

      // Putting list values on each list field
      fields.forEach((field) => {
        const fieldResponse = listItemsResponse.get(field.referenceID || field.ID);
        if (fieldResponse) {
          field.values = fieldResponse.items;
          field.offset = fieldResponse.offset;
          field.totalValuesSize = fieldResponse.totalCount;
        }
      });
    }
  }

  static getUpdates(field: IFieldRecord, requestBody, ctx): any {
    const updates: any = {};

    // SchemaValidator on FormFieldUpdate will error out for extra properties found in the requestBody
    const updateableBuiltInProperties: Record<string, boolean> = {
      name: true,
      description: true,
      defaultValue: true,
      isDeleted: true,
      useMultiSetMap: true,
      mappingRuleID: true,
      connectorID: true,
      connectorTypeCode: true,
      connectorDimension: true,
      canBeUsedOn: true,
      importedDateTime: true,
      checkParent: true,
      importStartedDateTime: true,
    };

    if (ctx.user.hasRole("CR")) {
      updateableBuiltInProperties.uiType = true;
      updateableBuiltInProperties.property = true;
      updateableBuiltInProperties.isCenterManaged = true;
      updateableBuiltInProperties.isUserDefined = true;
      updateableBuiltInProperties.status = true;
      updateableBuiltInProperties.rules = true;
      updateableBuiltInProperties.valueType = true;
      updateableBuiltInProperties.valuesDataSource = true;
      updateableBuiltInProperties.visibilityRuleFields = true;
    }

    for (const key in requestBody) {
      if (updateableBuiltInProperties[key]) {
        const originalValue = _.get(field, key);
        const newValue = _.get(requestBody, key);
        if (!_.isEqual(originalValue, newValue)) _.set(updates, key, newValue);
      }
    }

    return _.isEmpty(updates) ? null : updates;
  }

  static async update({
    orgID,
    field,
    updates,
    eventType,
    ctx,
  }: {
    ctx: IContext;
    eventType: string;
    field: IFieldRecord;
    orgID: string;
    updates: any;
  }) {
    if (field.orgID === standardItemsOrgID) {
      // Make sure to create a new version of a shared field
      // that will be specific to an organization
      // Never update standard field directly
      updates.orgID = orgID;
      updates.createdDateTime = Time.now();
    }

    const snapshot: IFieldRecord = {
      ..._.cloneDeep(field),
      ...updates,
    };

    updates.ID = field.ID;
    updates.type = field.type;
    if (Fields.hasValues(field)) {
      delete updates.values;
      delete snapshot.values;
      delete snapshot.offset;
      delete snapshot.totalValuesSize;
    }

    if (updates.defaultValue === null) {
      delete updates.defaultValue;
      delete snapshot.defaultValue;
    }

    ctx.logger.verbose("Updating field: ", { fieldID: field.ID });
    //Finally, write the event to the event store.
    await Snapshots.writeEventAndSnapshot({
      orgID,
      entityType: "field",
      eventType,
      item: updates,
      snapshot,
      ctx,
    });
  }

  static generateRuleObject(rule: IFieldEvaluation) {
    return {
      ...rule,
      ID: Utils.newID(),
    };
  }

  // Visibility rules
  private static async createVisibilityRuleForField({
    orgID,
    field,
    rule,
    ctx,
  }: {
    ctx: IContext;
    field: IFieldRecord;
    orgID: string;
    rule: IFieldEvaluation;
  }): Promise<IFieldRecord> {
    ctx.logger.verbose(`Creating visibility rule to ${field.ID} field`, { rule });
    // update visibility rules in local copy of the field
    // in order to not execute another one request for getting changes
    const fieldToUpdate = _.cloneDeep(field);
    if (!_.isArray(fieldToUpdate.visibilityRules)) {
      fieldToUpdate.visibilityRules = [];
    }
    fieldToUpdate.visibilityRules.push(rule);

    // create new visibility rule
    await CIDElasticClient.getInstance(ctx).CreateVisibilityRule(orgID, field.ID, rule);
    return fieldToUpdate;
  }

  private static async updateVisibilityRule({
    orgID,
    field,
    ruleID,
    updatedProperties,
    ctx,
  }: {
    ctx: IContext;
    field: IFieldRecord;
    orgID: string;
    ruleID: string;
    updatedProperties: IFieldEvaluation;
  }): Promise<IFieldEvaluation> {
    // find rule that should be updated

    // @ts-expect-error TS18048
    const visibilityRuleToUpdate = field.visibilityRules.find((rule) => rule.ID === ruleID);
    // apply changes
    Object.entries(updatedProperties).forEach(
      // @ts-expect-error TS18048
      ([property, value]) => (visibilityRuleToUpdate[property] = value),
    );

    if (visibilityRuleToUpdate) {
      await CIDElasticClient.getInstance(ctx).UpdateVisibilityRule({
        orgID,
        fieldID: field.ID,
        ruleID,
        rule: visibilityRuleToUpdate,
      });
      return visibilityRuleToUpdate;
    } else {
      return updatedProperties;
    }
  }

  static async addVisibilityRuleToListItems({
    orgID,
    field,
    rule,
    ctx,
  }: {
    ctx: IContext;
    field: IFieldRecord;
    orgID: string;
    rule: IFieldEvaluation;
  }) {
    ctx.logger.verbose(`Adding visibility rule to ${field.ID} field`, { rule });

    const { listItems, ID } = rule;

    // @ts-expect-error TS2790
    delete rule.listItems;

    // create new visibility rule
    await this.createVisibilityRuleForField({ orgID, field, rule, ctx });

    // add just created rule into list items
    await CIDElasticClient.getInstance(ctx).AddRuleToListItems({
      orgID,
      fieldID: field.ID,
      listItemIDs: listItems,
      ruleID: ID,
    });
  }

  static async updateVisibilityRuleForListItems({
    orgID,
    field,
    ruleID,
    updatedProperties,
    ctx,
  }: {
    ctx: IContext;
    field: IFieldRecord;
    orgID: string;
    ruleID: string;
    updatedProperties: IFieldEvaluation;
  }): Promise<IFieldEvaluation> {
    ctx.logger.verbose(`Updating visibility rule for ${field.ID} field`, { updatedProperties });

    const { listItems } = updatedProperties;

    const ruleUsesListItemIDs = await Fields.getRuleUsesListItemIDs({
      orgID,
      fieldID: field.ID,
      ruleID,
      ctx,
    });

    let resultVisibilityRule: IFieldEvaluation; // updated or created visibility rule
    const existingRule = findExistingRule(field.visibilityRules, updatedProperties);

    if (
      listItems.length === ruleUsesListItemIDs.length &&
      listItems.every((item) => ruleUsesListItemIDs.includes(item)) &&
      !existingRule
    ) {
      // @ts-expect-error TS2790
      delete updatedProperties.listItems;
      // the rule is updating for all list item in those it is used at all
      // so just update the rule entirely
      resultVisibilityRule = await this.updateVisibilityRule({
        orgID,
        field,
        ruleID,
        updatedProperties,
        ctx,
      });
    } else if (existingRule) {
      ctx.logger.verbose(`Adding existing visibility rule to ${field.ID} field`);
      const values = await Fields.getListItemsByIDs({
        orgID,
        IDs: listItems,
        showDeleted: true,
        ctx,
      });
      const updatedValues = values.map((value) => ({
        ...value,
        ruleIDs: [
          ...(value.ruleIDs?.filter((id) => id !== ruleID && id !== existingRule.ID) || []),
          existingRule.ID,
        ],
      }));
      resultVisibilityRule = existingRule;
      await CIDElasticClient.getInstance(ctx).UpdateListItems(orgID, field.ID, updatedValues);
      await Utils.wait(DELAY);
      await Fields.deleteUnusedVisibilityRules(ctx.user.orgID, field, ctx);
    } else {
      // TODO: Not reliable. Rule can be included in more then 10000 items and ruleUsesListItemIDs contains only first 10000
      const notUsedListItem = listItems.find((item) => !ruleUsesListItemIDs.includes(item));
      if (notUsedListItem) {
        const errorMessage = `List item ${notUsedListItem} doesn't have ${ruleID} visibility rule.`;
        ctx.logger.warn(errorMessage);
        throw ApiResponse.invalidRequest(errorMessage);
      }
      // create for specified list items their own copy of the rule and modify them
      const newRule = Fields.generateRuleObject(updatedProperties);
      // replace ruleID in list items with new one
      resultVisibilityRule = await Fields.createVisibilityRuleAndReplaceForListItems({
        orgID,
        field,
        prevRuleID: ruleID,
        newRule,
        ctx,
      });
    }
    return resultVisibilityRule;
  }

  static async getNumberOfRuleUses({
    orgID,
    fieldID,
    ruleIDs,
    ctx,
  }: {
    ctx: IContext;
    fieldID: string;
    orgID: string;
    ruleIDs: string[];
  }) {
    return await CIDElasticClient.getInstance(ctx).QueryNumberOfRuleUses(orgID, fieldID, ruleIDs);
  }

  static async getRuleUsesListItemIDs({
    orgID,
    fieldID,
    ruleID,
    ctx,
  }: {
    ctx: IContext;
    fieldID: string;
    orgID: string;
    ruleID: string;
  }) {
    return CIDElasticClient.getInstance(ctx).QueryRuleUsesListItemIDs(orgID, fieldID, ruleID);
  }

  static async removeVisibilityRuleFromListItems({
    orgID,
    fieldID,
    listItemIDs,
    ruleID,
    ctx,
  }: {
    ctx: IContext;
    fieldID: string;
    listItemIDs: string[];
    orgID: string;
    ruleID: string;
  }) {
    ctx.logger.verbose(
      `Removing visibility rule ${ruleID} from ${listItemIDs.join(
        ", ",
      )} list items of ${fieldID} field...`,
    );
    return await CIDElasticClient.getInstance(ctx).DeleteRulesFromListItems({
      orgID,
      fieldID,
      listItemIDs,
      ruleIDs: [ruleID],
    });
  }

  static async clearVisibilityRulesForListItems({
    orgID,
    fieldID,
    listItemIDs,
    ctx,
  }: {
    ctx: IContext;
    fieldID: string;
    listItemIDs: string[];
    orgID: string;
  }) {
    ctx.logger.verbose(
      `Deleting all visibility rules from list items ${listItemIDs.join(
        ", ",
      )} of ${fieldID} field...`,
    );
    await CIDElasticClient.getInstance(ctx).ClearRulesForListItems(orgID, fieldID, listItemIDs);
  }

  static async removeVisibilityRules(orgID: string, field: IFieldRecord, ctx: IContext) {
    ctx.logger.verbose(`Deleting all visibility rules for ${field.ID} field...`);
    await CIDElasticClient.getInstance(ctx).DeleteAllVisibilityRulesForField(orgID, field.ID);
    await Utils.wait(DELAY);
    await Fields.deleteUnusedVisibilityRules(orgID, field, ctx);
    await CIDElasticClient.getInstance(ctx).DeleteVisibilityRulesByFieldInCondition(
      orgID,
      field.property,
    );
  }

  static async deleteVisibilityRulesFromField({
    orgID,
    field,
    ruleIDs,
    ctx,
  }: {
    ctx: IContext;
    field: IFieldRecord;
    orgID: string;
    ruleIDs: string[];
  }): Promise<void> {
    ctx.logger.verbose(`Deleting visibility rules ${ruleIDs.join(", ")} from ${field.ID} field...`);

    await CIDElasticClient.getInstance(ctx).DeleteVisibilityRules(orgID, field.ID, ruleIDs);
  }

  static async deleteUnusedVisibilityRules(
    orgID: string,
    field: IFieldRecord,
    ctx: IContext,
  ): Promise<void> {
    const visibilityRuleIDs = _.isArray(field.visibilityRules)
      ? field.visibilityRules.map(({ ID }) => ID)
      : [];

    if (!_.isEmpty(visibilityRuleIDs)) {
      const ruleUses = await Fields.getNumberOfRuleUses({
        orgID,
        fieldID: field.ID,
        ruleIDs: visibilityRuleIDs,
        ctx,
      });
      const unusedRuleIDs = _.keys(ruleUses).filter((ruleID) => ruleUses[ruleID] === 0);
      ctx.logger.verbose("unused rules to delete", { unusedRuleIDs });

      if (unusedRuleIDs.length) {
        // there are rules that are not used anymore in any list item
        // delete these rules from field
        await Fields.deleteVisibilityRulesFromField({ orgID, field, ruleIDs: unusedRuleIDs, ctx });
      }
    }
  }

  static async createVisibilityRuleAndReplaceForListItems({
    orgID,
    field,
    prevRuleID,
    newRule,
    ctx,
  }: {
    ctx: IContext;
    field: IFieldRecord;
    newRule: IFieldEvaluation;
    orgID: string;
    prevRuleID: string;
  }): Promise<IFieldEvaluation> {
    ctx.logger.verbose(
      `Replacing visibility rule ${prevRuleID} in the ${field.ID} field with new one`,
      { newRule },
    );

    const fieldToUpdate = _.cloneDeep(field);

    const { listItems, ID } = newRule;

    // @ts-expect-error TS2790
    delete newRule.listItems;

    await this.createVisibilityRuleForField({ orgID, field: fieldToUpdate, rule: newRule, ctx });

    await CIDElasticClient.getInstance(ctx).ReplaceRuleOfListItemsWith({
      orgID,
      fieldID: fieldToUpdate.ID,
      listItems,
      prevRuleID,
      newRuleID: ID,
    });

    await Fields.deleteUnusedVisibilityRules(ctx.user.orgID, fieldToUpdate, ctx);

    return newRule;
  }

  static async replaceAllVisibilityRules({
    orgID,
    field,
    rule,
    ctx,
  }: {
    ctx: IContext;
    field: IFieldRecord;
    orgID: string;
    rule: IFieldEvaluation;
  }) {
    ctx.logger.verbose(`Replacing all visibility rules in the ${field.ID} field with new one`, {
      rule,
    });

    let fieldToUpdate: IFieldRecord = field;

    const { listItems, ID } = rule;

    // @ts-expect-error TS2790
    delete rule.listItems;

    const isRuleExist =
      _.isArray(field.visibilityRules) &&
      field.visibilityRules.some((current) => current.ID === ID);
    if (!isRuleExist) {
      // create new one
      fieldToUpdate = await this.createVisibilityRuleForField({
        orgID,
        field: fieldToUpdate,
        rule,
        ctx,
      });
    }

    await CIDElasticClient.getInstance(ctx).ReplaceAllRulesOfListItemsWith({
      orgID,
      fieldID: fieldToUpdate.ID,
      listItems,
      newRuleID: ID,
    });
    await Utils.wait(DELAY);
    await Fields.deleteUnusedVisibilityRules(ctx.user.orgID, fieldToUpdate, ctx);
  }

  static async addExistingRule({
    orgID,
    field,
    rule,
    ctx,
  }: {
    ctx: IContext;
    field: IFieldRecord;
    orgID: string;
    rule: IFieldEvaluation;
  }) {
    const fieldToUpdate = _.cloneDeep(field);

    const { listItems, ID } = rule;

    // @ts-expect-error TS2790
    delete rule.listItems;
    ctx.logger.verbose(
      `Adding existing visibility rule ${ID} in the ${field.ID} field to field values`,
    );

    if (!_.isArray(fieldToUpdate.visibilityRules)) {
      fieldToUpdate.visibilityRules = [];
    }
    await CIDElasticClient.getInstance(ctx).AddExistingRule({
      orgID,
      fieldID: fieldToUpdate.ID,
      listItems,
      ruleID: ID,
    });
  }

  static async delete(field: IFieldRecord, ctx) {
    await Fields.update({
      orgID: field.orgID,
      field,
      updates: { isDeleted: true },
      eventType: "delete",
      ctx,
    });
  }

  static async remove(field: IFieldRecord, ctx: IContext) {
    return Snapshots.deleteRecord(field, ctx);
  }

  static validateVisibilityFieldRule(
    field: IField,
    allFields: IFieldRecord[],
    rule: IFieldEvaluation,
  ): Error[] {
    const errors: Error[] = Fields.baseVisibilityRuleValidation(field, allFields, rule);

    // validate list items
    const { listItems } = rule;

    if (_.isArray(field.values)) {
      const invalidListItems = listItems.filter(
        // @ts-expect-error TS18048
        (listItem) => !field.values.some((value) => value.ID === listItem),
      );
      if (!_.isEmpty(invalidListItems)) {
        const firstInvalidListItem = _.first(invalidListItems);
        errors.push(new Error(`Invalid listItemName ${firstInvalidListItem}.`));
      }
    } else {
      errors.push(new Error(`Field ${field.ID} has no list items.`));
    }

    return errors;
  }

  static baseVisibilityRuleValidation(
    field: IField,
    allFields: IFieldRecord[],
    rule: IFieldEvaluation,
  ): Error[] {
    const errors: Error[] = [];

    // get only fields that can be used on visibility rule conditions
    // and remove current field
    const fieldsAvailableForRuleCondition = allFields.filter(
      ({ canBeUsedOn, property }) =>
        _.isArray(canBeUsedOn) &&
        canBeUsedOn.includes(CanBeUsedOnType.VisibilityRule) &&
        property !== field.property,
    );

    // validate rule conditions
    const { conditions } = rule;
    if (!_.isArray(conditions) || _.isEmpty(conditions)) {
      errors.push(new Error("Rule should have at least one condition."));
    }
    conditions.forEach((condition) => {
      const isInvalidProperty =
        !["hasReceipts", "receiptAffidavit.receiptAffidavitAvailable"].includes(
          condition.property,
        ) &&
        !fieldsAvailableForRuleCondition.some(
          (el) => "property" in el && el.property === condition.property,
        );
      if (isInvalidProperty) {
        errors.push(new Error(`Rule condition have invalid property: ${condition.property}.`));
      }

      const isInvalidOperator = !_.values(ConditionOperator).includes(condition.operator);
      if (isInvalidOperator) {
        errors.push(new Error(`Rule condition have invalid operator: ${condition.operator}.`));
      }
    });

    // validate rule if operator
    const operator = rule.if;

    // @ts-expect-error TS2345
    if (!_.values(LogicalOperator).includes(operator)) {
      errors.push(new Error(`Rule have invalid 'if' operator: ${operator}.`));
    }

    // validate rule actions
    // visibility rule should not have actions at all
    const { actions } = rule;
    if (!_.isNil(actions) || !_.isEmpty(actions)) {
      errors.push(new Error("Rule should not have actions."));
    }

    return errors;
  }

  static doesFieldContainRule(field: IField, ruleID: string): boolean {
    // @ts-expect-error TS18048
    return field.visibilityRules.some((item) => item.ID === ruleID);
  }

  static hasValues(field: IField): boolean {
    return field.uiType === FieldUIType.listSearch || field.uiType === FieldUIType.list;
  }

  static createFieldMappingRule(ctx: IContext, fieldProperty: string, orgID?: string) {
    const ruleBody = {
      type: RuleType.mappingConfiguration,
      evaluation: {
        conditions: [
          {
            operator: ConditionOperator.NEQ,
            property: "status",
            value: "pendingSettlement",
          },
        ],
        actions: [
          {
            andSetValuesFrom: [],
            operator: "multiSetElastic",
            setValueToField: fieldProperty,
          },
        ],
        if: LogicalOperator.All,
      },
    };
    return Policies.createRule(ctx, ruleBody, orgID);
  }

  static createListItem({
    ctx,
    orgID,
    fieldID,
    value,
    useExistingID = false,
  }: {
    ctx: IContext;
    fieldID: string;
    orgID: string;
    value: any;
    useExistingID?: boolean;
  }): IESListItem {
    const listValue: IESListItem = {
      name: value.name || value,
      description: value.description,
      createdDateTime: Time.now(),
      ID: Utils.newID(),
      fieldID,
      orgID,
      ruleIDs: [],
      isDeleted: false,
    };
    if ((ctx.user.hasRole("CR") || useExistingID) && value.ID) listValue.ID = value.ID;
    if (value.externalID) listValue.externalID = value.externalID;
    if (value.ruleIDs) listValue.ruleIDs = value.ruleIDs;
    if (value.glCodeID) listValue.glCodeID = value.glCodeID;
    if (value.category) listValue.category = value.category;
    if (value.mccs && ctx.user.hasRole("CR")) listValue.mccs = value.mccs;
    if (!_.isNil(value.isDeleted)) listValue.isDeleted = value.isDeleted; // important when importing external items (e.g. from an ERP)
    if (value.lastExpenseTimeStamp) listValue.lastExpenseTimeStamp = value.lastExpenseTimeStamp;

    return listValue;
  }

  static async evaluateExpenseFieldValues({
    expense,
    orgID,
    fields,
    ctx,
  }: {
    ctx: IContext;
    expense: IExpense;
    fields: IEvaluatedFormField[];
    orgID: string;
  }) {
    ctx.logger.verbose(`Evaluating ${expense.ID} expense field values...`);
    const params: ISearchListItemParams[] = [];
    const fieldsWithValue = fields.filter(
      ({ uiType, property, isUserDefined, referenceID, ID, visibilityRuleIDs }) => {
        const isAllowed =
          [FieldUIType.list, FieldUIType.listSearch].includes(uiType) &&
          (isUserDefined || property === "expenseTypeID" || property === "purpose");
        const hasAValue = !_.isNil(_.get(expense, property));
        const isValid = isAllowed && hasAValue;
        if (isValid) {
          params.push({
            fieldID: referenceID || ID,
            listItems: [_.get(expense, property)],
            ruleIDs: visibilityRuleIDs?.length ? visibilityRuleIDs : undefined,
          });
        }
        return isValid;
      },
    );

    if (fieldsWithValue.length === 0) return;

    const listItemsResponse = await CIDElasticClient.getInstance(ctx).GetListItemsBySearchParams({
      orgID,
      params,
      showDeleted: true,
      showHiddenUnderRules: false,
    });
    ctx.logger.verbose(`Were found ${listItemsResponse.length} items`);
    const listItemsMap = _.keyBy(listItemsResponse, "fieldID");
    const fieldsToCheckByID: IEvaluatedFormField[] = [];

    fieldsWithValue.forEach((field) => {
      // Allow any purpose, even not from the list to be set on expense
      if (field.property === "purpose") return;
      const fieldProperty = field.isUserDefined ? "name" : "ID";
      const listItemName = _.get(
        listItemsMap,
        [field.referenceID || field.ID, fieldProperty],
        null,
      );

      if (!listItemName && field.isUserDefined) fieldsToCheckByID.push(field);

      // Field values are merged into single list in query to Elastic and not unique,
      // so we need to do client side search for specific value
      const name = _.get(expense, field.property);
      field.isFieldValueValid = _.isEqual(listItemName, name);
    });

    // This works as a fallback when querying by name does not result in a match.
    // This happens when list items are renamed. That update is not retroactive,
    // so we need to be able to handle querying by ID in those instances.
    if (fieldsToCheckByID.length > 0) {
      const retryParams: ISearchListItemParams[] = fieldsToCheckByID.map(
        ({ referenceID, ID, property, visibilityRuleIDs }) => {
          const [, fieldPath] = property.split(".");
          const customFieldValueID = expense.customFieldsValueIDs?.[fieldPath ?? ""];

          return {
            fieldID: referenceID || ID,
            listItems: [_.get(expense, property) && customFieldValueID ? customFieldValueID : ""],
            ruleIDs: visibilityRuleIDs?.length ? visibilityRuleIDs : undefined,
          };
        },
      );

      const retryListItems = await CIDElasticClient.getInstance(ctx).GetListItemsBySearchParams({
        orgID,
        params: retryParams,
        showDeleted: true,
        showHiddenUnderRules: false,
      });

      const retryListItemsMap = _.keyBy(retryListItems, "fieldID");

      fieldsToCheckByID.forEach((field) => {
        const listItemName = _.get(retryListItemsMap, [field.referenceID || field.ID, "ID"], null);

        const name = _.get(expense, `customFieldsValueIDs.${field.property.split(".")[1]}`);
        field.isFieldValueValid = _.isEqual(listItemName, name);
      });
    }
  }

  static async evaluateDefaultValueOfFields(orgID: string, fields: IEvaluatedFormField[], ctx) {
    ctx.logger.verbose("Evaluating default value...");
    const params = [];
    const fieldsWithDefaultValue = fields.filter(({ uiType, defaultValue, property }) => {
      return (
        [FieldUIType.list, FieldUIType.listSearch].includes(uiType) &&
        !_.isNil(defaultValue) &&
        property !== "fields.forex.originatingCurrency.name" &&
        property !== "fields.travel.travelerID"
      );
    });
    if (!fieldsWithDefaultValue.length) {
      ctx.logger.verbose("Can not find fields with default values");
      return;
    }
    fieldsWithDefaultValue.forEach(({ referenceID, ID, defaultValue, visibilityRuleIDs }) => {
      const param: ISearchListItemParams = {
        listItems: [defaultValue],
        fieldID: referenceID || ID,
      };
      if (visibilityRuleIDs?.length) {
        param.ruleIDs = visibilityRuleIDs;
      }

      // @ts-expect-error TS2345
      params.push(param);
    });
    const listItemsResponse = await CIDElasticClient.getInstance(ctx).GetListItemsBySearchParams({
      orgID,
      params,
      showDeleted: false,
    });
    const listItemsMap = _.keyBy(listItemsResponse, "fieldID");
    fieldsWithDefaultValue.forEach((field) => {
      const defaultValue = _.get(listItemsMap, [field.referenceID || field.ID, "name"], null);

      ctx.logger.verbose(
        `Default value of ${field.ID} field is ${field.defaultValue} before evaluate`,
      );
      field.defaultValue = defaultValue;
      ctx.logger.verbose(
        `Default value of ${field.ID} field is ${field.defaultValue} after evaluate`,
      );
    });
  }

  static async getExternalFieldValues(ctx: IContext, fieldProperty: string, showdeleted = true) {
    const mapFieldToServicesConfig = {
      costCenterID: {
        service: Service.CostCenters,
        properties: ["ID", "name", "archived", "spenders"],
      },
      userID: {
        service: Service.Users,
        properties: ["ID", "firstName", "lastName", "archived"],
      },
    };

    if (mapFieldToServicesConfig[fieldProperty]) {
      ctx.logger.verbose(
        `Getting values from the ${mapFieldToServicesConfig[fieldProperty].service} service...`,
      );
      const data = await extract(
        mapFieldToServicesConfig[fieldProperty].service,
        mapFieldToServicesConfig[fieldProperty].properties,
        ctx.user.orgID,
        null,
        ctx,
      );

      if (fieldProperty.includes("userID")) {
        const userData = data.map((item) => ({
          ID: item.ID,
          name: `${item.firstName} ${item.lastName}`,
        }));
        ctx.logger.verbose(
          `The data was received from the ${mapFieldToServicesConfig[fieldProperty].service} service.`,
        );
        ctx.logger.verbose(
          `The data was received from the ${mapFieldToServicesConfig[fieldProperty].service} service.`,
          { userData },
        );
        return userData;
      }

      if (fieldProperty.includes("costCenterID") && !showdeleted) {
        return data.filter((item) => !item.archived);
      }
      ctx.logger.verbose(
        `The data was received from the ${mapFieldToServicesConfig[fieldProperty].service} service.`,
      );
      ctx.logger.verbose(
        `The data was received from the ${mapFieldToServicesConfig[fieldProperty].service} service.`,
        { data },
      );
      return data;
    }

    if (fieldProperty && fieldProperty.includes("glCode")) {
      const data = await GeneralLedger.get(ctx).then(({ items }) =>
        _.isArray(items) ? items.map(({ ID, name }) => ({ ID, name })) : [],
      );
      ctx.logger.verbose("The GL data was received from the Events table.", { data });
      return data;
    }

    if (fieldProperty && fieldProperty.includes("forex.originatingCurrency.name")) {
      // @ts-expect-error TS18048
      const items = ctx.params.ForeignCurrencyClient.getAllCurrenciesList();
      return items.map(({ ID, code, symbol }) => ({ ID, name: code, symbol }));
    }

    return null;
  }

  static async searchListItems({
    orgID,
    searchParams,
    showDeleted,
    ctx,
    ignoreCase,
  }: {
    ctx: IContext;
    orgID: string;
    searchParams: ISearchListItemParams[];
    showDeleted: boolean;
    ignoreCase?: boolean;
  }) {
    let result: IListItem[] = [];
    const externalFields: ISearchListItemParams[] = [];
    const internalFields: ISearchListItemParams[] = [];
    searchParams.forEach((param) => {
      // @ts-expect-error TS2345
      if (Fields.isExternalField(param.property)) {
        externalFields.push(param);
      } else {
        internalFields.push(param);
      }
    });
    if (externalFields.length && orgID !== standardItemsOrgID) {
      for (const field of externalFields) {
        // @ts-expect-error TS2345
        const externalData = await Fields.getExternalFieldValues(ctx, field.property);
        if (externalData?.length) {
          externalData.forEach((item) => {
            if (
              // @ts-expect-error TS18048
              field.listItems.includes(item.ID) ||
              // @ts-expect-error TS18048
              field.listItems.includes(item.name) ||
              // @ts-expect-error TS18048
              (ignoreCase && field.listItems.includes(item.name.toLowerCase())) ||
              // @ts-expect-error TS18048
              field.listItems.includes(`${item.firstName} ${item.lastName}`)
            ) {
              result.push({
                ...item,
                fieldID: field.fieldID,
              });
            }
          });
        }
      }
    }
    if (internalFields.length) {
      const listItemsResponse = await CIDElasticClient.getInstance(ctx).GetListItemsBySearchParams({
        orgID,
        params: internalFields,
        showDeleted,
        showHiddenUnderRules: true,
      });
      if (listItemsResponse?.length) {
        result = [...result, ...listItemsResponse];
      }
    }

    ctx.logger.verbose(`Were found ${result.length} list items`);
    return result;
  }

  static async getListItemsFileURI(
    ctx: IContext,
    fileName: string,
    contentType: string,
  ): Promise<any> {
    const bucket = getBucketName(ctx);
    return {
      fileID: fileName,

      // @ts-expect-error TS18048
      URI: await ctx.params.s3UtilsV2.getSignedUrl(
        bucket,
        "putObject",
        `list-field/${fileName}`,
        contentType,
      ),
    };
  }

  static async validateListItemsFile(
    ctx: IContext,
    key: string,
    externalBucket?: string,
  ): Promise<string[]> {
    const bucket = externalBucket || getBucketName(ctx);

    // @ts-expect-error TS18048
    const fileData = await ctx.params.s3UtilsV2.readFile(bucket, key);

    if (!fileData?.Body || Buffer.byteLength(fileData.Body as Buffer) === 0) {
      ctx.logger.warn("File is empty ", { fileData });
      throw ApiResponse.invalidRequest("File is empty");
    }

    // @ts-expect-error TS2345
    const encoding = detect(fileData.Body);

    if (_.isNil(encoding) || encoding === "windows-1252") {
      ctx.logger.warn("Invalid file format");
      throw ApiResponse.invalidRequest("Invalid file format");
    }
    const parseData: string[][] = await ImportUtils.getParsedData(ctx, fileData);

    if (!parseData?.length) {
      ctx.logger.warn("File is empty ", { fileData });
      throw ApiResponse.invalidRequest("File is empty");
    }

    // @ts-expect-error TS2532
    if (parseData[0].length > 1 && parseData[0].some((item) => /Set:[\s]*/i.test(item))) {
      ctx.logger.warn("Mapping rules csv format detected");
      throw ApiResponse.invalidRequest(
        "Mapping rules csv format detected - please correct the errors and re-import the corrected file",
      );
    }
    ctx.logger.verbose(
      "Verify field list items: items length before validation:",
      parseData?.length,
    );
    const set = parseData.reduce(
      (acc, rowData: string[]) => {
        const preparedValue = this.formatForExport(this.prepareListItemName(rowData[0] ?? ""));
        const preparedValueInLowerCase = preparedValue.toLowerCase();

        if (!acc.forChecking.has(preparedValueInLowerCase)) {
          acc.value.add(preparedValue);
          acc.forChecking.add(preparedValueInLowerCase);
        }
        return acc;
      },
      {
        forChecking: new Set<string>(),
        value: new Set<string>(),
      },
    );
    return [...set.value];
  }

  static async updateListItemFileData(ctx: IContext, fileName: string, externalBucket?: string) {
    const bucket = getBucketName(ctx);
    try {
      const correctArray = await Fields.validateListItemsFile(
        ctx,
        externalBucket ? fileName : `list-field/${fileName}`,
        externalBucket,
      );
      ctx.logger.verbose(
        "Verify list items: items length after validation: ",
        correctArray?.length,
      );
      ctx.logger.verbose("Updated array after validation", { correctArray });
      const bufferForS3 = Buffer.from(correctArray.join("\r\n"));
      if (!externalBucket) {
        // @ts-expect-error TS18048
        await ctx.params.s3UtilsV2.writeFile(bucket, `list-field/${fileName}`, bufferForS3);
      }
      return correctArray;
    } catch (err) {
      // @ts-expect-error TS18048
      await ctx.params.s3UtilsV2.deleteFile(bucket, `list-field/${fileName}`);
      ctx.logger.warn("Error update file with list items", { error: err });
      throw err;
    }
  }

  // Legacy import - single column, without header row
  static async importListItems({
    ctx,
    orgID,
    fieldID,
    fileName,
    isDeactivate,
    externalBucket,
    shouldExtractExternalIDFromValue,
  }: {
    ctx: IContext;
    fieldID: string;
    fileName: string;
    isDeactivate: boolean;
    orgID: string;
    shouldExtractExternalIDFromValue: boolean;
    externalBucket?: string;
  }): Promise<IListItemCount> {
    try {
      const esClient = CIDElasticClient.getInstance(ctx);

      const { activeItems, inactiveItems } = await esClient.getAllListItemNamesByFieldID({
        orgID,
        fieldID,
        showDeleted: true,
        returnInLowerCase: true,
        returnInRecordType: false,
      });
      const activeItemsSet = new Set(activeItems);
      const inactiveItemsSet = new Set(inactiveItems);

      const bucket = externalBucket || getBucketName(ctx);

      // @ts-expect-error TS18048
      const fileData = await ctx.params.s3UtilsV2.readFile(
        bucket,
        externalBucket ? fileName : `list-field/${fileName}`,
      );

      const parseData: string[][] = await ImportUtils.getParsedData(ctx, fileData);

      const listItemsFromFile: string[] = _.uniq(
        // @ts-expect-error TS18048
        _.map(parseData, _.head.bind(this)).map((item) => item.trim()),
      );
      ctx.logger.verbose(`Found ${listItemsFromFile.length} rows in file ${fileName} to import`);
      const itemsToAdd: string[] = [];
      const duplicatedItems: string[] = [];
      const itemsToActivate: string[] = [];
      listItemsFromFile.forEach((record) => {
        const item = record.trim();
        if (!item) return;
        if (activeItemsSet.has(item.toLowerCase())) {
          duplicatedItems.push(item);
        } else if (inactiveItemsSet.has(item.toLowerCase())) {
          itemsToActivate.push(item);
        } else {
          itemsToAdd.push(item);
        }
      });

      if (_.isEmpty(itemsToActivate)) {
        ctx.logger.verbose(`No items to activate in field ${fieldID}`);
      } else {
        const activateResult = await forEachBatch(itemsToActivate, (items) =>
          esClient.UpdateListItemsStatusByNames({
            fieldID,
            names: items,
            queryStatus: true,
            newStatus: false,
          }),
        );
        await esClient.handleRefresh();
        ctx.logger.verbose(
          `Activated ${itemsToActivate.length} in ${activateResult.length} request`,
        );
      }

      let deactivateItemsCount = 0;
      if (isDeactivate) {
        duplicatedItems.forEach((item) => activeItemsSet.delete(item.toLowerCase()));
        const itemsToDeactivate = [...activeItemsSet];
        deactivateItemsCount = itemsToDeactivate.length;
        const deactivateResult = await forEachBatch(itemsToDeactivate, (items) =>
          esClient.UpdateListItemsStatusByNames({
            fieldID,
            names: items,
            queryStatus: false,
            newStatus: true,
          }),
        );
        await esClient.handleRefresh();
        ctx.logger.verbose(
          `Deactivated ${itemsToDeactivate.length} in ${deactivateResult.length} request`,
        );
      } else {
        ctx.logger.verbose(
          `No items to deactivate in field ${fieldID} - deactivate parameter is ${isDeactivate}`,
        );
      }

      if (_.isEmpty(itemsToAdd)) {
        ctx.logger.verbose(`No items to create in field ${fieldID}`);
      } else {
        let listItemsToAdd = itemsToAdd.map((item) =>
          Fields.createListItem({ ctx, orgID, fieldID, value: item }),
        );
        if (shouldExtractExternalIDFromValue) {
          listItemsToAdd = applyExternalIDFromValue(ctx, listItemsToAdd);
        }
        //
        const createResult = await forEachBatch(listItemsToAdd, (items) =>
          esClient.PostListItems({ orgID, items, fieldID, refresh: false }),
        );
        await esClient.handleRefresh();

        ctx.logger.verbose(`Created ${itemsToAdd.length} in ${createResult.length} request`);
      }

      return {
        totalCount: itemsToAdd.length,
        deactivateItemsCount,
        activateItemCount: itemsToActivate.length,
      };
    } catch (err) {
      ctx.logger.warn("Error list items from S3 file", { error: err });
      throw err;
    }
  }

  // Legacy export - single column, without header row
  static async exportListItems({ ctx, orgID, fieldID }: ExportListItemsInput): Promise<string> {
    try {
      // getting all list items from ES
      const { activeItems, inactiveItems } = await CIDElasticClient.getInstance(
        ctx,
      ).getAllListItemNamesByFieldID({
        orgID,
        fieldID,
        showDeleted: false,
        returnInLowerCase: false,
        returnInRecordType: false,
      });

      const existingItems = [...activeItems, ...inactiveItems];
      ctx.logger.verbose(`Were found ${existingItems.length} list items for export`);
      const formattedItems = existingItems.map(Fields.formatForExport);
      return formattedItems.join("\n");
    } catch (err) {
      ctx.logger.warn("Error export list items", { error: err });
      throw err;
    }
  }

  static formatForExport = (value: string) => `"${value.replace(/["]/g, '""')}"`;

  private static leadingNewlineCharactersRegexp = /^(((\s*)(\n)+)|((\s*)(\r\n)+))/gm;
  private static trailingNewlineCharactersRegexp = /(((\n)+(\s*))|((\r\n)+(\s*)))$/gm;

  static prepareListItemsNames(items: IListItemChanges[]): IListItemChanges[];
  static prepareListItemsNames(items: IListItem[]): IListItem[];
  static prepareListItemsNames(items: any[]): any[] {
    items.forEach((item) => (item.name = this.prepareListItemName(item.name)));
    return items.filter((item) => item.name);
  }

  static prepareListItemName(value: string): string {
    // trim the name of received list item
    const leadingNewlineCharacters = value.match(this.leadingNewlineCharactersRegexp);
    const trailingNewlineCharacters = value.match(this.trailingNewlineCharactersRegexp);
    let returnValue = value.trim();
    // save leading and trailing newline characters if they were there before trim
    if (!_.isEmpty(leadingNewlineCharacters)) {
      // @ts-expect-error TS18047
      returnValue = `${leadingNewlineCharacters[0]}${returnValue}`;
    }
    if (!_.isEmpty(trailingNewlineCharacters)) {
      // @ts-expect-error TS18047
      returnValue = `${returnValue}${trailingNewlineCharacters[0]}`;
    }
    return returnValue;
  }

  static async createFieldForCurrentOrg(
    ctx: IContext,
    orgID: string,
    field: IFieldRecord,
  ): Promise<IFieldRecord> {
    const draftField = _.cloneDeep(field);

    draftField.creatorID = ctx.user.ID;
    draftField.orgID = orgID;
    draftField.createdDateTime = Time.now();

    await Snapshots.writeEventAndSnapshot({
      orgID: draftField.orgID,
      entityType: "field",
      eventType: "create",
      item: draftField,
      // @ts-expect-error TS2345
      snapshot: null,
      ctx,
    });

    return draftField;
  }

  static getUserIDsFromRules(rules: IFieldEvaluation[]) {
    return rules.reduce((acc, rule) => {
      rule?.conditions?.forEach((cond) => {
        if (cond?.property === "userID") {
          const condValue = parseIfJSON(cond?.value);
          if (_.isArray(condValue) && condValue?.length) {
            condValue?.forEach((value) => {
              acc.add(value);
            });
          } else {
            acc.add(condValue as string);
          }
        }
      });
      return acc;
    }, new Set<string>());
  }

  static updateRulesWithUsersData(rules: IFieldEvaluation[], usersMap): IFieldEvaluation[] {
    return rules.reduce((acc, rule) => {
      const conditions = [];
      rule?.conditions?.forEach((cond) => {
        if (cond.property === "userID") {
          const condValue = parseIfJSON(cond?.value);
          cond.value =
            _.isArray(condValue) && condValue?.length
              ? condValue?.map((item) => usersMap[item])
              : usersMap[condValue as string];
        }

        // @ts-expect-error TS2345
        conditions.push(cond);
      });

      // @ts-expect-error TS2345
      acc.push({ ...rule, conditions });
      return acc;
    }, []);
  }

  static async injectUsersForFieldVisibilityRules(
    ctx: IContext,
    field: IFieldRecord,
    orgID: string,
  ): Promise<IFieldRecord> {
    const cloneField: IFieldRecord = _.cloneDeep(field);

    // @ts-expect-error TS2345
    const usersIDs = this.getUserIDsFromRules(cloneField?.visibilityRules);
    const users: Partial<IUser>[] = await Users.getBatchUsers_private(ctx, {
      userIDs: [...usersIDs],
      orgID,
      properties: ["ID", "firstName", "lastName"],
      includeArchived: true,
    });
    const usersMap = users.reduce((acc, item) => {
      // @ts-expect-error TS2538
      acc[item.ID] = { ID: item.ID, name: `${item.firstName} ${item.lastName}` };
      return acc;
    }, {});
    const updatedVisibilityRules = this.updateRulesWithUsersData(
      // @ts-expect-error TS2345
      cloneField?.visibilityRules,
      usersMap,
    );
    return { ...field, visibilityRules: updatedVisibilityRules };
  }

  static async injectUsersForRules(
    ctx: IContext,
    rule: IFieldEvaluation,
    orgID: string,
  ): Promise<IFieldEvaluation> {
    const cloneRule: IFieldEvaluation = _.cloneDeep(rule);
    const usersIDs = this.getUserIDsFromRules([cloneRule]);
    const users: Partial<IUser>[] = await Users.getBatchUsers_private(ctx, {
      userIDs: [...usersIDs],
      orgID,
      properties: ["ID", "firstName", "lastName"],
      includeArchived: true,
    });
    const usersMap = users.reduce((acc, item) => {
      // @ts-expect-error TS2538
      acc[item.ID] = { ID: item.ID, name: `${item.firstName} ${item.lastName}` };
      return acc;
    }, {});
    const updatedVisibilityRules = this.updateRulesWithUsersData([cloneRule], usersMap);

    // @ts-expect-error TS2322
    return updatedVisibilityRules[0];
  }

  static async getNewVisibilityFieldsListAndUpdate({
    ctx,
    existingList,
    fieldToUpdate,
    orgID,
    toAddList,
  }: {
    ctx: IContext;
    existingList: string[];
    fieldToUpdate: IFieldRecord;
    orgID: string;
    toAddList: string[];
  }): Promise<void> {
    const newList = [...new Set([...existingList, ...toAddList])];
    const shouldUpdate = existingList < newList;

    if (shouldUpdate) {
      return await Fields.update({
        orgID,
        field: fieldToUpdate,
        updates: { visibilityRuleFields: newList },
        eventType: "update",
        ctx,
      });
    }
    return;
  }
}
