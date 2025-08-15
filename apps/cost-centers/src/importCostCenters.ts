import { PassThrough } from "stream";
import _ from "lodash";

import { ApiResponse, Utils as CommonUtils, type IContext } from "@core/common";
import { createWritableToNull, startCSVImportToCSVErrorFilePipeline } from "@core/import-csv";

import { Mongo } from "./mongo";
import type { ICostCenter, ICostCenterRecord, ICostCenterRecordWithError, IFileURI } from "./Types";
import { Utils } from "./utils";

const REQUIRED_COLUMNS = ["name"];

const ALL_SINGULAR_COLUMNS = ["name", "parent", "externalid"];

type CostCenterDataForUpdate = Partial<ICostCenter>;

type ValidateCostCentersInput = {
  costCenter: ICostCenterRecord;
  allExistingCostCenters?: _.Dictionary<ICostCenter[]> | _.Dictionary<ICostCenterRecord[]> | null;
  forCreation?: boolean;
  rootCostCenter?: ICostCenter | null;
  validParentNames?: Set<string> | null;
};

type ImportCostCentersInput = {
  deactivateCostCentersNotPresentInFile: boolean;
  fileName: string;
  orgID: string;
  externalBucket?: string;
};

type TraverseCostCentersInput = {
  costCentersForNesting: ICostCenterRecord[];
  orgID: string;
  root: ICostCenterRecord;
};

class Node {
  next?: Node;
  data: ICostCenterRecord;
  constructor(data: ICostCenterRecord) {
    this.data = data;
    this.next = undefined;
  }
}

class Queue {
  first?: Node;
  size = 0;

  enqueue(data: ICostCenterRecord): Node {
    const node = new Node(data);
    if (this.first) {
      let temp = this.first;

      while (temp.next) {
        temp = temp.next;
      }
      temp.next = node;
    } else {
      this.first = node;
    }

    this.size += 1;
    return node;
  }

  dequeue(): Node | undefined {
    if (this.size > 0) {
      const temp = this.first;
      this.first = this.first?.next;
      this.size -= 1;
      return temp;
    }
  }
}

export class ImportCostCenters {
  static getBucketName(ctx: IContext) {
    const dbEnv = ctx.env.toLowerCase();
    return `cid-${dbEnv}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f`;
  }

  static async getCostCentersFileURI(
    ctx: IContext,
    fileName: string,
    contentType: string,
  ): Promise<IFileURI> {
    if (!ctx?.params?.s3UtilsV2) {
      throw new Error("ctx.params.s3UtilsV2 should not be empty");
    }
    const bucket = ImportCostCenters.getBucketName(ctx);
    const filePath = `${CommonUtils.newID()}/${fileName}`;
    ctx.logger.verbose(`Getting cost center URI for file: ${filePath}`);
    return {
      fileID: filePath,
      // @ts-expect-error TS2322
      URI: await ctx.params.s3UtilsV2.getSignedUrl(
        bucket,
        "putObject",
        `cost-centers/${filePath}`,
        contentType,
      ),
    };
  }

