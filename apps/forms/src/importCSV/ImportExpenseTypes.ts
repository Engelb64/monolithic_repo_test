import { PassThrough } from "stream";
import _ from "lodash";

import { GeneralLedger, type IGeneralLedgerAccount } from "@core/center-sdk";
import { Utils } from "@core/common";
import { createWritableToNull, startCSVImportToCSVErrorFilePipeline } from "@core/import-csv";
import { ApiResponse } from "@core/service";

import { CIDElasticClient, type IESListItem } from "../Elastic";
import { Fields } from "../Fields";
import { forEachBatch, getBucketName } from "../utils";
import type {
  ExportListItemsInput,
  ExportListItemsResult,
  ImportCSV,
  ImportListItemsInput,
  ImportListItemsResult,
  VerifyImportFileInput,
} from "./Types";

const ALL_SINGULAR_EXPENSE_TYPES_COLUMNS = [
  "expensetype",
  "accountCode",
  "accountName",
  "externalId",
];

type IExpenseTypeRecord = {
  accountcode?: string;
  accountname?: string;
  expensetype?: string;
  externalid?: string;
};

export default class ImportExpenseTypes implements ImportCSV {
  static findDuplicateColumns(record: IExpenseTypeRecord): string[] {
    return ALL_SINGULAR_EXPENSE_TYPES_COLUMNS.filter((column) =>
      Array.isArray(record[column.toLowerCase()]),
    );
  }

  static checkInvalidColumns(record: IExpenseTypeRecord): string[] {
    const columns: string[] = Object.keys(record);
    const columnsToLowerCase = new Set(
      ALL_SINGULAR_EXPENSE_TYPES_COLUMNS.map((column) => column.toLowerCase()),
    );
    return columns.filter((column) => !columnsToLowerCase.has(column.toLowerCase()));
  }

  static isHeader(record: IExpenseTypeRecord, key: string): boolean {
    // check that file has certain columns
    return Object.keys(record).includes(key);
  }

  // canCreate = 'GL' or 'ET' means that the error is not critical, we can create only one entity
  // canCreate = 'none' means that the error is critical, we can not create non GL, non ET
  // null means that there are not errors
  static checkExpenseTypeRecord(record: IExpenseTypeRecord): {
    canCreate: string;
    message: string[];
  } {
    const { expensetype, accountcode, accountname } = record;
    if (expensetype && !accountcode && this.isHeader(record, "accountcode")) {
      // @ts-expect-error TS2322
      return { canCreate: "ET", message: null };
    }
    if (!expensetype && accountname && accountcode && this.isHeader(record, "expensetype")) {
      return { canCreate: "GL", message: ["Not enough data to import Expense Type."] };
    }
    if (!expensetype && (!accountname || !accountcode)) {
      return {
        canCreate: "none",
        message: ["Not enough data to import Expense Type and GL Account."],
      };
    }

    // @ts-expect-error TS2322
    return null;
  }

  static getGLAccountDictionary(gls: IGeneralLedgerAccount[]): Record<string, string> {
    return gls.reduce((acc, gl) => {
      // @ts-expect-error TS18048
      acc[`${gl.code.toLowerCase()}|${gl.name.toLowerCase()}`] = gl.ID;
      return acc;
    }, {});
  }

