import { PassThrough, pipeline as pipelineCb, Transform, type TransformCallback } from "stream";
import { promisify } from "util";
import XLSWriteStream from "@atomictech/xlsx-write-stream";
import _ from "lodash";

import type { IContext } from "@core/common";

import { ExportFields } from "../ExportFields";
import { Util, type IExportExpense } from "../util";
import { ExportFormat, JobStatus, type IChangeReportJob, type IExportJob } from "../validators";
import { Utils, type ICustomField } from "./utils";

const pipeline = promisify(pipelineCb);

enum ChangeType {
  insert = "insert",
  delete = "delete",
  update = "update",
}

type GetTransformChangesStreamInput = {
  changeCount: { value: number };
  compareKeys: string[];
  currentMap: object;
  previous: Buffer;
  previousMap: object;
};

type GetTransformCSVStreamInput = {
  customFields: ICustomField[];
  exportFields: string[];
  job: IChangeReportJob;
};

type GetTransformXLSStreamInput = {
  currHeaderLength: number;
  customFields: ICustomField[];
  job: IChangeReportJob;
};

type JoinSectionsInput = {
  csv: string;
  currSection;
  prevSection;
  type: string;
  addNewLine?: boolean;
};

type CalculateExpenseChangeInput = {
  compareKeys: string[];
  currentSnapshotData: IExportExpense | null;
  previousSnapshotData: IExportExpense | null;
};

export class ChangeReporter {
  static async go(ctx: IContext, job: IChangeReportJob): Promise<void> {
    let currentFileKey = "";
    let currentMapFileKey = "";
    try {
      const user = await Utils.getUserByID(ctx, job.requestedByUser);
      ctx.user.hasToggle = function (toggleName: string): boolean {
        return Boolean(this.toggles?.includes(toggleName));
      };
      Utils.copyUserInfoInto(ctx, user);
      const { currentKey, currentMapKey, currentMap } = await ChangeReporter.saveCurrentState(
        ctx,
        job,
      );
      currentFileKey = currentKey;
      currentMapFileKey = currentMapKey;
      // get previous data
      const previous = await this.getPreviousStateBuffer(ctx, job);
      const previousMap = await this.getPreviousMap(ctx, job);
      // get additional data
      let customFieldProperties: string[];
      let customFields: ICustomField[] = [];
      let exportFields;
      if (ctx.user.hasToggle("expense.export.formDriven")) {
        customFieldProperties = ExportFields.getReferencedCustomFieldProperties();
      } else {
        customFields = await Utils.getCustomFieldsIn(ctx, job.orgID);
        customFieldProperties = _.map(
          customFields,
          (customField: ICustomField) => `customFields.${customField.property}`,
        );
        exportFields = await Utils.getExportFieldsAsPerFeatureToggles(ctx, job.orgID);
      }
      const compareKeys = [
        "amount",
        "expenseTypeID",
        "costCenterID",
        "isPersonal",
        ...customFieldProperties,
      ];
      if (ctx.user.hasToggle("expenses.reimbursement.direct")) {
        compareKeys.push("fields.reimbursement.status");
      }

      const changeCount = { value: 0 };
      let fileType: string;
      let transformFileStream: Transform;
      let additionalStream: Transform;

      // streams
      const currentStream = this.getCurrentExpenseStream(ctx, job);
      const transformExpensesStream = this.getTransformChangesStream(ctx, {
        previous,
        currentMap,
        previousMap,
        compareKeys,
        changeCount,
      });

      if (job.format === ExportFormat.xls) {
        // transform XLS
        const headerColumns = this.getHeaderForXLSFile(ctx, exportFields, customFields);
        const currHeaderLength = headerColumns.indexOf("Operation");
        transformFileStream = this.getTransformXLSStream(ctx, {
          customFields,
          currHeaderLength,
          job,
        });

        additionalStream = new XLSWriteStream({ header: true, columns: headerColumns });
        fileType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      } else {
        // transform CSV
        transformFileStream = this.getTransformCSVStream(ctx, {
          customFields,
          exportFields,
          job,
        });

        additionalStream = new PassThrough({ highWaterMark: 16 * 1024 * 1024 });
        fileType = "text/csv; charset=utf-8";
      }

      // data for save file
      const filePath: string = Util.getS3JobOutFolder(job);
      const changeReportFileName: string = Util.makeFileName(job, job.format);
      const key = `${filePath}/${changeReportFileName}`;
      const { startDate, endDate } = Util.parseJobDatesForFile(job);
      const fileName = `expenses-export-${startDate}-${endDate}`;

      if (!ctx.params?.s3UtilsV2 || !ctx.config?.buckets?.reports) {
        throw new Error("Missing s3UtilsV2 or reports bucket");
      }

      const { stream: writingToS3stream, promise } = ctx.params.s3UtilsV2!.uploadStream(
        ctx.config.buckets.reports,
        key,
        fileType,
        null,
        `attachment; filename="${fileName}.${job.format}"`,
      );
      await pipeline(
        // @ts-expect-error TS2769
        currentStream,
        transformExpensesStream,
        transformFileStream,
        additionalStream,
        writingToS3stream,
      );

      if (!changeCount.value) {
        ctx.logger.info(`Empty ChangeReport for job ${job.ID}, childID ${job.childID}`);
        await Utils.updateJobStatus(ctx, job, {
          ID: job.ID,
          orgID: job.orgID,
          status: JobStatus.noOperation,
          childID: job.childID,
        });
        await this.deleteCurrentStateFromS3(ctx, { currentFileKey, currentMapFileKey });
        return;
      }

      await promise;

      return await Utils.updateJobStatus(ctx, job, {
        ID: job.ID,
        orgID: job.orgID,
        status: JobStatus.complete,
        childID: job.childID,
        path: key,
        changeCount: changeCount.value,
      });
    } catch (err) {
      await this.deleteCurrentStateFromS3(ctx, { currentFileKey, currentMapFileKey });
      ctx.logger.error(
        `Error creating ChangeReport for job ${job.ID}, childID ${job.childID}:`,
        err,
      );
      throw err;
    }
  }

