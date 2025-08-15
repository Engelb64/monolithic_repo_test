import { promisify } from "util";
import { detect } from "chardet";
import parse from "csv-parse";
import { decode, encode } from "iconv-lite";
import _ from "lodash";

import { CanBeUsedOnType, Forms, type IField } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import { ApiResponse } from "@core/service";

import type { IESRuleListItem } from "./Elastic";
import { MappingRuleItems } from "./MappingRuleItems";
import { MappingRuleItemsAdapter } from "./MappingRuleItemsAdapter";
import { Rules, type IPolicyRuleRecord, type IRuleListItemView } from "./rules";
import {
  AMOUNT_ACTION_OPTIONS,
  SpecialValues,
  type ImportErrors,
  type ListItem,
  type ListItems,
} from "./Types";
import { Utils as PoliciesUtils } from "./utils";

type FieldValue = {
  ID: string;
  archived: boolean;
  fieldID: string;
  fieldProperty: string;
  isDeleted: boolean;
  name: string;
};

const parser = promisify(parse);
export const INTERNAL_VERIFY = "internal_verify";

export class ImportCSV {
  static getBucketName(ctx) {
    const DBEnv = ctx.env.toLowerCase();
    return `cid-${DBEnv}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f`;
  }

  static async getMappingRuleItemsFileURI(
    ctx: IContext,
    fileName: string,
    contentType: string,
  ): Promise<any> {
    const bucket = ImportCSV.getBucketName(ctx);
    return {
      fileID: fileName,
      // @ts-expect-error TS18048
      URI: await ctx.params.s3UtilsV2.getSignedUrl(
        bucket,
        "putObject",
        `mapping-rules/${fileName}`,
        contentType,
      ),
    };
  }

  static validateMappingSetValue(setValue: string, rowIndex: number, errors: ImportErrors) {
    if (["null", "", "*", SpecialValues.AnyValue, SpecialValues.Blank].includes(setValue.trim())) {
      const message = "Mapping field value not provided";
      this.addError(errors, message, rowIndex);
      return message;
    }
  }

  static async createErrorFile({
    ctx,
    errors,
    data,
    headers,
    fileKey,
    bucket,
  }: {
    ctx: IContext;
    data: string[][];
    errors: ImportErrors;
    headers: string[];
    bucket?: string;
    fileKey?: string;
  }) {
    headers.push("error");
    const errFileData = [headers];
    for (const [index, item] of data.entries()) {
      if (errors[index]) {
        for (const err of errors[index]!) {
          const newItem = _.cloneDeep(item);
          newItem.push(err);
          errFileData.push(newItem);
        }
      } else {
        const newItem = _.cloneDeep(item);
        newItem.push("no error");
        errFileData.push(newItem);
      }
    }
    const downloadURI = await ImportCSV.writeFile({
      ctx,
      path: `${fileKey}.errored-rows.csv`,
      data: errFileData,
      showFileUrl: true,
      bucketName: bucket,
    });
    if (downloadURI) {
      const invalidRequestData = {
        errorMessage: {
          message: "The file contains invalid data. Please correct the data and try again.",
          downloadURI,
        },
      };
      ctx.logger.error("Validation: Incorrect file data: Return downloadURI for error file", {
        invalidRequestData,
      });
      return invalidRequestData;
    }
  }

  static async getParsedData(ctx: IContext, fileData: any, additionalParams: any = {}) {
    const { retryCount, ...rest } = additionalParams;
    try {
      // @ts-expect-error TS2554
      return await parser(encode(decode(fileData.Body, "utf8", { stripBOM: true }), "utf8"), {
        trim: true,
        relax: true,
        relax_column_count: true,
        delimiter: ",",
        skip_empty_lines: true,
        ...rest,
      });
    } catch (e) {
      ctx.logger.error("Failed parsing file", { error: e });

      // @ts-expect-error TS18046
      if (e.code === "CSV_NON_TRIMABLE_CHAR_AFTER_CLOSING_QUOTE" && !retryCount) {
        ctx.logger.warn("Retry attempt to parse file with additional params");
        return await ImportCSV.getParsedData(ctx, fileData, { escape: "\\", retryCount: 1 });
      }
      throw e;
    }
  }

