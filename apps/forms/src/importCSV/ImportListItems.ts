import fs from "fs";
import os from "os";
import path from "path";
import { PassThrough } from "stream";
import { detect } from "chardet";
import _ from "lodash";

import { startCSVImportToCSVErrorFilePipeline } from "@core/import-csv";
import { ApiResponse } from "@core/service";

import { CIDElasticClient, type IESListItem } from "../Elastic";
import { Fields } from "../Fields";
import { ImportVisibilityRules } from "../importVisibilityRules";
import { applyExternalIDFromValue, forEachBatch, getBucketName } from "../utils";
import type {
  ExportListItemsInput,
  ExportListItemsResult,
  ImportCSV,
  ImportListItemsInput,
  ImportListItemsResult,
  ListItemRecord,
  VerifyImportFileInput,
} from "./Types";
import { Utils as ImportUtils } from "./Utils";

class ImportListItems implements ImportCSV {
  private static requiredColumns = ["listitem"];
  private static allSingularListItemColumns = ["listitem"];

  async verifyFile({
    ctx,
    fileName,
    externalBucket,
    isListItemDescriptionEnabled,
  }: VerifyImportFileInput): Promise<void> {
    const bucket: string = externalBucket || getBucketName(ctx);

    try {
      // @ts-expect-error TS18048
      const file = await ctx.params.s3UtilsV2.readFile(
        bucket,
        externalBucket ? fileName : `list-field/${fileName}`,
      );
      const importVisibilityRules = new ImportVisibilityRules(ctx, [
        ...ImportListItems.allSingularListItemColumns,
        ...(isListItemDescriptionEnabled ? ["description"] : []),
      ]);

      // @ts-expect-error TS2345
      if (!file?.Body?.length) {
        ctx.logger.warn("File is empty");
        throw ApiResponse.invalidRequest("File is empty");
      }

      // @ts-expect-error TS2345
      const encoding = detect(file.Body);
      if (_.isNil(encoding) || encoding === "windows-1252") {
        ctx.logger.warn("Invalid file format");
        throw ApiResponse.invalidRequest("Invalid file format");
      }

      const parseData: string[][] = await ImportUtils.getParsedData(ctx, file, { to: 1 });

      const headers = parseData[0]?.map((h) => h.toLowerCase());

      // @ts-expect-error TS18048
      if (headers.some((item) => /Set:[\s]*/i.test(item))) {
        ctx.logger.warn("Mapping rules csv format detected");
        throw ApiResponse.invalidRequest(
          "Mapping rules csv format detected - please correct the errors and re-import the corrected file",
        );
      }

      // @ts-expect-error TS2345
      let missingColumns = ImportListItems.missingRequiredColumns(headers);

      // @ts-expect-error TS2345
      const missingVisibilityRuleColumns = importVisibilityRules.getMissingRequiredColumns(headers);
      missingColumns = [...missingColumns, ...missingVisibilityRuleColumns];

      if (missingColumns.length) {
        ctx.logger.warn("File misses required columns: ", { missingColumns });
        throw ApiResponse.invalidRequest(
          `File misses required columns: ${missingColumns.join(", ")}`,
        );
      }

      // @ts-expect-error TS2345
      let duplicateColumns = ImportListItems.findDuplicateColumns(headers);

      // @ts-expect-error TS2345
      const duplicateVisibilityRulesColumns = importVisibilityRules.findDuplicateColumns(headers);
      duplicateColumns = [...duplicateColumns, ...duplicateVisibilityRulesColumns];

      if (duplicateColumns.length) {
        ctx.logger.warn("File contains duplicate columns: ", { duplicateColumns });
        throw ApiResponse.invalidRequest(
          `File contains duplicate columns: ${duplicateColumns.join(", ")}`,
        );
      }

      // @ts-expect-error TS2345
      await importVisibilityRules.checkVisibilityRulesColumns(ctx, ctx.user.orgID, headers);
    } catch (e) {
      // @ts-expect-error TS2339
      if (e?.code?.startsWith("CSV")) {
        ctx.logger.error("Invalid verify file format", { error: e });

        // @ts-expect-error TS2339
        throw ApiResponse.invalidRequest(`Invalid item format at line ${e.lines}`);
      }
      ctx.logger.warn("Error verify file with list items", { error: e });
      throw e;
    }
  }