  async verifyFile({ ctx, fileName }: VerifyImportFileInput): Promise<void> {
    const bucket: string = getBucketName(ctx);
    try {
      const key = `list-field/${fileName}`;

      if (!ctx.params?.s3UtilsV2) {
        throw new Error("ctx.params.s3UtilsV2 should not be empty");
      }

      const csvFileReadable = ctx.params.s3UtilsV2.readFileStream(bucket, key);
      const errorFileStream = new PassThrough({ highWaterMark: 16 * 1024 * 1024 });

      let rowCount = 0;

      ctx.logger.verbose("Verifying import file with expense types...");
      await startCSVImportToCSVErrorFilePipeline(
        // @ts-expect-error TS2345
        csvFileReadable,
        errorFileStream,

        (record) => {
          if (!rowCount) {
            const duplicateColumns = ImportExpenseTypes.findDuplicateColumns(record);
            if (duplicateColumns.length) {
              throw ApiResponse.invalidRequest(
                `File has duplicate columns which should only be one: ${duplicateColumns.join(
                  ", ",
                )}`,
              );
            }

            const invalidColumns = ImportExpenseTypes.checkInvalidColumns(record);
            if (invalidColumns.length) {
              const emptyHeaders = invalidColumns.filter((header) => _.isEmpty(header));
              if (emptyHeaders.length) {
                throw ApiResponse.invalidRequest("File contains empty headers");
              }
              throw ApiResponse.invalidRequest(
                `File contains invalid header: ${invalidColumns.join(", ")}`,
              );
            }
          }

          rowCount += 1;
          return null;
        },
        {
          transformHeaders: (headers) => headers.map((header) => header.toLowerCase()),
        },
      );
      if (!rowCount) {
        throw ApiResponse.invalidRequest("File contains no data");
      }

      // @ts-expect-error TS2322
      return null;
    } catch (err) {
      // @ts-expect-error TS18048
      await ctx.params.s3UtilsV2.deleteFile(bucket, `list-field/${fileName}`);

      // @ts-expect-error TS2339
      if (err?.code?.startsWith("CSV")) {
        ctx.logger.error("Invalid item format", { error: err });

        // @ts-expect-error TS2339
        throw ApiResponse.invalidRequest(`Invalid item format at line ${err.lines}`);
      }
      ctx.logger.error("Error during verify import file with expense types", { error: err });
      throw err;
    }
  }