  static async validateMappingRuleItemsFile({
    ctx,
    key,
    fieldPropertyToSet,
    bucketName,
  }: {
    ctx: IContext;
    fieldPropertyToSet: string;
    key: string;
    bucketName?: string;
  }) {
    const { orgID } = ctx.user;
    const bucket = bucketName || ImportCSV.getBucketName(ctx);
    // @ts-expect-error TS18048
    const fileData = await ctx.params.s3UtilsV2.readFile(bucket, key);
    ctx.logger.verbose("Complete reading an import file");
    if (!fileData?.Body || Buffer.byteLength(fileData.Body as Buffer) === 0) {
      ctx.logger.warn("File is empty");
      throw ApiResponse.invalidRequest("File is empty", true);
    }

    // @ts-expect-error TS2345
    const encoding = detect(fileData.Body);

    if (_.isNil(encoding) || encoding === "windows-1252") {
      ctx.logger.warn("Invalid file format");
      throw ApiResponse.invalidRequest("Invalid file format", true);
    }

    const parseData: string[][] = await ImportCSV.getParsedData(ctx, fileData);

    const [headerRow] = parseData;
    ctx.logger.verbose("Complete parsing data");
    if (!parseData?.length) {
      ctx.logger.warn("File is empty");
      throw ApiResponse.invalidRequest("File is empty", true);
    }
    if (parseData?.length === 1) {
      ctx.logger.warn("File does not contain rules");
      throw ApiResponse.invalidRequest("File does not contain rules", true);
    }
    // @ts-expect-error TS18048
    if (headerRow.length !== _.uniq(headerRow).length) {
      ctx.logger.warn("Fields in the file are duplicated");
      throw ApiResponse.invalidRequest("Fields in the file are duplicated", true);
    }

    ctx.logger.verbose("Field validations");
    const allExpenseFields: IField[] = await Forms.getExpenseFields(ctx, {
      insertListItems: false,
      showDeleted: true,
      orgID,
    });
    const mappingField = allExpenseFields.find((item) => item.property === fieldPropertyToSet);
    const setName = mappingField?.name;
    const isSetColumn = (columnName) => _.toLower(columnName).trim().startsWith("set:");
    let mappingFieldColIndex: number;
    let isSetFieldInFile = false;
    // @ts-expect-error TS18048
    headerRow.forEach((item, index) => {
      if (
        isSetColumn(item) &&
        _.toLower(item.replace(/Set:[\s]*/i, "").trim()) === _.toLower(setName?.trim())
      ) {
        if (isSetFieldInFile) {
          throw ApiResponse.invalidRequest("File contains duplicated field names", true);
        }
        isSetFieldInFile = true;
        mappingFieldColIndex = index;
      }
    });
    if (!isSetFieldInFile) {
      ctx.logger.warn("Set Field in the file was not found", { headerRow });
      throw ApiResponse.invalidRequest("Set Field in the file was not found", true);
    }

    const criteriaColumnIndex = _.keys(_.pickBy(headerRow, (item) => !/Set:[\s]*/i.test(item)));
    const criteriaFieldNames = new Set();
    const mapFieldNames = {};

    criteriaColumnIndex.forEach((index) => {
      // @ts-expect-error TS18048
      const columnName = _.toLower(_.trim(headerRow[index]));
      const expenseFields = allExpenseFields.filter(
        (f) => _.toLower(_.trim(f.name)) === columnName,
      );
      if (expenseFields.length === 0) {
        ctx.logger.warn(
          "File contains Invalid Field Name that cannot be matched to an existing field",
          { columnName },
        );
        throw ApiResponse.invalidRequest(
          "File contains Invalid Field Name that cannot be matched to an existing field",
          true,
        );
      }
      let validFields = expenseFields.filter((f) => !f?.useMultiSetMap);

      if (validFields.length === 0) {
        ctx.logger.warn("File contains mapped field that cannot be applied to mapping rules", {
          columnName,
        });
        throw ApiResponse.invalidRequest(
          "File contains a mapped field that cannot be applied to mapping rules",
          true,
        );
      }
      validFields = validFields.filter((f) => !f?.isDeleted);
      if (validFields.length === 0) {
        ctx.logger.warn("File contains a field that is deleted", { columnName });
        throw ApiResponse.invalidRequest("File contains a field that is deleted", true);
      }
      validFields = validFields.filter((f) =>
        f?.canBeUsedOn?.includes(CanBeUsedOnType.MappingConfiguration),
      );
      if (validFields.length === 0) {
        ctx.logger.warn("File contains a field that cannot be applied to rules", { columnName });
        throw ApiResponse.invalidRequest(
          "File contains a field that cannot be applied to rules",
          true,
        );
      }
      if (validFields.length > 1) {
        ctx.logger.warn(`Were found ${validFields.length} fields by ${columnName} name`);
        throw ApiResponse.invalidRequest(
          `Were found ${validFields.length} fields by ${columnName} name`,
          true,
        );
      }
      if (criteriaFieldNames.has(columnName)) {
        ctx.logger.warn("Duplicated field names", { columnName });
        throw ApiResponse.invalidRequest("File contains duplicated field names", true);
      } else {
        criteriaFieldNames.add(columnName);
      }
      _.set(mapFieldNames, [columnName], validFields[0]);
    });

    const getCorrectRuleItemsToAdd = parseData.map((item) =>
      _.pullAt(item, [...criteriaColumnIndex, mappingFieldColIndex] as any),
    );
    // @ts-expect-error TS2532
    getCorrectRuleItemsToAdd[0] = getCorrectRuleItemsToAdd[0].map((name) => {
      if (isSetColumn(name)) {
        // @ts-expect-error TS18048
        return mappingField.property;
      }
      return _.get(mapFieldNames, [_.toLower(name), "property"]);
    });
    ctx.logger.verbose("Complete field validations");
    const uniqData = [];
    const mapHash = new Set();
    getCorrectRuleItemsToAdd.forEach((item) => {
      const hash = item.join("||");
      if (mapHash.has(hash)) return;
      mapHash.add(hash);
      // @ts-expect-error TS2345
      uniqData.push(item);
    });
    return uniqData;
  }