  static async saveCurrentState(ctx: IContext, job: IChangeReportJob) {
    let hasData = false;
    let byteSize = 1;
    let chunkCount = 0;
    const jsonExpensesMap = {};
    const { dataStream, transformStream } = await Util.prepareJSON(ctx, job, true);

    const transformToJson = new Transform({
      objectMode: true,
      transform(expense: IExportExpense, encoding, callback) {
        if (expense && Object.keys(expense)?.length === 0) {
          callback(null, "");
          return;
        }

        // save data in map
        if (jsonExpensesMap[expense.ID]) {
          ctx.logger.warn(
            `Expense ${expense.ID} already present in the map with offsets: `,
            jsonExpensesMap[expense.ID],
          );
          callback(null, "");
          return;
        }

        let expenseString = JSON?.stringify(expense);
        jsonExpensesMap[expense.ID] = [byteSize, byteSize + Buffer.from(expenseString).length];
        byteSize = byteSize + Buffer.from(expenseString).length + 1;
        expenseString = chunkCount === 0 ? '{"expenses":[' + expenseString : "," + expenseString;
        chunkCount += 1;
        hasData = true;
        callback(null, expenseString);
      },
      flush(callback) {
        hasData ? this.push("]}") : this.push('{"expenses":[]}');
        callback();
      },
    });

    if (!ctx.params?.s3UtilsV2 || !ctx.config?.buckets?.reports) {
      throw new Error("Missing S3UtilsV2 or reports bucket");
    }

    const key = `jobs/${job.ID}/changes/${job.timeStamp}.json`;
    const { stream: writingToS3stream, promise } = ctx.params.s3UtilsV2!.uploadStream(
      ctx.config.buckets.reports,
      key,
      "application/json",
    );
    await pipeline(dataStream, transformStream, transformToJson, writingToS3stream);
    await promise;

    const mapKey = `jobs/${job.ID}/changes/expensesMap-${job.timeStamp}.json`;
    await ctx.params.s3UtilsV2!.writeFile(
      ctx.config.buckets.reports,
      mapKey,
      JSON.stringify(jsonExpensesMap),
      "application/json",
    );
    return { currentKey: key, currentMapKey: mapKey, currentMap: jsonExpensesMap };
  }