  static async getAllCostCentersFromDB(ctx: IContext): Promise<{
    allCostCentersFromDB: ICostCenter[];
    groupedActiveCCsByID: Record<string, ICostCenter>;
    groupedCostCentersByName: _.Dictionary<ICostCenter[]>;
    groupedNonActiveCCsByName: _.Dictionary<ICostCenter[]>;
    rootCostCenter: ICostCenter;
  }> {
    try {
      const allCostCentersFromDB: ICostCenter[] = await Mongo.getCostCenters(ctx, {
        orgID: ctx.user.orgID,
        archived: true,
      });

      const groupedActiveCCsByID: Record<string, ICostCenter> = {};
      const groupedCostCentersByName: _.Dictionary<ICostCenter[]> = {};
      const groupedNonActiveCCsByName: _.Dictionary<ICostCenter[]> = {};
      let rootCostCenter: ICostCenter | null = null;

      allCostCentersFromDB.forEach((costCenter) => {
        // try to find and save root CC from the system

        if (!rootCostCenter && !costCenter.parentID) {
          rootCostCenter = costCenter;
        }

        const keyNameForGrouping = costCenter.name?.trim()?.toLowerCase();

        if (costCenter.archived) {
          const nonActiveCCs = groupedNonActiveCCsByName[keyNameForGrouping] ?? [];

          nonActiveCCs.push(costCenter);
          groupedNonActiveCCsByName[keyNameForGrouping] = nonActiveCCs;
        } else {
          groupedActiveCCsByID[costCenter.ID] = costCenter;
        }

        // anyway group CCs by name
        const costCenters = groupedCostCentersByName[keyNameForGrouping] ?? [];

        costCenters.push(costCenter);
        groupedCostCentersByName[keyNameForGrouping] = costCenters;
      });

      if (!rootCostCenter) {
        throw new Error("Root cost center not found!");
      }

      return {
        rootCostCenter,
        groupedCostCentersByName,
        groupedActiveCCsByID,
        allCostCentersFromDB,
        groupedNonActiveCCsByName,
      };
    } catch (error) {
      ctx.logger.error("Getting cost centers from DynamoDB failed.", { error });

      throw error;
    }
  }

  static checkMissingColumns(columns: string[]): string[] {
    return REQUIRED_COLUMNS.filter((column) => !columns.includes(column));
  }

  static findDuplicateColumns(record: Record<string, unknown>): string[] {
    return ALL_SINGULAR_COLUMNS.filter((column) => {
      return Array.isArray(record[column]);
    });
  }

  static defineValidParentNames(
    existingCostCenters: ICostCenter[],
    newParentNames: Set<string>,
  ): Set<string> {
    // valid parents are only those, which exist in the system (and are not archived) or in the csv document so can be the parent of other cost centers.
    const validParentNames = new Set<string>();

    existingCostCenters.forEach(({ name }) => validParentNames.add(name.toLowerCase()));
    newParentNames.forEach((name) => validParentNames.add(name.toLowerCase()));

    return validParentNames;
  }

  static validateCostCenters({
    costCenter,
    validParentNames = null,
    allExistingCostCenters = null,
    rootCostCenter = null,
    forCreation = false,
  }: ValidateCostCentersInput): { errorType: string; message: string }[] {
    const errors: { errorType: string; message: string }[] = [];

    if (_.isNil(costCenter.name) || _.isEmpty(costCenter.name?.trim())) {
      errors.push({
        errorType: "validation",
        message: "Cost center name can not be empty or null!",
      });
    }

    if (forCreation) {
      if (!_.isNil(costCenter.parent) && !_.isEmpty(costCenter.parent)) {
        const ccParent = costCenter.parent.toLowerCase();

        if (validParentNames && !validParentNames.has(ccParent)) {
          errors.push({
            errorType: "notExistParent",
            message: `"Parent with name ${costCenter.parent} doesn't exist."`,
          });
        }

        const parents = allExistingCostCenters?.[ccParent];

        if (
          _.isArray(parents) &&
          parents.length > 1 &&
          costCenter.parentID !== rootCostCenter?.ID
        ) {
          errors.push({
            errorType: "duplicateParents",
            message: `"Found ${parents.length} CostCenters with ${costCenter.parent} name in the system. Cannot select correct parent for ${costCenter.name}."`,
          });
        }
      }
      return errors;
    }

    return errors;
  }