  static async checkMappingRuleItems({
    ctx,
    fileName,
    fieldPropertyToSet,
    bucketName,
  }: {
    ctx: IContext;
    fieldPropertyToSet: string;
    fileName: string;
    bucketName?: string;
  }) {
    const bucket = bucketName || ImportCSV.getBucketName(ctx);
    let key = `mapping-rules/${fileName}`;
    let isSFTP = false;

    if (fileName?.includes("/")) {
      key = fileName;
      isSFTP = true;
    }

    try {
      const ruleItems = await ImportCSV.validateMappingRuleItemsFile({
        ctx,
        key,
        fieldPropertyToSet,
        bucketName: bucket,
      });
      ctx.logger.verbose(`Got updated ${ruleItems.length} rule items after validation`);
      ctx.logger.verbose("Import mapping rules: Updated array after validation", { ruleItems });
      const ext = PoliciesUtils.getExtension(key);
      const verifyKey = PoliciesUtils.formatString(
        key.replace(`.${ext}`, `-${INTERNAL_VERIFY}.${ext}`),
      );
      await ImportCSV.writeFile({
        ctx,
        path: verifyKey,
        data: ruleItems,
        showFileUrl: false,
        bucketName: bucket,
      });
      return ruleItems;
    } catch (err) {
      // @ts-expect-error TS2339
      if (!_.has(err?.body, "errorMessage")) {
        ctx.logger.warn(`delete invalid file ${fileName}`);
        // @ts-expect-error TS18048
        !isSFTP && (await ctx.params.s3UtilsV2.deleteFile(bucket, key));
      }
      ctx.logger.warn("Error update file with list items", { err });
      throw err;
    }
  }

  static async writeFile({
    ctx,
    path,
    data,
    showFileUrl,
    bucketName,
  }: {
    ctx: IContext;
    data: string[][];
    path: string;
    bucketName?: string;
    showFileUrl?: boolean;
  }): Promise<void | string> {
    const bucket = bucketName || ImportCSV.getBucketName(ctx);
    const bufferForS3 = data
      .map((row) => row.map((item) => `"${item.replace(/"/g, '""')}"`).join())
      .join("\r\n");
    // @ts-expect-error TS18048
    await ctx.params.s3UtilsV2.writeFile(bucket, path, bufferForS3);
    if (showFileUrl) {
      // @ts-expect-error TS18048
      return ctx.params.s3UtilsV2.getSignedUrl(bucket, "getObject", path);
    }
  }