  static getTransformChangesStream(
    ctx: IContext,
    { previous, currentMap, previousMap, compareKeys, changeCount }: GetTransformChangesStreamInput,
  ) {
    let helperBuffer = Buffer.from("");
    let position = 0;
    let isFirstBuffer = true;
    return new Transform({
      objectMode: true,
      transform(data, _encoding, callback) {
        try {
          if (isFirstBuffer) {
            // in change report first 12 symbols is {"expenses":, this symbols should be deleted for getting correct expenses
            helperBuffer = Buffer.concat([helperBuffer, data.slice(12)]);
            isFirstBuffer = false;
          } else {
            helperBuffer = Buffer.concat([helperBuffer, data]);
          }
          for (const key in currentMap) {
            const [first, second] = currentMap[key];
            // calculation position
            if (helperBuffer.length + position >= first) {
              helperBuffer = helperBuffer.slice(first - position);
              position = first;
            }
            if (helperBuffer.length + position < second) {
              // the buffer contains only a part of the expense, call callback to get next chunk
              return callback();
            }
            // get buffer part with expense
            const stringWithExpenseObject = helperBuffer.slice(0, second - position);
            // save the rest of the buffer and update position
            helperBuffer = helperBuffer.slice(second - position);
            position = second;
            // delete the received expense key
            delete currentMap[key];
            // get current expense string
            // check and get previous expense
            let previousExpense = null;
            if (previousMap[key]) {
              const previousExpenseBuffer = previous.slice(
                previousMap[key][0],
                previousMap[key][1],
              );
              previousExpense = JSON.parse(previousExpenseBuffer.toString());
              delete previousMap[key];
            }
            let currentExpense;
            try {
              currentExpense = JSON.parse(stringWithExpenseObject.toString());
            } catch (error) {
              ctx.logger.error(`Error parsing buffer for expense ${key}: `, {
                error,
                buffer: stringWithExpenseObject.toString(),
              });
            }
            if (currentExpense) {
              const changes = ChangeReporter.calculateExpenseChange(ctx, {
                currentSnapshotData: currentExpense,
                previousSnapshotData: previousExpense,
                compareKeys,
              });
              if (changes?.meta?.type) {
                changeCount.value++;
                this.push(changes);
              }
            }
          }
          callback();
        } catch (err) {
          ctx.logger.error("Error when transform Buffer to Expense: ", { err });
          // @ts-expect-error TS2345
          callback(err);
        }
      },
      flush(callback) {
        try {
          // if there is still data in the previous
          if (Object.keys(previousMap).length) {
            for (const key in previousMap) {
              const previousExpenseBuffer = previous.slice(
                previousMap[key][0],
                previousMap[key][1],
              );
              const previousExpense = JSON.parse(previousExpenseBuffer.toString());
              const changes = ChangeReporter.calculateExpenseChange(ctx, {
                currentSnapshotData: null,
                previousSnapshotData: previousExpense,
                compareKeys,
              });

              if (changes?.meta?.type) {
                changeCount.value++;
                this.push(changes);
              }
            }
          }
          callback();
        } catch (err) {
          // @ts-expect-error TS2345
          callback(err);
        }
      },
    });
  }