  static async updateCostCentersFileData(ctx: IContext, fileName: string, externalBucket?: string) {
    if (!ctx.params?.s3UtilsV2) {
      throw new Error("ctx.params.s3UtilsV2 should not be empty");
    }

    const bucket = externalBucket || ImportCostCenters.getBucketName(ctx);
    const key = externalBucket ? fileName : `cost-centers/${fileName}`;

    const csvFileReadable = ctx.params.s3UtilsV2.readFileStream(bucket, key);

    const errorFileStream = new PassThrough({
      highWaterMark: 16 * 1024 * 1024,
    });

    let rowCount = 0;
    let rowsWithErrors = 0;

    try {
      await startCSVImportToCSVErrorFilePipeline(
        // @ts-expect-error TS2345
        csvFileReadable,
        errorFileStream,
        // eslint-disable-next-line @typescript-eslint/require-await
        async (record) => {
          // Header validation is performed on the first data row (header row has already been consumed by csv parser)
          if (rowCount === 0) {
            const missingColumns = ImportCostCenters.checkMissingColumns(Object.keys(record));

            if (missingColumns.length > 0) {
              throw ApiResponse.invalidRequest(
                `File misses required columns: ${missingColumns.join(",")}`,
                true,
              );
            }

            const duplicateColumns = ImportCostCenters.findDuplicateColumns(record);
            if (duplicateColumns.length > 0) {
              throw ApiResponse.invalidRequest(
                `File has duplicate columns which should only be one: ${duplicateColumns.join(
                  ",",
                )}`,
                true,
              );
            }
          }

          rowCount += 1;

          const errors = ImportCostCenters.validateCostCenters({
            costCenter: record,
          });

          if (errors.length > 0) {
            rowsWithErrors += 1;
            return errors.map((error) => error.message);
          }
          return null;
        },
        {
          transformHeaders: (headers) => [
            ...headers.map((header) => header.toLowerCase()),
            "errors",
          ],
          passThroughAllRecords: true,
        },
      );
    } catch (e) {
      // @ts-expect-error these parameters don't match signatures
      if (e?.code?.startsWith("CSV")) {
        ctx.logger.error("Invalid item format", { error: e });
        throw ApiResponse.invalidRequest(
          // @ts-expect-error these parameters don't match signatures
          `Invalid item format at line ${e.lines}`,
        );
      }
      ctx.logger.error("Error verify file with list items", { error: e });
      throw e;
    }

    let errorFileBuffer = Buffer.alloc(0);
    for await (const chunk of errorFileStream) {
      errorFileBuffer = Buffer.concat([errorFileBuffer, chunk]);
    }

    if (rowCount === 0) {
      throw ApiResponse.invalidRequest("File contains no data", true);
    }

    if (rowsWithErrors > 0) {
      const errorFilePath = `${key.replace(".csv", "")}.errored-rows.csv`;
      await ctx?.params?.s3UtilsV2.writeFile(bucket, errorFilePath, errorFileBuffer);
      const downloadURI = await ctx?.params?.s3UtilsV2.getSignedUrl(
        bucket,
        "getObject",
        errorFilePath,
      );
      ctx.logger.error(`Import: downloadURI for file with errors (${rowsWithErrors} rows)`, {
        downloadURI,
      });
      return {
        hasError: true,
        downloadURI,
      };
    }
    return {
      hasError: false,
      downloadURI: null,
    };
  }