  static async importRuleMappingItems({
    ctx,
    orgID,
    rule,
    fileName,
    isDeactivate,
    bucketName,
  }: {
    ctx: IContext;
    fileName: string;
    isDeactivate: boolean;
    orgID: string;
    rule: IPolicyRuleRecord;
    bucketName?: string;
  }) {
    const bucket = bucketName || ImportCSV.getBucketName(ctx);
    let fileKey = `mapping-rules/${fileName}`;

    if (fileName?.includes("/")) {
      fileKey = fileName;
    }

    try {
      const ext = PoliciesUtils.getExtension(fileKey);
      const verifyFileKey = PoliciesUtils.formatString(
        fileKey.replace(`.${ext}`, `-${INTERNAL_VERIFY}.${ext}`),
      );
      // @ts-expect-error TS18048
      const fileData = await ctx.params.s3UtilsV2.readFile(bucket, verifyFileKey);
      const parseData: string[][] = await ImportCSV.getParsedData(ctx, fileData);
      // @ts-expect-error TS2532
      const criteriaFieldProperties = parseData[0].slice(0, -1);
      // Validate values
      const { mapOfUsedValues, err } = await ImportCSV.getMapOfUsedValues({
        ctx,
        orgID,
        rows: parseData,
        fileKey,
        bucket,
      });
      const oldCriteriaFields = [...MappingRuleItems.getCriteriaFields(rule)];
      await ImportCSV.checkAndUpdateCriteriaFields({
        ctx,
        orgID,
        criteriaFieldProperties,
        existingRule: rule,
      });
      const hasCriteriaFieldsChanged = oldCriteriaFields.some(
        (f) => !criteriaFieldProperties.includes(f),
      );

      if (isDeactivate || hasCriteriaFieldsChanged) {
        const mapNewRuleItems = ImportCSV.getMapNewRuleItemsToHash({
          ctx,
          data: parseData,
          mapOfUsedValues,
          existingRule: rule,
          oldCriteriaField: null,
          skipIds: err.skipIds,
        });
        const newRuleItems = Object.values(mapNewRuleItems).flat();
        ctx.logger.verbose(`Need to create ${newRuleItems.length} rule items`);
        // @ts-expect-error TS18048
        await ctx.params.ElasticClient.hardDeleteRuleItems(rule.ID);
        await PoliciesUtils.forEachBatch(newRuleItems, (items) =>
          // @ts-expect-error TS18048
          ctx.params.ElasticClient.fillInRuleColumn(rule.ID, items, false),
        );
        // @ts-expect-error TS18048
        await ctx.params.ElasticClient.handleRefreshMappingRules();
      } else {
        const mapNewRuleItems = ImportCSV.getMapNewRuleItemsToHash({
          ctx,
          data: parseData,
          mapOfUsedValues,
          existingRule: rule,
          oldCriteriaField: oldCriteriaFields,
          skipIds: err.skipIds,
        });
        const { rulesToCreate, rulesToUpdate, rulesToDelete } =
          await ImportCSV.addAndUpdateRuleItems({
            ctx,
            orgID,
            rule,
            mapHashToNewRuleItems: mapNewRuleItems,
            oldCriteriaFields,
          });
        ctx.logger.verbose("Rules to add, update, split: ", {
          add: rulesToCreate?.length,
          update: rulesToUpdate?.length,
          split: rulesToDelete?.length,
        });
        await PoliciesUtils.forEachBatch(rulesToCreate, (items) =>
          // @ts-expect-error TS18048
          ctx.params.ElasticClient.fillInRuleColumn(rule.ID, items, false),
        );
        await PoliciesUtils.forEachBatch(rulesToDelete, (itemIDs) =>
          // @ts-expect-error TS18048
          ctx.params.ElasticClient.deleteRuleItems(rule.ID, itemIDs, false),
        );
        await PoliciesUtils.forEachBatch(rulesToUpdate, (items) =>
          // @ts-expect-error TS18048
          ctx.params.ElasticClient.updateRuleItems(rule.ID, items, false),
        );
        // @ts-expect-error TS18048
        await ctx.params.ElasticClient.handleRefreshMappingRules();
        await MappingRuleItems.validateRuleItems(rule.ID, ctx);
      }

      if (!_.isEmpty(err.resultErr)) {
        throw ApiResponse.invalidRequest(err.resultErr, true);
      }
    } catch (err) {
      ctx.logger.warn("Error list items from S3 file", { err });
      throw err;
    }
  }

  static getSplittedRuleItems(ctx: IContext, ruleItem, criteriaFields: string[]) {
    const conditions = PoliciesUtils.cartesian(
      criteriaFields.map((field) => {
        if (ruleItem.conditions[field] === null) {
          return [null];
        }
        return ruleItem.conditions[field];
      }),
    );

    return conditions.map((cond) => {
      const ruleConditions = {};
      criteriaFields.forEach((field, index) => {
        ruleConditions[field] = [cond[index]];
      });

      return {
        ...ruleItem,
        conditions: ruleConditions,
        hashes: MappingRuleItems.generateRuleItemHashes(ruleConditions, criteriaFields, ctx),
        ID: Utils.newID(),
      };
    });
  }