  static getTransformCSVStream(
    ctx: IContext,
    { customFields, exportFields, job }: GetTransformCSVStreamInput,
  ) {
    let rowCount = 0;
    let currHeader: string[] | undefined;
    return new Transform({
      objectMode: true,
      transform(
        changeObj: {
          current: IExportExpense;
          meta: { type: ChangeType };
          previous: IExportExpense;
        },
        _encoding,
        callback,
      ) {
        try {
          if (changeObj && Object.keys(changeObj)?.length === 0) {
            callback(null, "");
            return;
          }
          if (rowCount % 5000 === 0) {
            ctx.logger.info(`Change Transform process. Done ${rowCount} items.`);
          }
          let csv = "";
          const {
            current,
            previous,
            meta: { type },
          } = changeObj;
          if (ctx.user.hasToggle("expense.export.formDriven")) {
            if (rowCount === 0) {
              const headerFields = ExportFields.getExportFieldsNames();
              const prevHeader: string[] = headerFields.map((name) =>
                ExportFields.getExportFieldHeader(name, "Previous"),
              );
              currHeader = headerFields.map((name) =>
                ExportFields.getExportFieldHeader(name, "Current"),
              );
              csv = ChangeReporter.joinSections({
                csv: Util.BOM,
                prevSection: prevHeader,
                currSection: currHeader,
                type: "Operation",
              });
              rowCount += 1;
            }
            const prevSection: string = ExportFields.expenseToCSVRow(ctx, {
              expense: previous,
              addNewLine: false,
              job,
            });

            let currSection: string = ExportFields.expenseToCSVRow(ctx, {
              expense: current,
              addNewLine: false,
              job,
            });

            const currArray: string[] = currSection.split(",");
            if (
              type === ChangeType.delete &&
              currHeader &&
              currArray?.length > currHeader?.length
            ) {
              currSection = _.take(currArray, currHeader.length).join(",");
            }
            csv = ChangeReporter.joinSections({
              csv,
              prevSection,
              currSection,
              type,
              addNewLine: true,
            });
          } else {
            if (rowCount === 0) {
              const customFieldNames = customFields.map((customField) => customField.columnName);
              const headerFields = [...exportFields, ...customFieldNames];
              const prevHeader: string[] = headerFields.map((name) =>
                ExportFields.getExportFieldHeader(name, "Previous"),
              );
              currHeader = headerFields.map((name) =>
                ExportFields.getExportFieldHeader(name, "Current"),
              );
              csv = ChangeReporter.joinSections({
                csv: Util.BOM,
                prevSection: prevHeader,
                currSection: currHeader,
                type: "Operation",
              });
            }
            rowCount += 1;
            const prevSection = Utils.expenseToCSV(ctx, previous, customFields);
            let currSection = Utils.expenseToCSV(ctx, current, customFields);
            const currArray: string[] = currSection.split(",");
            // remove extra space added at the end of currSection if values are empty spaces
            if (
              type === ChangeType.delete &&
              currHeader &&
              currArray?.length > currHeader?.length
            ) {
              currSection = _.take(currArray, currHeader.length).join(",");
            }
            csv = ChangeReporter.joinSections({
              csv,
              prevSection,
              currSection,
              type,
              addNewLine: true,
            });
          }
          callback(null, csv);
        } catch (err) {
          ctx.logger.error("Transform expenses to CSV error: ", err);
          // @ts-expect-error TS2345
          callback(err);
        }
      },
    });
  }

  static getTransformXLSStream(
    ctx: IContext,
    { customFields, currHeaderLength, job }: GetTransformXLSStreamInput,
  ): Transform {
    let rowCount = 0;
    ctx.logger.info("Start transform XLS stream");
    return new Transform({
      objectMode: true,
      transform(
        changeObj: {
          current: IExportExpense;
          meta: { type: ChangeType };
          previous: IExportExpense;
        },
        _encoding: string,
        callback: TransformCallback,
      ) {
        try {
          if (changeObj && Object.keys(changeObj)?.length === 0) {
            callback(null, []);
            return;
          }
          if (rowCount % 5000 === 0) {
            ctx.logger.info(`Change Transform process. Done ${rowCount} items.`);
          }
          let prevSection: string[];
          let currSection: string[];
          const {
            current,
            previous,
            meta: { type },
          } = changeObj;
          if (ctx.user.hasToggle("expense.export.formDriven")) {
            rowCount += 1;
            prevSection = ExportFields.expenseToXLSRow(previous, ctx, job);
            currSection = ExportFields.expenseToXLSRow(current, ctx, job);
          } else {
            rowCount += 1;
            prevSection = Utils.expenseToXLS(ctx, previous, customFields);
            currSection = Utils.expenseToXLS(ctx, current, customFields);
          }
          if (type === ChangeType.delete && currSection.length > currHeaderLength) {
            currSection = currSection.slice(0, currHeaderLength);
          }
          const xlsRow = ChangeReporter.joinSectionsXLS(prevSection, currSection, type);
          callback(null, xlsRow);
        } catch (err) {
          ctx.logger.info("Transform expenses to XLS error: ", err);
          // @ts-expect-error TS2345
          callback(err);
        }
      },
    });
  }