  static async importCostCenters(
    ctx: IContext,
    {
      orgID,
      fileName,
      deactivateCostCentersNotPresentInFile,
      externalBucket,
    }: ImportCostCentersInput,
  ): Promise<{
    downloadURI: string | null;
    hasError: boolean;
    rowCount: number;
    rowsWithErrors: number;
  }> {
    try {
      if (!ctx?.params?.s3UtilsV2) {
        throw new Error("ctx.params.s3UtilsV2 should not be empty");
      }

      const bucket = externalBucket || ImportCostCenters.getBucketName(ctx);
      const key = externalBucket ? fileName : `cost-centers/${fileName}`;
      const errorCostCenterFile = new PassThrough({
        highWaterMark: 16 * 1024 * 1024,
      });
      const csvFileReadablePreread = ctx.params.s3UtilsV2.readFileStream(bucket, key);
      const csvFileReadable = ctx.params.s3UtilsV2.readFileStream(bucket, key);

      let rowCount = 0;
      let rowsWithError = 0;

      const costCentersForNesting: ICostCenterRecord[] = [];
      const costCentersForUpdateFromCSV: CostCenterDataForUpdate[] = [];
      const costCentersForUpdateInDB: ICostCenter[] = [];
      let costCentersForDeactivation: ICostCenter[] = [];
      const uniqueCCRecords: Record<string, number> = {};

      let recordsWithError: ICostCenterRecordWithError[] = [];
      let creationErrors: ICostCenterRecordWithError[] = [];
      let updateErrors: ICostCenterRecordWithError[] = [];
      let deactivationErrors: ICostCenterRecordWithError[] = [];

      const {
        allCostCentersFromDB,
        rootCostCenter,
        groupedCostCentersByName,
        groupedActiveCCsByID,
        groupedNonActiveCCsByName,
      } = await ImportCostCenters.getAllCostCentersFromDB(ctx);

      // Read the file to fetch all cost center names that appear in it
      const costCenterNamesFromFile = new Set<string>();

      await startCSVImportToCSVErrorFilePipeline(
        // @ts-expect-error TS2345
        csvFileReadablePreread,
        createWritableToNull(),
        // eslint-disable-next-line @typescript-eslint/require-await
        async (record) => {
          costCenterNamesFromFile.add(record.name);
          return null;
        },
        {},
      );

      const validParentNames: Set<string> = ImportCostCenters.defineValidParentNames(
        allCostCentersFromDB,
        costCenterNamesFromFile,
      );

      await startCSVImportToCSVErrorFilePipeline(
        // @ts-expect-error TS2345
        csvFileReadable,
        errorCostCenterFile,
        // eslint-disable-next-line @typescript-eslint/require-await
        async (record: ICostCenterRecord) => {
          try {
            let errors: { errorType: string; message: string }[] = [];
            record.name = record.name?.trim();
            record.parent = record.parent?.trim();
            // check that it's not root
            if (
              !(record?.name?.toLowerCase() === rootCostCenter.name.toLowerCase() && !record.parent)
            ) {
              // if record in CSV is without parent
              if (!record.parent) {
                record.parent = rootCostCenter.name;
                record.parentID = rootCostCenter.ID;
              }
              errors = ImportCostCenters.validateCostCenters({
                costCenter: record,
                validParentNames,
                allExistingCostCenters: groupedCostCentersByName,
                rootCostCenter,
                forCreation: true,
              });

              // if record is present in DB
              const existingCCs =
                (record.name && groupedCostCentersByName[record.name.toLowerCase()]) || [];

              const existingParentCCs = groupedCostCentersByName[record.parent.toLowerCase()] || [];

              // if cost center should be activated
              if (!_.isEmpty(existingCCs) && !_.isEmpty(existingParentCCs)) {
                existingCCs.forEach((costCenter) => {
                  if (existingParentCCs.some((cc) => cc.ID === costCenter.parentID)) {
                    // add ID for the record to be skipped
                    record.ID = costCenter.ID;

                    // check existing CC for update
                    const recordForUpdate: CostCenterDataForUpdate = {
                      ID: costCenter.ID,
                    };

                    if (
                      record.externalid !== costCenter.externalID ||
                      (record.externalid && !costCenter.externalID)
                    ) {
                      recordForUpdate.externalID = record.externalid;
                    }

                    if (costCenter.archived) {
                      recordForUpdate.archived = false;
                    }

                    // then add this CC in list for update
                    if (!recordForUpdate.archived || recordForUpdate.externalID) {
                      costCentersForUpdateFromCSV.push(recordForUpdate);
                      costCentersForUpdateInDB.push(costCenter);
                    }

                    errors = errors.filter((error) => error.errorType !== "duplicateParents");
                  }
                });
              }

              // check for duplicate cost center. If we have duplicate cost centers, we add only first
              if (
                _.isNil(
                  uniqueCCRecords[`${record.name?.toLowerCase()}|${record.parent?.toLowerCase()}`],
                )
              ) {
                rowCount += 1;
                if (errors.length) {
                  rowsWithError += 1;
                  record.error = errors.map((error) => error.message).join(" and ");
                }
                costCentersForNesting.push({
                  ...record,
                  parentID: record.parentID || existingParentCCs[0]?.ID,
                }); // take first because the parent Cost Center can be one, after validation
                uniqueCCRecords[`${record.name?.toLowerCase()}|${record.parent?.toLowerCase()}`] =
                  1;
              }
            }

            return errors.map((error) => error.message);
          } catch (error) {
            ctx.logger.error("Import: failed (Unrecognized error) for the record", {
              record,
              error,
            });
            throw new Error("Failed (Unrecognized error) while reading the file");
          }
        },
        {
          transformHeaders: (headers) => [
            ...headers.map((header) => header.toLowerCase()),
            "errors",
          ],
        },
      );

      const groupedCCsForNestingByParent = _.groupBy(costCentersForNesting, (cc) =>
        cc?.parent?.trim().toLowerCase(),
      );

      // parent activation. add all non active parent cost centers from file for activation
      Object.entries(groupedNonActiveCCsByName).forEach(([costCenterName, costCenterGroup]) => {
        const [firstCostCenter] = costCenterGroup;
        if (
          costCenterGroup.length === 1 &&
          firstCostCenter &&
          _.has(groupedCCsForNestingByParent, costCenterName)
        ) {
          const recordForActivation: ICostCenterRecord = {
            ID: firstCostCenter.ID,
            name: firstCostCenter.name,
            parent:
              firstCostCenter.parentID && groupedActiveCCsByID[firstCostCenter.parentID]?.name,
            parentID: firstCostCenter.parentID,
            archived: false,
          };
          costCentersForUpdateFromCSV.push(recordForActivation);
          costCentersForUpdateInDB.push(firstCostCenter);
          // check for duplicates for update cc
          const costCenterIndexNesting = costCentersForNesting.findIndex(
            (cc) => cc.ID === recordForActivation.ID,
          );
          if (costCenterIndexNesting === -1) {
            costCentersForNesting.push(recordForActivation);
          } else {
            costCentersForNesting[costCenterIndexNesting] = _.merge(
              costCentersForNesting[costCenterIndexNesting],
              recordForActivation,
            );
          }
        }
      });

      const groupedCCsForNestingByName = _.groupBy(costCentersForNesting, (cc) =>
        cc?.name?.trim().toLowerCase(),
      );

      for (const costCenter of Object.values(groupedActiveCCsByID)) {
        const costCenterName = costCenter.name.trim().toLowerCase();

        if (costCenter !== rootCostCenter) {
          const activeCCsFromCSV = groupedCCsForNestingByName[costCenterName];
          const parent = costCenter.parentID
            ? groupedActiveCCsByID[costCenter.parentID]
            : undefined;

          const record = _.find(
            activeCCsFromCSV,
            (cc) => cc.parent?.trim().toLowerCase() === parent?.name.trim().toLowerCase(),
          );
          if (!parent) {
            ctx.logger.error(
              `ParentID ${JSON.stringify(costCenter.parentID)} of ${JSON.stringify(
                costCenter.name,
              )} is not in active Cost Centers`,
            );
          }

          if (!record) {
            costCentersForDeactivation.push(costCenter);
            if (parent)
              costCentersForNesting.push({
                ...costCenter,
                parent: parent.name,
              });
          }
        }
      }
      const findChildWithDeactivatedParent = (ccForDeactivation: ICostCenter) => {
        return costCentersForNesting.find((cc) => {
          return (cc.archived || cc.archived === undefined) && ccForDeactivation.ID === cc.parentID;
        });
      };

      const costCentersCantBeDeactivated: ICostCenterRecord[] = [];

      const findParentInForDeactivation = (ccChild: ICostCenterRecord) => {
        costCentersCantBeDeactivated.push(ccChild);
        const hasParent = allCostCentersFromDB.find((cc) => ccChild.parentID === cc.ID);
        if (hasParent) findParentInForDeactivation(hasParent);
      };

      const findParentInDB = (ccChild) => {
        costCentersForUpdateFromCSV.push({ ...ccChild, archived: false });
        costCentersForUpdateInDB.push(ccChild);
        const hasParent = allCostCentersFromDB.find((cc) => ccChild.parentID === cc.ID);
        if (hasParent) findParentInDB(hasParent);
      };

      costCentersForDeactivation.forEach((forDeactivationCC) => {
        const childWithDeactivatedParent = findChildWithDeactivatedParent(forDeactivationCC);
        if (childWithDeactivatedParent) {
          findParentInForDeactivation(childWithDeactivatedParent);
        }
      });

      allCostCentersFromDB.forEach((deactivatedCC) => {
        const childWithDeactivatedParent = findChildWithDeactivatedParent(deactivatedCC);
        if (childWithDeactivatedParent) {
          findParentInDB(childWithDeactivatedParent);
        }
      });
      costCentersForDeactivation = costCentersForDeactivation.filter(
        (ccForDeactivate) =>
          !costCentersCantBeDeactivated.some(
            (ccCantBeDeactivate) =>
              ccCantBeDeactivate.ID === ccForDeactivate.ID ||
              (ccCantBeDeactivate.name === ccForDeactivate.name &&
                ccCantBeDeactivate.name === ccForDeactivate.name),
          ),
      );

      if (costCentersForUpdateFromCSV) {
        updateErrors = await ImportCostCenters.updateCostCenters(
          ctx,
          costCentersForUpdateFromCSV,
          costCentersForUpdateInDB,
        );
      }
      creationErrors = await ImportCostCenters.traverseCostCenters(ctx, {
        orgID,
        root: rootCostCenter,
        costCentersForNesting,
      });

      if (costCentersForDeactivation.length && deactivateCostCentersNotPresentInFile) {
        deactivationErrors = await ImportCostCenters.deactivateCostCenters(
          ctx,
          costCentersForDeactivation,
        );
      }

      recordsWithError = Utils.setParentNameInsteadOfParentID(
        [...creationErrors, ...updateErrors, ...deactivationErrors],
        groupedActiveCCsByID,
      );

      if (!_.isEmpty(recordsWithError) || rowsWithError > 0) {
        const bufferForS3 = recordsWithError
          .map((row) => JSON.stringify(Object.values(row)))
          .join("\n")
          .replace(/(^\[)|(\]$)/gm, "");

        let errorFileBufferForS3 = Buffer.alloc(0);
        for await (const chunk of errorCostCenterFile) {
          errorFileBufferForS3 = Buffer.concat([errorFileBufferForS3, chunk]);
        }

        errorFileBufferForS3 = Buffer.concat([errorFileBufferForS3, Buffer.from(bufferForS3)]);

        const errorFilePath = `${key.replace(".csv", "")}.errored-rows.csv`;
        await ctx?.params?.s3UtilsV2.writeFile(bucket, errorFilePath, errorFileBufferForS3);
        const downloadURI = await ctx?.params?.s3UtilsV2.getSignedUrl(
          bucket,
          "getObject",
          errorFilePath,
        );
        const rowsWithErrors = rowsWithError + recordsWithError.length;

        return {
          hasError: true,
          rowCount: rowCount - rowsWithErrors,
          rowsWithErrors,
          // @ts-expect-error TS2345
          downloadURI,
        };
      }

      return {
        hasError: false,
        downloadURI: null,
        rowCount,
        rowsWithErrors: 0,
      };
    } catch (e) {
      // @ts-expect-error these parameters don't match signatures
      if (e?.code?.startsWith("CSV")) {
        ctx.logger.error("Invalid item format", { error: e });
        throw ApiResponse.invalidRequest(
          // @ts-expect-error these parameters don't match signatures
          `Invalid item format at line ${e.lines}`,
        );
      }
      ctx.logger.error("Import Cost Centers: failed to import file", { error: e });
      throw e;
    }
  }