  static async addAndUpdateRuleItems({
    ctx,
    rule,
    mapHashToNewRuleItems,
    oldCriteriaFields,
  }: {
    ctx: IContext;
    mapHashToNewRuleItems: Record<string, IESRuleListItem[]>;
    oldCriteriaFields: string[];
    orgID: string;
    rule: IPolicyRuleRecord;
  }) {
    const targetField = _.get(rule, ["evaluation", "actions", "0", "setValueToField"]);
    const criteriaFields = MappingRuleItems.getCriteriaFields(rule);
    const mapHashToUpdateRuleItems = {};
    const needToDeleteRuleItems = {};
    // @ts-expect-error TS18048
    const existingRuleItemsOld = await ctx.params.ElasticClient.searchRuleItemsByHash(
      rule.ID,
      Object.keys(mapHashToNewRuleItems),
    );
    const existingRuleItems = existingRuleItemsOld.map((ruleItemOld) =>
      MappingRuleItemsAdapter.convertModelToView(ruleItemOld),
    );
    existingRuleItems.forEach((existingRuleItem) => {
      existingRuleItem.hashes.forEach((hash) => {
        const newRuleItem =
          // @ts-expect-error TS2532
          mapHashToNewRuleItems[hash] && mapHashToNewRuleItems[hash].splice(0, 1)[0];
        if (newRuleItem) {
          const oldSetValue = _.get(existingRuleItem, ["set", targetField]);
          const newSetValue = _.get(newRuleItem, ["set", "value"], "");
          if (oldSetValue !== newSetValue || hash !== newRuleItem.hashes[0]) {
            // Need to update set value
            if (
              criteriaFields.some(
                (cf) =>
                  existingRuleItem.conditions[cf] && existingRuleItem.conditions[cf].length > 1,
              )
            ) {
              // Need to split rule items
              if (!needToDeleteRuleItems[existingRuleItem.ID]) {
                ctx.logger.verbose(`Need to split rule items ${existingRuleItem.ID}`);
                _.set(needToDeleteRuleItems, existingRuleItem.ID, null);
                // Get map old hashes to rule item
                ImportCSV.getSplittedRuleItems(ctx, existingRuleItem, criteriaFields).forEach(
                  (splittedRuleItem) => {
                    const [oldHash] = MappingRuleItems.generateRuleItemHashes(
                      splittedRuleItem.conditions,
                      oldCriteriaFields,
                      ctx,
                    );
                    // @ts-expect-error TS2538
                    if (!mapHashToNewRuleItems[oldHash]) {
                      ctx.logger.verbose(
                        `Need to create a new rule item after splitting ${existingRuleItem.ID}`,
                        { splittedRuleItem },
                      );
                      // @ts-expect-error TS2538
                      mapHashToNewRuleItems[oldHash] = [
                        MappingRuleItemsAdapter.convertViewToModel(splittedRuleItem, rule),
                      ];
                    }
                  },
                );
              }
            } else {
              // just need to update set value or conditions without splitting rule items
              const [newHash] = newRuleItem.hashes;
              // @ts-expect-error TS2538
              mapHashToUpdateRuleItems[newHash] = {
                ID: existingRuleItem.ID,
              };
              if (oldSetValue !== newSetValue) {
                ctx.logger.verbose(
                  `Need to update set value in rule item with ID: ${existingRuleItem.ID}`,
                );
                // @ts-expect-error TS2538
                mapHashToUpdateRuleItems[newHash].set = {
                  value: newSetValue,
                  property: targetField,
                };
              }
              if (hash !== newRuleItem.hashes[0]) {
                // @ts-expect-error TS2538
                mapHashToUpdateRuleItems[newHash].hashes = newRuleItem.hashes;
                // @ts-expect-error TS2538
                mapHashToUpdateRuleItems[newHash].conditions = newRuleItem.conditions;
                ctx.logger.verbose(
                  `Need to update conditions in rule item with ID: ${existingRuleItem.ID}`,
                );
              }
            }
          }
        }
      });
    });
    return {
      rulesToCreate: Object.values(mapHashToNewRuleItems).flat(),
      rulesToUpdate: Object.values(mapHashToUpdateRuleItems),
      rulesToDelete: Object.keys(needToDeleteRuleItems),
    };
  }

  static getMapNewRuleItemsToHash({
    ctx,
    data,
    mapOfUsedValues,
    existingRule,
    oldCriteriaField,
    skipIds,
  }: {
    ctx: IContext;
    data: string[][];
    existingRule: IPolicyRuleRecord;
    mapOfUsedValues: object;
    oldCriteriaField?: string[] | null;
    skipIds?: number[];
  }): Record<string, IESRuleListItem[]> {
    const mapRuleItems: Record<string, IESRuleListItem[]> = {};
    const [fieldProperties, ...rows] = data;
    const criteriaFields = MappingRuleItems.getCriteriaFields(existingRule);
    ctx.logger.verbose(`Preparing ${rows.length} rule items from an import file`);
    rows.forEach((dataItem, dataIndex) => {
      let needSkipRow = false;

      if (skipIds && skipIds.includes(dataIndex)) {
        ctx.logger.verbose("Error row will be skipped", { dataItem });
        needSkipRow = true;
        return;
      }

      let ruleItem: IRuleListItemView = {
        conditions: {},
        set: {},
        ID: Utils.newID(),
        hashes: [],
        orgID: ctx.user.orgID,
        ruleID: existingRule.ID,
      };
      // @ts-expect-error TS18048
      fieldProperties.forEach((field, index) => {
        const itemVal = dataItem[index]?.toLowerCase().trim() || "";

        if (
          // @ts-expect-error TS18048
          index === fieldProperties.length - 1 &&
          ["", "*", SpecialValues.AnyValue, SpecialValues.Blank].includes(itemVal)
        ) {
          ctx.logger.verbose(`${index} row will be skipped`);
          needSkipRow = true;
          return;
        }
        if (field === "amount") {
          const opt = AMOUNT_ACTION_OPTIONS.find(
            // @ts-expect-error TS2532
            (item) => item.name?.toLowerCase().trim() === dataItem[index].toLowerCase().trim(),
          );
          if (opt) {
            opt.ID.split(",").forEach((operator) => {
              _.set(ruleItem, ["conditions", `amount_${operator}`], 0);
            });
            return;
          }
        }
        // @ts-expect-error TS2769
        const value = _.get(mapOfUsedValues, [field, dataItem[index]], null);
        switch (itemVal) {
          case "[blank]":
            _.set(ruleItem, ["conditions", field], null);
            break;
          case "[any value]":
          case "":
          case "*":
            break;
          default:
            // @ts-expect-error TS18048
            if (index === fieldProperties.length - 1) {
              _.set(ruleItem, ["set", field], value);
              break;
            }
            _.set(ruleItem, ["conditions", field], [value]);
            break;
        }
      });
      if (needSkipRow) return;
      ruleItem = MappingRuleItems.updateMultiSetRuleItem(
        ctx,
        ruleItem as any,
        // @ts-expect-error TS18048
        fieldProperties.slice(0, -1),
      );
      ruleItem.hashes = MappingRuleItems.generateRuleItemHashes(
        ruleItem.conditions,
        criteriaFields,
        ctx,
      );
      const esRuleItem = MappingRuleItemsAdapter.convertViewToModel(ruleItem, existingRule);
      if (oldCriteriaField?.length) {
        const key = MappingRuleItems.generateRuleItemHashes(
          ruleItem.conditions,
          oldCriteriaField,
          ctx,
        );
        // @ts-expect-error TS2538
        if (!mapRuleItems[key[0]]) {
          // @ts-expect-error TS2538
          mapRuleItems[key[0]] = [];
        }
        // @ts-expect-error TS2538
        mapRuleItems[key[0]].push(esRuleItem);
      } else {
        // @ts-expect-error TS2538
        mapRuleItems[ruleItem.hashes[0]] = [esRuleItem];
      }
    });
    return mapRuleItems;
  }