  async importItems({
    ctx,
    orgID,
    field,
    fileName,
    isDeactivate,
    externalBucket,
  }: ImportListItemsInput): Promise<ImportListItemsResult> {
    const bucket: string = externalBucket || getBucketName(ctx);
    const fieldID = field.ID;
    try {
      const esClient: CIDElasticClient = CIDElasticClient.getInstance(ctx);
      const key = externalBucket ? fileName : `list-field/${fileName}`;

      if (!ctx.params?.s3UtilsV2) {
        throw new Error("ctx.params.s3UtilsV2 should not be empty");
      }

      const csvFileReadableForET = ctx.params.s3UtilsV2.readFileStream(bucket, key);
      const { items: existGLCodes } = await GeneralLedger.get(ctx);

      const glDictionary: Record<string, string> =
        ImportExpenseTypes.getGLAccountDictionary(existGLCodes);
      const newGLAccounts: IGeneralLedgerAccount[] = [];
      // { 'accountCode|accountName': reason }
      const notCreatedGLDictionary: Record<string, string> = {};

      const { activeItems: activeETs, inactiveItems: inactiveETs } =
        await esClient.getAllListItemNamesByFieldID({
          orgID,
          fieldID,
          showDeleted: true,
          returnInLowerCase: true,
          filter_path: ["took", "hits.total.value", "hits.hits._source"],
          returnInRecordType: true,
        });

      const expenseTypesSetFromFile = new Set<string>();

      const expenseTypesToCreate: IESListItem[] = [];
      const expenseTypesToUpdate: IESListItem[] = [];

      let errorRowCount = 0;
      let deactivateItemsCount = 0;
      const csvErrorStream = new PassThrough({ highWaterMark: 16 * 1024 * 1024 });

      const csvFileReadableForGL = ctx.params.s3UtilsV2.readFileStream(bucket, key);

      ctx.logger.verbose("Import GL Accounts...");
      // the first we import GL Accounts.
      await startCSVImportToCSVErrorFilePipeline(
        // @ts-expect-error TS2345
        csvFileReadableForGL,
        createWritableToNull(),
        // eslint-disable-next-line @typescript-eslint/require-await
        async (record: IExpenseTypeRecord) => {
          const error = ImportExpenseTypes.checkExpenseTypeRecord(record);
          if (!_.isEmpty(error) && error.canCreate !== "GL") {
            // if this row has error, we will skip it
            return [];
          }

          if (!ImportExpenseTypes.isHeader(record, "accountcode")) {
            // we check the file has an 'accountcode' column.
            // this may be the case when there is only one column 'expensetype' in the file.
            return [];
          }

          const { expensetype, accountname, accountcode, externalid } = record;
          // if no GL Name, inherit ET name
          const glAccountKey = `${accountcode?.toLowerCase()}|${
            // @ts-expect-error TS18048
            accountname?.toLowerCase() || expensetype.toLowerCase()
          }`;
          const isNotExistGLAccount = _.isNil(glDictionary[glAccountKey]);
          if (isNotExistGLAccount) {
            const glCodeID = Utils.newID();
            newGLAccounts.push({
              ID: glCodeID,
              code: accountcode,
              // if no GL Name, inherit ET name

              // @ts-expect-error TS2322
              name: accountname || expensetype,
              externalID: externalid,
            });
            glDictionary[glAccountKey] = glCodeID;
          }
          return [];
        },
        {
          transformHeaders: (headers) => headers.map((header) => header.toLowerCase()),
        },
      );

      // create new GL Accounts
      if (!_.isEmpty(newGLAccounts)) {
        ctx.logger.verbose("Creating General Accounts...");
        const { appliedChanges: glAppliedChanges, notAppliedChanges: glNotAppliedChanges } =
          await GeneralLedger.bulkCreate(ctx, newGLAccounts);

        glNotAppliedChanges.forEach((gl) => {
          // @ts-expect-error TS18048
          if (glDictionary[`${gl.code.toLowerCase()}|${gl.name.toLowerCase()}`]) {
            // @ts-expect-error TS18048
            delete glDictionary[`${gl.code.toLowerCase()}|${gl.name.toLowerCase()}`];
          }

          // @ts-expect-error TS18048
          notCreatedGLDictionary[`${gl.code.toLowerCase()}|${gl.name.toLowerCase()}`] = gl.reason;
        });

        ctx.logger.verbose(
          `Created ${glAppliedChanges.length} general accounts and did not create ${glNotAppliedChanges.length} general accounts`,
        );
        ctx.logger.verbose("Bulk create general accounts response: ", {
          glAppliedChanges,
          glNotAppliedChanges,
        });
      }

      ctx.logger.verbose("Import expense types...");
      // the second, we import ET
      await startCSVImportToCSVErrorFilePipeline(
        // @ts-expect-error TS2345
        csvFileReadableForET,
        csvErrorStream,
        (record: IExpenseTypeRecord) => {
          try {
            let error;
            // validation file
            const errorRecord = ImportExpenseTypes.checkExpenseTypeRecord(record);

            if (["none", "GL"].includes(errorRecord?.canCreate)) {
              errorRowCount += 1;
              return errorRecord.message;
            }

            const { expensetype, accountname, accountcode, externalid } = record;
            // skip duplicate expense types or expense type name is empty
            const preparedName = expensetype?.toLowerCase();

            // @ts-expect-error TS2345
            if (expenseTypesSetFromFile.has(preparedName) || !preparedName) {
              return [];
            }

            // if no GL Name, inherit ET name and if file does not have accountcode column, we wont match GL to ET
            const glAccountKey = ImportExpenseTypes.isHeader(record, "accountcode")
              ? `${accountcode?.toLowerCase()}|${accountname?.toLowerCase() || preparedName}`
              : null;
            let glCodeID = "";
            if (!_.isNil(glAccountKey) && notCreatedGLDictionary[glAccountKey]) {
              errorRowCount += 1;
              error = [notCreatedGLDictionary[glAccountKey]];
            } else if (!_.isNil(glAccountKey)) {
              // @ts-expect-error TS2322
              glCodeID = glDictionary[glAccountKey];
            }

            if (activeETs[preparedName]) {
              // we check if we need to update gl account or externalID
              if (
                activeETs[preparedName]!.glCodeID !== glCodeID ||
                activeETs[preparedName]!.externalID !== externalid
              ) {
                expenseTypesToUpdate.push({
                  ...activeETs[preparedName]!,
                  name: expensetype!,
                  glCodeID,
                  externalID: externalid,
                });
              }
              delete activeETs[preparedName];
            } else if (inactiveETs[preparedName]) {
              expenseTypesToUpdate.push({
                ...inactiveETs[preparedName]!,
                name: expensetype!,
                glCodeID,
                externalID: externalid,
                isDeleted: false,
              });
            } else {
              const newListItem = Fields.createListItem({
                ctx,
                orgID,
                fieldID,
                value: {
                  name: expensetype,
                  glCodeID: glCodeID || "",
                  externalID: externalid,
                },
              });
              expenseTypesToCreate.push(newListItem);
            }

            expenseTypesSetFromFile.add(preparedName);

            return error;
          } catch (error) {
            ctx.logger.error("Error during csv import to csv error file", { error });
            throw error;
          }
        },
        {
          transformHeaders: (headers) => [
            ...headers.map((header) => header.toLowerCase()),
            "error",
          ],
        },
      );

      // create and update ET from file
      if (_.isEmpty(expenseTypesToCreate)) {
        ctx.logger.verbose("No expense types to create");
      } else {
        ctx.logger.verbose("Creating expense types...");
        await forEachBatch(expenseTypesToCreate, (expenseTypes) =>
          esClient.PostListItems({ orgID, items: expenseTypes, fieldID, refresh: false }),
        );
        await esClient.handleRefresh();

        ctx.logger.verbose(`Created ${expenseTypesToCreate.length} expense types`);
      }

      if (_.isEmpty(expenseTypesToUpdate)) {
        ctx.logger.verbose("No expense types to update");
      } else {
        ctx.logger.verbose("Updating expense types...");
        await forEachBatch(expenseTypesToUpdate, (expenseTypes) =>
          esClient.PostListItems({ orgID, items: expenseTypes, fieldID, refresh: false }),
        );
        await esClient.handleRefresh();

        ctx.logger.verbose(`Updated ${expenseTypesToUpdate.length} expense types`);
      }

      if (isDeactivate) {
        const expenseTypesToDeactivate: string[] = [...Object.keys(activeETs)];
        deactivateItemsCount = expenseTypesToDeactivate.length;
        ctx.logger.verbose("Deactivating expense types...");
        await forEachBatch(expenseTypesToDeactivate, (expenseTypes) =>
          esClient.UpdateListItemsStatusByNames({
            fieldID,
            names: expenseTypes,
            queryStatus: false,
            newStatus: true,
            refresh: false,
          }),
        );
        await esClient.handleRefresh();

        ctx.logger.verbose(`Deactivated ${expenseTypesToDeactivate.length} expense types`);
      }

      if (errorRowCount) {
        let errorBuffer = Buffer.alloc(0);
        for await (const chunk of csvErrorStream) {
          errorBuffer = Buffer.concat([errorBuffer, chunk]);
        }

        const errorFilePath = `${key.replace(".csv", "")}.error.csv`;

        await ctx.params.s3UtilsV2.writeFile(bucket, errorFilePath, errorBuffer);

        const downloadURI = await ctx.params.s3UtilsV2.getSignedUrl(
          bucket,
          "getObject",
          errorFilePath,
        );

        return {
          totalCount: expenseTypesToCreate.length,
          deactivateItemsCount,
          downloadURI,
        };
      }

      return {
        totalCount: expenseTypesToCreate.length,
        deactivateItemsCount,
      };
    } catch (err) {
      // @ts-expect-error TS2339
      if (err?.code?.startsWith("CSV")) {
        ctx.logger.error("Invalid item format", { error: err });

        // @ts-expect-error TS2339
        throw ApiResponse.invalidRequest(`Invalid item format at line ${err.lines}`);
      }
      ctx.logger.error("Error during import expense types", { error: err });
      throw err;
    }
  }