  static getCurrentExpenseStream(ctx: IContext, job: IChangeReportJob) {
    const key = `jobs/${job.ID}/changes/${job.timeStamp}.json`;
    ctx.logger.info(`Getting stream at ${key}`);

    if (!ctx.params?.s3UtilsV2 || !ctx.config?.buckets?.reports) {
      throw new Error("Missing S3UtilsV2 or reports bucket");
    }

    return ctx.params.s3UtilsV2!.readFileStream(ctx.config.buckets.reports, key);
  }

  static async getCurrentExpenseMap(ctx: IContext, job: IExportJob) {
    if (!ctx.params?.s3UtilsV2 || !ctx.config?.buckets?.reports) {
      throw new Error("Missing S3UtilsV2 or reports bucket");
    }

    const bucket = String(ctx.config.buckets.reports);
    const mapKey = `jobs/${job.ID}/changes/expensesMap-${job.timeStamp}.json`;
    const s3Object = await ctx.params.s3UtilsV2!.readFile(bucket, mapKey);
    // @ts-expect-error TS18048
    return JSON.parse(s3Object.Body.toString());
  }

  static async getPreviousStateBuffer(ctx: IContext, job: IChangeReportJob): Promise<Buffer> {
    try {
      if (!ctx.params?.s3UtilsV2 || !ctx.config?.buckets?.reports) {
        throw new Error("Missing S3UtilsV2 or reports bucket");
      }

      const bucket = String(ctx.config.buckets.reports);
      const prefix = `jobs/${job.ID}/changes/`;
      const delimiter = "/";

      const changesFolder = await ctx.params.s3UtilsV2!.getListObject(bucket, prefix, delimiter);
      const orderingKeys = _.orderBy(
        changesFolder?.Contents?.filter((item) => !item.Key?.includes("expensesMap")),
        ["Key"],
        ["desc"],
      );
      if (orderingKeys.length <= 1) {
        const key = `jobs/${job.ID}/${job.parentRequestID}.json`;
        const s3Object = await ctx.params.s3UtilsV2!.readFile(bucket, key);
        return s3Object?.Body as Buffer;
      } else {
        const s3Object = await ctx.params.s3UtilsV2!.readFile(bucket, orderingKeys[1]?.Key ?? "");
        // @ts-expect-error TS18048
        const s3Buffer = s3Object.Body.toString().slice(12);
        return Buffer.from(s3Buffer);
      }
    } catch (err) {
      ctx.logger.error("get previous state Buffer error: ", err);
      throw err;
    }
  }

  static async getPreviousMap(ctx: IContext, job: IChangeReportJob): Promise<any> {
    try {
      if (!ctx.params?.s3UtilsV2 || !ctx.config?.buckets?.reports) {
        throw new Error("Missing S3UtilsV2 or reports bucket");
      }

      const bucket = String(ctx.config.buckets.reports);
      const prefix = `jobs/${job.ID}/changes/`;
      const delimiter = "/";

      const changesFolder = await ctx.params.s3UtilsV2!.getListObject(bucket, prefix, delimiter);
      const orderingKeys = _.orderBy(
        changesFolder?.Contents?.filter((item) => item?.Key?.includes("expensesMap")),
        ["Key"],
        ["desc"],
      );

      const key =
        orderingKeys.length <= 1
          ? `jobs/${job.ID}/expensesMap-${job.parentRequestID}.json`
          : orderingKeys[1]?.Key;

      const s3Object = await ctx.params.s3UtilsV2!.readFile(bucket, key ?? "");
      // @ts-expect-error TS18048
      return JSON.parse(s3Object.Body.toString());
    } catch (err) {
      ctx.logger.error("get previous expenses Map error: ", err);
      throw err;
    }
  }