  static async checkAndUpdateCriteriaFields({
    ctx,
    orgID,
    criteriaFieldProperties,
    existingRule,
  }: {
    criteriaFieldProperties: string[];
    ctx: IContext;
    existingRule;
    orgID: string;
  }) {
    ctx.logger.verbose(
      `Checking and updating criteria fields ${criteriaFieldProperties.join(",")}...`,
    );
    if (!existingRule?.evaluation?.actions) {
      throw ApiResponse.invalidParameter("ruleID");
    }
    const multiSetRuleAction = existingRule.evaluation.actions.find(
      (action) => "multiSetElastic" === action.operator,
    );
    if (!multiSetRuleAction) {
      throw ApiResponse.invalidParameter("ruleID");
    }
    ctx.logger.verbose("Existing rule has multiSetElastic action");
    const criteriaFieldsOfExistingRule = multiSetRuleAction.andSetValuesFrom;
    if (_.isEqual(criteriaFieldsOfExistingRule, criteriaFieldProperties)) {
      ctx.logger.verbose("Criteria fields are not needed to update");
    } else {
      ctx.logger.verbose("Need to update list of criteria fields");
      const updates = {
        evaluation: {
          ...existingRule.evaluation,
          actions: [
            {
              ...existingRule.evaluation.actions[0],
              andSetValuesFrom: criteriaFieldProperties,
            },
          ],
        },
      };
      await Rules.update({
        ctx,
        orgID,
        rule: existingRule,
        updates,
      });
      existingRule.evaluation = updates.evaluation;
      //Update existing rule conditions
      const conditionsForDelete = _.difference(
        criteriaFieldsOfExistingRule,
        criteriaFieldProperties,
      );
      if (!_.isEmpty(conditionsForDelete))
        await MappingRuleItems.deleteRuleItemsConditions(existingRule.ID, conditionsForDelete, ctx);
    }
  }

  static fillImportErrors({
    listItems,
    data,
    headers,
    errFileHeaders,
    errMessage,
  }: {
    data: string[][];
    errFileHeaders: string[];
    errMessage: string;
    headers: string[];
    listItems: ListItems;
  }): ImportErrors {
    const errors = {};
    for (const property in listItems) {
      // @ts-expect-error TS2532
      listItems[property].values.forEach((value) => {
        const searchIndex = headers.findIndex((header) =>
          _.isEqual(header.toLowerCase(), property?.toLowerCase()),
        );
        if (searchIndex > -1) {
          const indexes = _.keys(
            _.pickBy(data, (item) =>
              // @ts-expect-error TS2532
              _.isEqual(item[searchIndex].toLowerCase(), value.name.toLowerCase()),
            ),
          );

          if (indexes.length) {
            indexes.forEach((index) => {
              const message = `${errFileHeaders[searchIndex]} ${errMessage}`;
              this.addError(errors, message, index);
            });
          }
        }
      });
    }

    return errors;
  }

  static addError(errors, errMsg, rowIndex) {
    errors[rowIndex] ??= [];
    errors[rowIndex].push(errMsg);
  }

  static mergeErrors(errors, newErrors) {
    _.mergeWith(errors, newErrors, (objValue, srcValue) => {
      if (_.isArray(objValue)) {
        return [...objValue, ...srcValue];
      }
    });
  }