  async exportItems({ ctx, orgID, fieldID }: ExportListItemsInput): Promise<ExportListItemsResult> {
    try {
      const esClient = CIDElasticClient.getInstance(ctx);
      const { items: existGLCodes } = await GeneralLedger.get(ctx, { limit: -1 });
      const glDictionary = _.keyBy(existGLCodes, "ID");

      const { activeItems } = await esClient.getAllListItemNamesByFieldID({
        orgID,
        fieldID,
        showDeleted: false,
        returnInLowerCase: false,
        filter_path: ["took", "hits.total.value", "hits.hits._source"],
        returnInRecordType: true,
      });
      const headers = [
        {
          key: "name",
          name: "expenseType",
          type: "ET",
        },
        {
          key: "code",
          name: "accountCode",
          type: "GL",
        },
        {
          key: "name",
          name: "accountName",
          type: "GL",
        },
        {
          key: "externalID",
          name: "externalID",
          type: "ET",
        },
      ];

      const csv = [];
      // add header

      // @ts-expect-error TS2345
      csv.push(headers.map(({ name }) => name));
      // add expense types data
      Object.values(activeItems).forEach((expenseType) => {
        const glCode = glDictionary[expenseType.glCodeID!] as Record<string, string | boolean>;
        const row = headers.map(
          (header) => (header.type === "GL" ? glCode : expenseType)?.[header.key] ?? "",
        );

        // @ts-expect-error TS2345
        csv.push(row);
      });
      return { result: csv, headers: headers.map((h) => h.name) };
    } catch (e) {
      ctx.logger.error("Error during export expense types: ", { error: e });
      throw e;
    }
  }
}