  private static joinSections({
    csv,
    prevSection,
    currSection,
    type,
    addNewLine = false,
  }: JoinSectionsInput): string {
    const newLine = "\r\n";
    // Add a new line, and the two sections with "type" in between to csv
    return addNewLine
      ? `${csv}${newLine}${currSection},"${type}",${prevSection}`
      : `${csv}${currSection},"${type}",${prevSection}`;
  }

  private static joinSectionsXLS(
    prevSection: string[],
    currSection: string[],
    type: string,
  ): string[] {
    return [...currSection, type, ...prevSection];
  }

  static calculateExpenseChange(
    ctx: IContext,
    { currentSnapshotData, previousSnapshotData, compareKeys }: CalculateExpenseChangeInput,
  ) {
    ctx.logger.verbose("Calculating expense changes:", {
      currentSnapshotData,
      previousSnapshotData,
      compareKeys,
    });

    const { current, previous, changeType, updates } = this.diffExpenseSnapshots(
      currentSnapshotData,
      previousSnapshotData,
      compareKeys,
    );

    if (!changeType) {
      return null;
    }
    return { current, previous, meta: { type: changeType, updates } };
  }

  static diffExpenseSnapshots(
    current: IExportExpense | null,
    previous: IExportExpense | null,
    compareKeys: string[],
  ) {
    let changeType: ChangeType | null = null;

    const insertDetected = current && !previous;
    const deleteDetected = !current && previous;

    if (insertDetected) changeType = ChangeType.insert;
    if (deleteDetected) changeType = ChangeType.delete;

    const updates = changeType ? [] : this.detectFieldChanges(current, previous, compareKeys);

    if (updates.length > 0) {
      return {
        current,
        previous,
        changeType: ChangeType.update,
        updates,
      };
    } else if (changeType === ChangeType.insert) {
      return {
        current,
        previous: null,
        changeType,
        updates,
      };
    } else {
      return {
        current: null,
        previous,
        changeType,
        updates,
      };
    }
  }

  static detectFieldChanges(
    current: IExportExpense | null,
    previous: IExportExpense | null,
    compareKeys: string[],
  ) {
    const updates: { currentVal: unknown; field: string; previousVal: unknown }[] = [];
    // Diff specified fields
    const isOOP = (current ?? previous)?.isOOP ?? false;
    const fields = isOOP ? ["status", ...compareKeys] : compareKeys;

    fields.forEach((key) => {
      const currentVal = _.get(current, key);
      const previousVal = _.get(previous, key);
      // CV3-6661: We are not interested in OOP expenses status changes after they were approved
      if (key === "status" && previousVal === "approved" && currentVal === "readyToPost") {
        return;
      }

      if (!_.isEqual(currentVal, previousVal)) {
        updates.push({ field: key, currentVal, previousVal });
      }
    });
    return updates;
  }

  private static getHeaderForXLSFile(
    ctx: IContext,
    exportFields: string[],
    customFields: ICustomField[],
  ) {
    ctx.logger.info("Start generating header for XLS file...");
    const header: string[] = Utils.generateHeaderForXlsFile(ctx, exportFields, customFields);
    const prevHeader: string[] = header.map((name) =>
      ExportFields.getExportFieldHeaderXLS(name, "Previous"),
    );
    const currHeader: string[] = header.map((name) =>
      ExportFields.getExportFieldHeaderXLS(name, "Current"),
    );
    const commonHeader: string[] = ChangeReporter.joinSectionsXLS(
      prevHeader,
      currHeader,
      "Operation",
    );
    ctx.logger.info("End generating header for XLS file...");
    return commonHeader;
  }

  private static async deleteCurrentStateFromS3(
    ctx: IContext,
    { currentFileKey, currentMapFileKey }: { currentFileKey: string; currentMapFileKey: string },
  ) {
    if (currentFileKey.length && currentMapFileKey.length) {
      if (!ctx.params?.s3UtilsV2 || !ctx.config?.buckets?.reports) {
        throw new Error("Missing S3UtilsV2 or reports bucket");
      }

      // delete current process failed, delete current state from S3
      await ctx.params.s3UtilsV2!.deleteFile(ctx.config.buckets.reports, currentFileKey);
      await ctx.params.s3UtilsV2!.deleteFile(ctx.config.buckets.reports, currentMapFileKey);
    }
  }
}