  static async getMapOfUsedValues({
    ctx,
    orgID,
    rows,
    fileKey,
    bucket,
  }: {
    ctx: IContext;
    orgID: string;
    rows: string[][];
    bucket?: string;
    fileKey?: string;
  }) {
    ctx.logger.verbose("Getting map of used values...");
    const errors = {};
    const mapOfUsedValues = {};
    const [headers, ...data] = rows;
    const targetFieldProperty = headers?.at(-1);
    if (!targetFieldProperty) {
      const err = { resultErr: undefined, skipIds: [] };
      return { mapOfUsedValues, err };
    }
    const mapSearchParamsToField = {};
    const mapCriteriaValuesToRowNumber = {};
    data.forEach((dataItem, indexItem) => {
      const criteriaFieldValues = [];
      let setValue;
      // @ts-expect-error TS18048
      headers.forEach((field, index) => {
        if (targetFieldProperty === field) {
          // @ts-expect-error TS2345
          if (this.validateMappingSetValue(dataItem[index], indexItem, errors)) return;
          setValue = _.trim(dataItem[index]);
        } else {
          // @ts-expect-error TS2322
          criteriaFieldValues[index] = dataItem[index];
        }
        if (
          [SpecialValues.AnyValue, SpecialValues.Blank, "*"].includes(
            dataItem[index] as SpecialValues,
          )
        )
          return;
        if (field === "amount") {
          if (
            AMOUNT_ACTION_OPTIONS.every(
              // @ts-expect-error TS2532
              (op) => op.name.toLowerCase() !== dataItem[index].toLowerCase(),
            ) ||
            dataItem[index] === ""
          ) {
            ctx.logger.warn(`Amount column contains invalid value ${dataItem[index]}`);
            this.addError(errors, "Amount column contains invalid value", indexItem);
          }
          return;
        }
        // @ts-expect-error TS2345
        if (dataItem[index] === "" || _.has(mapOfUsedValues[field], dataItem[index])) {
          return;
        }
        // @ts-expect-error TS2769
        _.setWith(mapOfUsedValues, [field, dataItem[index]], null, Object);
        if (!mapSearchParamsToField[field]) {
          mapSearchParamsToField[field] = {
            property: field,
            listItems: [],
          };
        }
        // @ts-expect-error TS2532
        mapSearchParamsToField[field].listItems.push(dataItem[index].trim().toLowerCase());
      });
      if (!_.isNil(setValue)) {
        const key = criteriaFieldValues.join("|");
        if (!_.has(mapCriteriaValuesToRowNumber, key)) {
          _.set(mapCriteriaValuesToRowNumber, [key], []);
        }
        mapCriteriaValuesToRowNumber[key].push(indexItem);
      }
    });
    for (const rowIndexes of Object.values<number[]>(mapCriteriaValuesToRowNumber)) {
      if (rowIndexes.length > 1) {
        rowIndexes
          .slice(0, -1)
          .forEach((rowIndex) =>
            this.addError(errors, "Set Value overwritten by duplicate rule", rowIndex),
          );
      }
    }
    const orgFields: IField[] = await Forms.getExpenseFields(ctx, {
      insertListItems: false,
      showDeleted: true,
    });
    // @ts-expect-error TS18048
    const errFileHeaders = headers.map((header) => {
      const resultName = _.isEqual(header.toLowerCase(), targetFieldProperty?.toLowerCase())
        ? "Set: "
        : "";
      const item = orgFields.find((field) =>
        _.isEqual(field?.property?.toLowerCase(), header?.toLowerCase()),
      );
      return item ? resultName + item.name : resultName;
    });
    const searchParams: any[] = Object.values(mapSearchParamsToField);
    // Replace IDs with names
    const listItems: FieldValue[] = [];
    let listItemsRequests = [];
    if (searchParams.length) {
      // @ts-expect-error TS2322
      listItemsRequests = searchParams.map(async (searchItem) => {
        return PoliciesUtils.forEachBatch(
          searchItem.listItems,
          async (items) => {
            const itemRes = await Forms.searchListItems(ctx, {
              searchParams: [
                {
                  property: searchItem.property,
                  listItems: items,
                },
              ],
              showDeleted: true,
              orgID,
              ignoreCase: true,
            });
            // @ts-expect-error TS2345
            listItems.push(...itemRes);
          },
          10000,
        );
      });
    }
    await Promise.all(listItemsRequests);

    // in case of duplicate items we need to find one active to use it
    const listItemsMap = listItems.reduce<Record<string, FieldValue[]>>((acc, currentItem) => {
      const nameKey = currentItem.name.trim().toLowerCase().split(" ").join("_");
      const key = `${currentItem.fieldProperty}_${nameKey}`;

      const existingItems = acc[key] || [];
      acc[key] = [...existingItems, currentItem];

      return acc;
    }, {});
    const listItemsForUse: FieldValue[] = [];
    for (const itemsArray of Object.values(listItemsMap)) {
      if (itemsArray.length === 1) {
        listItemsForUse.push(...itemsArray);
      } else {
        const activeItems = itemsArray.filter((i) => !i.archived);
        if (activeItems.length === 1) {
          listItemsForUse.push(...activeItems);
        } else {
          listItemsForUse.push(...itemsArray);
        }
      }
    }

    ctx.logger.verbose(`Were found ${listItems.length} list items for usage`);
    ctx.logger.verbose(`Were found ${listItems.length} list items for usage`, listItemsForUse);
    const duplicatedListItems = MappingRuleItems.getDuplicatedListItems(listItemsForUse);
    ctx.logger.verbose("Duplicated list items were defined");
    if (!_.isEmpty(duplicatedListItems)) {
      ctx.logger.warn("File contain list items values that are duplicated");
      const duplicatedErr = ImportCSV.fillImportErrors({
        listItems: duplicatedListItems,
        data,
        headers: headers?.length ? headers : [],
        errFileHeaders,
        errMessage: "values are duplicated",
      });
      this.mergeErrors(errors, duplicatedErr);
    }
    const mapExistingListItems = _.groupBy(listItemsForUse, "fieldProperty");
    let nonExistentListItems: Record<string, ListItem> = {};
    const mapFields = _.fromPairs(headers as any);
    MappingRuleItems.fillMapFieldsByListItems({
      ctx,
      mapExistingFieldsByProperty: mapFields,
      mapExistingListItems,
      haveNotExistListItems: nonExistentListItems,
      mapFields: mapOfUsedValues,
    });
    // @ts-expect-error TS18048
    const criteriaFields = headers.slice(0, -1);
    const invalidCriteriaFieldValued = criteriaFields.filter((field) =>
      _.has(nonExistentListItems, field),
    );

    if (!_.isEmpty(nonExistentListItems) && invalidCriteriaFieldValued.length) {
      ctx.logger.warn("File contain list items that are not exist");
      const nonExistentCriteriaListItems = _.omit(nonExistentListItems, [targetFieldProperty]);
      const nonExistentErr = ImportCSV.fillImportErrors({
        listItems: nonExistentCriteriaListItems,
        data,
        headers: headers?.length ? headers : [],
        errFileHeaders,
        errMessage: "value not found",
      });
      this.mergeErrors(errors, nonExistentErr);
    }

    // Create list items of mapping field
    if (!_.isEmpty(nonExistentListItems) && nonExistentListItems[targetFieldProperty]) {
      ctx.logger.verbose(`Need to save list items for ${targetFieldProperty} field`);
      const targetField = orgFields.find((orgField) => orgField.property === targetFieldProperty);
      if (!targetField) {
        ctx.logger.error(`${targetFieldProperty} field cannot be found`);
        throw ApiResponse.invalidRequest(`${targetFieldProperty} field cannot be found`);
      }
      const listItemGroup = nonExistentListItems?.[targetFieldProperty];

      if (listItemGroup && Array.isArray(listItemGroup.values)) {
        const uniqueNames = new Set<string>();
        listItemGroup.values = listItemGroup.values.filter((item) => {
          const normalized = item.name?.trim().toLowerCase();
          if (!normalized || uniqueNames.has(normalized)) {
            return false;
          }
          uniqueNames.add(normalized);
          return true;
        });
      }
      const itemsByChunk = Utils.arrayToChunks(
        nonExistentListItems[targetFieldProperty]?.values ?? [],
        1000,
      );
      const changes = { appliedChanges: [], notAppliedChanges: [] };
      for (const items of itemsByChunk) {
        const chunkChanges = await Forms.createListItems(ctx, {
          fieldID: targetField.ID,
          values: items,
        });
        if (chunkChanges.appliedChanges?.length) {
          // @ts-expect-error TS2322
          changes.appliedChanges = [...changes.appliedChanges, ...chunkChanges.appliedChanges];
        }
        if (chunkChanges.notAppliedChanges?.length) {
          // @ts-expect-error TS2322
          changes.notAppliedChanges = [
            ...changes.notAppliedChanges,
            ...chunkChanges.notAppliedChanges,
          ];
        }
      }
      if (changes) {
        if (changes.notAppliedChanges?.length) {
          ctx.logger.error("Cannot apply changes for field", {
            notAppliedChanges: changes.notAppliedChanges,
            targetField: targetField.ID,
          });
          throw ApiResponse.invalidRequest(`Cannot create new list items for ${targetField.name}`);
        }
        if (changes.appliedChanges?.length) {
          const mappedExistingListItems = { [targetFieldProperty]: changes.appliedChanges };
          nonExistentListItems = {};
          MappingRuleItems.fillMapFieldsByListItems({
            ctx,
            mapExistingFieldsByProperty: mapFields,
            mapExistingListItems: mappedExistingListItems,
            haveNotExistListItems: nonExistentListItems,
            mapFields: mapOfUsedValues,
          });
          if (!_.isEmpty(nonExistentListItems)) {
            ctx.logger.verbose("Were found list items that are not exist", nonExistentListItems);
            ctx.logger.error("Were found list items that are not exist");
            const nonExistentErr = ImportCSV.fillImportErrors({
              listItems: nonExistentListItems,
              data,
              headers: headers?.length ? headers : [],
              errFileHeaders,
              errMessage: "value not found",
            });
            this.mergeErrors(errors, nonExistentErr);
          }
        }
      }
    }

    let resultErr;
    if (!_.isEmpty(errors)) {
      resultErr = await ImportCSV.createErrorFile({
        ctx,
        errors,
        data,
        headers: errFileHeaders,
        fileKey,
        bucket,
      });
    }

    const skipIds = Object.keys(errors).map((key) => Number.parseInt(key));
    const err = { resultErr, skipIds };
    return { mapOfUsedValues, err };
  }
}