  static traverseCostCenters = async (
    ctx: IContext,
    { orgID, root, costCentersForNesting }: TraverseCostCentersInput,
  ): Promise<ICostCenterRecordWithError[]> => {
    const queue = new Queue();
    queue.enqueue(root);
    let currentTree = queue.dequeue();
    const errorRecords: ICostCenterRecordWithError[] = [];
    // group cost centers by parent NAME and parent ID. Do this to accurately build the queue. Cost center name can be duplicate.
    const groupedCCsForNestingByParent = _.groupBy(
      costCentersForNesting,
      (cc) => `${cc.parent?.toLowerCase()}|${cc.parentID || ""}`,
    );
    while (currentTree) {
      const children = _.get(
        groupedCCsForNestingByParent,
        [`${currentTree.data.name?.toLowerCase()}|${currentTree.data.ID || ""}`],
        [],
      );
      try {
        let newID: string | null = null;
        if (currentTree.data.name?.toLowerCase() !== root.name?.toLowerCase()) {
          newID =
            currentTree.data.ID ??
            (await ImportCostCenters.addNewCostCenter(ctx, currentTree, orgID));
        }
        for (const child of children) {
          queue.enqueue(child);
          if (!child.parentID) {
            child.parentID = newID || currentTree?.data?.ID;
          }
        }
      } catch {
        errorRecords.push(
          Utils.getCostCenterRecordWithError(currentTree.data, "Failed to create new cost center"),
        );
      }

      currentTree = queue.dequeue();
    }

    return errorRecords;
  };