  async importItems({
    ctx,
    orgID,
    field,
    fileName,
    isDeactivate,
    includesVisibilityRules,
    externalBucket,
    isDeactivateRules,
    isListItemDescriptionEnabled,
    shouldExtractExternalIDFromValue,
  }: ImportListItemsInput): Promise<ImportListItemsResult> {
    const bucket: string = externalBucket || getBucketName(ctx);
    const fieldID = field.ID;

    // @ts-expect-error TS2345
    const tmpPath = path.join(os.tmpdir(), fileName.split("/").at(-1));
    try {
      const esClient = CIDElasticClient.getInstance(ctx);
      const key = `list-field/${fileName}`;

      const { activeItems: mapActiveItems, inactiveItems: mapInactiveItems } =
        await esClient.getAllListItemNamesByFieldID({
          orgID,
          fieldID,
          showDeleted: true,
          returnInLowerCase: true,
          filter_path: ["took", "hits.total.value", "hits.hits._source"],
          returnInRecordType: true,
        });

      // @ts-expect-error TS18048
      const file = await ctx.params.s3UtilsV2.readFile(bucket, externalBucket ? fileName : key);
      // @ts-expect-error TS2345
      fs.writeFileSync(tmpPath, file.Body, { flag: "w" });

      let itemsToCreate: IESListItem[] = [];
      let itemsToUpdate: IESListItem[] = [];

      let vrErrorCount = 0;
      let liErrorCount = 0;

      const setForChecking: Set<string> = new Set<string>();
      const importVisibilityRules = new ImportVisibilityRules(
        ctx,
        [
          ...ImportListItems.allSingularListItemColumns,
          ...(isListItemDescriptionEnabled ? ["description"] : []),
        ],
        field.visibilityRules,
      );
      const errorStreamFile = new PassThrough({ highWaterMark: 16 * 1024 * 1024 });
      const errorLongNameFile = new PassThrough({ highWaterMark: 16 * 1024 * 1024 });
      ctx.logger.verbose("Start importing list items from: ", { fieldID });

      const processor = async (record: ListItemRecord) => {
        const { listitem, description } = record;
        if (!listitem) {
          return null;
        }
        if (importVisibilityRules) {
          await importVisibilityRules.updateSearchParams(ctx, orgID, record);
        }

        const preparedValue = Fields.prepareListItemName(listitem);
        const preparedValueInLowerCase = preparedValue.trim().toLowerCase();
        const preparedDescription = description?.trim();

        if (preparedValue.length > 255) {
          liErrorCount++;
          return ["'listitem' value is exceeding the limit of 255 characters"];
        }

        if (setForChecking.has(preparedValueInLowerCase)) return null;
        setForChecking.add(preparedValueInLowerCase);

        if (mapActiveItems[preparedValueInLowerCase]) {
          if (
            importVisibilityRules ||
            (preparedDescription !== undefined &&
              preparedDescription !== (mapActiveItems[preparedValueInLowerCase]!.description ?? ""))
          ) {
            itemsToUpdate.push({
              ...mapActiveItems[preparedValueInLowerCase]!,
              description: preparedDescription,
            });
          }
          delete mapActiveItems[preparedValueInLowerCase];
        } else if (mapInactiveItems[preparedValueInLowerCase]) {
          itemsToUpdate.push({
            ...mapInactiveItems[preparedValueInLowerCase]!,
            isDeleted: false,
            ...(preparedDescription === undefined ? {} : { description: preparedDescription }),
          });
        } else if (!mapActiveItems[preparedValueInLowerCase]) {
          const value =
            preparedDescription === undefined
              ? preparedValue
              : { name: preparedValue, description: preparedDescription };
          itemsToCreate.push(Fields.createListItem({ ctx, orgID, fieldID, value }));
        }

        return null;
      };
      let additionalReadingParams = {};
      try {
        const fileStream = fs.createReadStream(tmpPath);

        // @ts-expect-error TS2345
        await startCSVImportToCSVErrorFilePipeline(fileStream, errorLongNameFile, processor, {
          transformHeaders: (headers) =>
            [...headers, "errors"].map((header) => header.toLowerCase()),
        });
      } catch (e) {
        ctx.logger.error("Error reading file: ", { error: e });

        // @ts-expect-error TS2339
        if (e?.code === "CSV_NON_TRIMABLE_CHAR_AFTER_CLOSING_QUOTE") {
          ctx.logger.warn("Retry to read file with different escaping");
          const fileStream = fs.createReadStream(tmpPath);
          additionalReadingParams = { escape: "\\" };
          await startCSVImportToCSVErrorFilePipeline(
            fileStream,
            errorLongNameFile,

            // @ts-expect-error TS2345
            processor,
            {
              transformHeaders: (headers) =>
                [...headers, "errors"].map((header) => header.toLowerCase()),
            },
            additionalReadingParams,
          );
          ctx.logger.warn("The escape character has changed");
        } else {
          throw e;
        }
      }

      if (includesVisibilityRules) {
        const mapItemsToCreate = _.keyBy(itemsToCreate, function (item) {
          return item.name.trim().toLowerCase();
        });
        const mapItemsToUpdate = _.keyBy(itemsToUpdate, function (item) {
          return item.name.trim().toLowerCase();
        });
        const fileStream = fs.createReadStream(tmpPath);

        let prevListItem = "";
        ctx.logger.verbose("Start importing visibility rules...");
        await startCSVImportToCSVErrorFilePipeline(
          fileStream,
          errorStreamFile,

          // @ts-expect-error TS2345
          async (record: ListItemRecord) => {
            if (!record.listitem) {
              return ["'listitem' value is missing."];
            }
            const errors = await importVisibilityRules.checkVisibilityRulesRecord(
              ctx,
              orgID,
              record,
            );
            if (errors.length) {
              vrErrorCount++;
              return errors;
            }

            const preparedValue = Fields.prepareListItemName(record.listitem)
              ?.toLowerCase()
              ?.trim();
            const item = mapItemsToUpdate[preparedValue] || mapItemsToCreate[preparedValue];

            if (item) {
              importVisibilityRules.generateVisibilityRule({
                record,
                listItemID: item.ID,
                // @ts-expect-error TS18048
                existingRuleIDs: item.ruleIDs,
                isConsecutiveRows: prevListItem === preparedValue,
                willDeactivateRules: isDeactivateRules,
              });
              prevListItem = preparedValue;
            }

            return null;
          },
          {
            transformHeaders: (headers) =>
              [...headers, "errors"].map((header) => header.toLowerCase()),
          },
          additionalReadingParams,
        );
        itemsToCreate = Object.values(mapItemsToCreate);
        itemsToUpdate = Object.values(mapItemsToUpdate);
        ctx.logger.verbose("Finish importing visibility rules...");
      }

      if (_.isEmpty(itemsToUpdate)) {
        ctx.logger.verbose(`No items to update in field ${fieldID}`);
      } else {
        if (shouldExtractExternalIDFromValue) {
          itemsToUpdate = applyExternalIDFromValue(ctx, itemsToUpdate);
        }
        const activeResult = await forEachBatch(
          itemsToUpdate,
          (items) => esClient.PostListItems({ orgID, items, fieldID, refresh: false }),
          10000,
        );
        await esClient.handleRefresh();
        ctx.logger.verbose(`Updated ${itemsToUpdate.length} in ${activeResult.length} request`);
      }

      let deactivateItemsCount = 0;
      if (isDeactivate) {
        const itemsToDeactivate = Object.keys(mapActiveItems);
        deactivateItemsCount = itemsToDeactivate.length;
        const deactivateResult = await forEachBatch(
          itemsToDeactivate,
          (items) =>
            esClient.UpdateListItemsStatusByNames({
              fieldID,
              names: items,
              queryStatus: false,
              newStatus: true,
              refresh: false,
            }),
          10000,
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

      if (_.isEmpty(itemsToCreate)) {
        ctx.logger.verbose(`No items to create in field ${fieldID}`);
      } else {
        if (shouldExtractExternalIDFromValue) {
          itemsToCreate = applyExternalIDFromValue(ctx, itemsToCreate);
        }
        const createResult = await forEachBatch(
          itemsToCreate,
          (items) => esClient.PostListItems({ orgID, items, fieldID, refresh: false }),
          10000,
        );
        await esClient.handleRefresh();
        ctx.logger.verbose(`Created ${itemsToCreate.length} in ${createResult.length} request`);
      }

      if (includesVisibilityRules) {
        await importVisibilityRules.bulkCreateVisibilityRules(ctx, orgID, fieldID);
        if (isDeactivateRules) {
          await importVisibilityRules.deactivateVisibilityRules(ctx, orgID, field);
        }
      }

      if (vrErrorCount + liErrorCount > 0) {
        ctx.logger.verbose(
          `There are ${vrErrorCount + liErrorCount} lines in the file with errors.`,
        );
        let errorBuffer = Buffer.alloc(0);

        if (liErrorCount) {
          for await (const chunk of errorLongNameFile) {
            errorBuffer = Buffer.concat([errorBuffer, chunk]);
          }
        }

        if (vrErrorCount) {
          for await (const chunk of errorStreamFile) {
            errorBuffer = Buffer.concat([errorBuffer, chunk]);
          }
        }

        const errorFilePath = `${key.replace(".csv", "")}.error.csv`;

        // @ts-expect-error TS18048
        await ctx.params.s3UtilsV2.writeFile(bucket, errorFilePath, errorBuffer);

        // @ts-expect-error TS18048
        const downloadURI = await ctx.params.s3UtilsV2.getSignedUrl(
          bucket,
          "getObject",
          errorFilePath,
        );
        ctx.logger.verbose("Finish importing list items from: ", fieldID);
        return {
          totalCount: itemsToCreate.length,
          deactivateItemsCount,
          activateItemCount: itemsToUpdate.length,
          downloadURI,
        };
      }

      ctx.logger.verbose("Finish importing list items from: ", fieldID);
      return {
        totalCount: itemsToCreate.length,
        deactivateItemsCount,
        activateItemCount: itemsToUpdate.length,
      };
    } catch (e) {
      // @ts-expect-error TS2339
      if (e?.code?.startsWith("CSV")) {
        ctx.logger.error("Invalid import file format", { error: e });

        // @ts-expect-error TS2339
        throw ApiResponse.invalidRequest(`Invalid item format at line ${e.lines}`);
      }
      ctx.logger.warn("Error list items from S3 file", { error: e });
      throw e;
    } finally {
      fs.unlinkSync(tmpPath);
    }
  }

  async exportItems({
    ctx,
    orgID,
    fieldID,
    includesVisibilityRules,
    isListItemDescriptionEnabled,
  }: ExportListItemsInput): Promise<ExportListItemsResult> {
    const result: string[][] = [];
    try {
      const headers = ["listItem"];

      if (isListItemDescriptionEnabled) headers.push("description");
      if (includesVisibilityRules) headers.push("ruleIDs");
      result.push(headers);

      // getting all list items from ES
      const { activeItems, inactiveItems } = await CIDElasticClient.getInstance(
        ctx,
      ).getAllListItemNamesByFieldID({
        orgID,
        fieldID,
        showDeleted: false,
        returnInLowerCase: false,
        filter_path: ["took", "hits.total.value", "hits.hits._source"],
        returnInRecordType: true,
      });
      [...Object.values(activeItems), ...Object.values(inactiveItems)].forEach((item) => {
        result.push(
          ...(item.ruleIDs?.length ? item.ruleIDs : [""]).map((ruleID) => [
            item.name,
            ...(isListItemDescriptionEnabled ? [item.description || ""] : []),
            ...(includesVisibilityRules ? [ruleID] : []),
          ]),
        );
      });
      return { result, headers };
    } catch (err) {
      ctx.logger.warn("Error export list items", { error: err });
      throw err;
    }
  }

  private static missingRequiredColumns(headers: string[]): string[] {
    return this.requiredColumns.filter((col) => !headers.includes(col));
  }

  private static findDuplicateColumns(headers: string[]): string[] {
    return this.allSingularListItemColumns.filter(
      (col) => headers.filter((header) => header === col).length > 1,
    );
  }
}

export default ImportListItems;