  static async addNewCostCenter(ctx: IContext, node: Node, orgID: string): Promise<string | null> {
    const { parentID, externalid, error, name } = node.data;
    const externalID = externalid || null;
    const costCenterID = CommonUtils.newID();
    // return null if cost center already has an error, after validation. property error is added during validation
    if (error) {
      return null;
    }
    try {
      const costCenter = {
        ID: costCenterID,
        archived: false,
        externalID,
        name,
        parentID,
      } as ICostCenter;
      await Mongo.createCostCenter(ctx, orgID, costCenter);
      return costCenterID;
    } catch (mongoError) {
      ctx.logger.error(
        `Mongo failed to create/snapshot new costCenter ${costCenterID} name: ${name} parent: ${parentID} in org ${orgID}`,
        { error: mongoError },
      );

      throw mongoError;
    }
  }

  static async updateCostCenters(
    ctx: IContext,
    costCentersForUpdateFromCSV: CostCenterDataForUpdate[],
    costCentersForUpdateInDB: ICostCenter[],
  ): Promise<ICostCenterRecordWithError[]> {
    const { orgID } = ctx.user;
    const errorRecords: ICostCenterRecordWithError[] = [];

    for (const record of costCentersForUpdateFromCSV) {
      const costCenter = _.find(costCentersForUpdateInDB, (cc) => cc.ID === record.ID);
      if (!costCenter) {
        ctx.logger.error(`Cost center ${record.ID} not found in DB`);
        errorRecords.push(
          Utils.getCostCenterRecordWithError(record, "Cost center not found in DB"),
        );
        continue;
      }

      try {
        await Mongo.updateCostCenter(ctx, {
          orgID,
          ID: costCenter.ID,
          data: record,
        });
      } catch (error) {
        ctx.logger.error(`Mongo failed to update ${costCenter.name} cost center`, { error });
        errorRecords.push(
          Utils.getCostCenterRecordWithError(costCenter, "Mongo failed to update cost center"),
        );
      }
    }

    return errorRecords;
  }

  static async deactivateCostCenters(
    ctx: IContext,
    costCentersForDeactivation: ICostCenter[],
  ): Promise<ICostCenterRecordWithError[]> {
    const { orgID } = ctx.user;
    const errorRecords: ICostCenterRecordWithError[] = [];

    for (const costCenter of costCentersForDeactivation) {
      try {
        if (_.isEmpty(costCenter.spenders)) {
          await Mongo.updateCostCenter(ctx, {
            orgID,
            ID: costCenter.ID,
            data: {
              archived: true,
            },
          });
        } else {
          const msg = `Rejecting attempt to delete cost center with ${costCenter.spenders?.length} attached spenders`;
          throw new Error(msg);
        }
      } catch (e) {
        ctx.logger.error(`Mongo failed to delete Cost Center ${costCenter.name}`, { error: e });
        // @ts-expect-error these parameters don't match signatures
        const msg = e?.message?.includes("Rejecting attempt to delete cost center")
          ? // @ts-expect-error these parameters don't match signatures
            e.message
          : "Failed to delete cost center";
        errorRecords.push(Utils.getCostCenterRecordWithError(costCenter, msg));
      }
    }

    return errorRecords;
  }
}
