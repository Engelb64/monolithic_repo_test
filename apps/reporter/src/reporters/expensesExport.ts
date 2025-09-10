import { PassThrough, pipeline as pipelineCb, Transform } from "stream";
import { promisify } from "util";
import XLSWriteStream from "@atomictech/xlsx-write-stream";

import { CIDError, type IContext } from "@core/common";

import { Util, type IExportExpense } from "../util";
import { ExportFormat, JobStatus, ScheduledJobType, type IExportJob } from "../validators";
import { Utils, type ICustomField } from "./utils";

const pipeline = promisify(pipelineCb);

// Safe JSON.stringify that handles circular references
function safeStringify(obj: any): string {
  const seen = new WeakSet();
  try {
    return JSON.stringify(obj);
  } catch (error) {
    if (error.message.includes('circular')) {
      return JSON.stringify(obj, (key, value) => {
        if (typeof value === 'object' && value !== null) {
          if (seen.has(value)) return '[Circular Reference]';
          seen.add(value);
        }
        return value;
      });
    }
    throw error;
  }
}

export class ExportExpenses {
  // Step 1: download and correlate to local JSON storage
  static async download(ctx: IContext, job: IExportJob, sessionFolder: string) {
    try {
      const { dataStream, transformStream } = await Util.prepareJSON(ctx, job);
      const fileName = Util.makeFileName(job, "json");
      let chunkCount = 0;
      let hasData = false;
      let byteSize = 1;
      const jsonExpensesMap = {};

      const transformToJson = new Transform({
        objectMode: true,
        transform(expense: IExportExpense, _encoding, callback) {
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
          // Safe JSON.stringify that handles circular references
          let expenseString = safeStringify(expense);
          
          jsonExpensesMap[expense.ID] = [byteSize, byteSize + Buffer.from(expenseString).length];
          byteSize = byteSize + Buffer.from(expenseString).length + 1;
          expenseString = chunkCount === 0 ? "[" + expenseString : "," + expenseString;
          chunkCount += 1;
          hasData = true;
          callback(null, expenseString);
        },
        flush(callback) {
          hasData ? this.push("]") : this.push("[]");
          callback();
        },
      });

      if (!ctx.params?.s3UtilsV2 || !ctx.config?.buckets?.reports) {
        throw new Error("Missing S3UtilsV2 or reports bucket");
      }

      const { stream: writingToS3stream, promise } = ctx.params.s3UtilsV2.uploadStream(
        ctx.config.buckets.reports,
        `${sessionFolder}/${fileName}`,
        "application/json",
      );

      await Utils.updateJobStatus(ctx, job, {
        ID: job.ID,
        orgID: job.orgID,
        status: JobStatus.pending,
        progress: {
          type: "expense_gathering",
        },
      });

      try {
        await pipeline(dataStream, transformStream, transformToJson, writingToS3stream);
        await promise;
      } catch (pipelineError) {
        /* c8 ignore next */
        ctx.logger.error("Pipeline error during export", { 
          error: CIDError.exposeErrorProperties(pipelineError),
          jobID: job.ID,
          orgID: job.orgID 
        });
        throw pipelineError;
      }

      if (!hasData) {
        ctx.logger.warn("No expenses for create report.");
        await Utils.updateJobStatus(ctx, job, {
          ID: job.ID,
          orgID: job.orgID,
          status: JobStatus.noOperation,
          warning: "There are no expenses in ready to post status in the selected date range",
        });
        throw new Error("Empty data");
      }

      // save jsonExpensesMap in S3 for change report
      ctx.params.jsonExpensesMap = jsonExpensesMap;
      await ctx.params.s3UtilsV2.writeFile(
        ctx.config.buckets.reports,
        `${sessionFolder}/expensesMap-${fileName}`,
        JSON.stringify(jsonExpensesMap),
        "application/json",
      );
    } catch (err) {
      // @ts-expect-error TS2339
      if (err?.message !== "Empty data") {
        ctx.logger.error("Could not create JSON", err);
      }
      throw err;
    }
  }

  // Step 2: convert JSON to CSV/XLS format
  static async convert(ctx: IContext, job: IExportJob) {
    try {
      ctx.logger.info(`Start convert JSON to ${job.format} format`);

      await Utils.updateJobStatus(ctx, job, {
        ID: job.ID,
        orgID: job.orgID,
        status: JobStatus.pending,
        progress: {
          type: "export_generation",
        },
      });

      let resultFilePath = "";
      const jsonExpensesMap = ctx.params?.jsonExpensesMap;
      const dataFileName = Util.makeFileName(job, "json");
      const jobType = job?.type ?? ScheduledJobType.exports;
      const intermediateData = Util.getJobJSONFileStream(ctx, {
        jobID: job.ID,
        type: jobType,
        fileName: dataFileName,
      });

      if (!intermediateData) {
        ctx.logger.error("No data from JSON file", dataFileName);
        throw new Error("No data from JSON file");
      }

      let customFields: ICustomField[] = [];
      let exportFields: string[] = [];

      if (!ctx.user.hasToggle("expense.export.formDriven")) {
        customFields = await Utils.getCustomFieldsIn(ctx, job.orgID);
        exportFields = await Utils.getExportFieldsAsPerFeatureToggles(ctx, job.orgID);
      }

      let helperBuffer = Buffer.from("");
      let position = 0;
      const transformExpenses = new Transform({
        objectMode: true,
        transform(data, _encoding, callback) {
          try {
            helperBuffer = Buffer.concat([helperBuffer, data]);
            for (const key in jsonExpensesMap) {
              // calculation position
              const [first, second] = jsonExpensesMap[key];
              if (helperBuffer.length + position >= first) {
                helperBuffer = helperBuffer.slice(first - position);
                position = first;
              }
              if (helperBuffer.length + position < second) {
                // the buffer contains only a part of the expense, call callback to get next chunk
                return callback();
              }
              // get buffer part with expense
              const stringWithObject = helperBuffer.slice(0, second - position);
              // save the rest of the buffer and update position
              helperBuffer = helperBuffer.slice(second - position);
              position = second;
              // delete the received expense key
              delete jsonExpensesMap[key];
              // push expense for next stream
              let expense;
              try {
                expense = JSON.parse(stringWithObject.toString());
              } catch (error) {
                ctx.logger.error(`Error parsing buffer for expense ${key}: `, {
                  error,
                  buffer: stringWithObject.toString(),
                });
              }
              if (expense) {
                this.push(expense);
              }
            }
            callback();
          } catch (err) {
            ctx.logger.error("Error when transform Buffer to Expense: ", { err });
            // @ts-expect-error TS2345
            callback(err);
          }
        },
      });

      const { startDate, endDate } = Util.parseJobDatesForFile(job);
      const filePath: string = Util.getS3JobOutFolder(job);
      const fileName = `expenses-export-${startDate}-${endDate}`;

      let transformFileStream: Transform;
      let fileType: string;
      let additionalStream: Transform;

      if (job.format == ExportFormat.xls) {
        // transform XSL
        transformFileStream = Utils.createTransformXlsStream(ctx, customFields, job);
        const headerColumns = Utils.generateHeaderForXlsFile(ctx, exportFields, customFields);
        // data for XLS file
        resultFilePath = `${filePath}/${fileName}.xlsx`;
        fileType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        additionalStream = new XLSWriteStream({ header: true, columns: headerColumns });
      } else {
        // transform CSV
        transformFileStream = Utils.createTransformCsvStream(ctx, {
          customFields,
          fieldsForExport: exportFields,
          job,
        });
        // data for CVS stream
        resultFilePath = `${filePath}/${fileName}.csv`;
        fileType = "text/csv; charset=utf-8";
        additionalStream = new PassThrough({ highWaterMark: 16 * 1024 * 1024 });
      }

      try {
        if (!ctx.params?.s3UtilsV2 || !ctx.config?.buckets?.reports) {
          throw new Error("Missing S3UtilsV2 or reports bucket");
        }

        const { stream: writingToS3stream, promise } = ctx.params.s3UtilsV2.uploadStream(
          ctx.config.buckets.reports,
          resultFilePath,
          fileType,
          { jobID: job.ID },
        );
        await pipeline(
          intermediateData,
          transformExpenses,
          transformFileStream,
          additionalStream,
          writingToS3stream,
        );
        await promise;
      } catch (err) {
        ctx.logger.error(`Convert: pipeline error for ${resultFilePath}`, err);
        throw err;
      }
      ctx.logger.info(`End convert JSON to ${job.format}`);
      await Utils.updateJobStatus(ctx, job, {
        ID: job.ID,
        orgID: job.orgID,
        status: JobStatus.complete,
        path: resultFilePath,
      });
    } catch (err) {
      ctx.logger.error("Expenses export failed with error:", err);
      throw err;
    }
  }

  static async go(ctx: IContext, job: IExportJob) {
    try {
      const jobRoot: string = Util.getReportBucketTempPath(job.ID);

      if (!job.startDate && !job.endDate) {
        ctx.logger.error("Start and end date required for time range");
        throw new Error("Start and end date required for time range");
      }

      const user = await Utils.getUserByID(ctx, job.requestedByUser);
      ctx.user.hasToggle = function hasToggle(toggleName: string): boolean {
        return Boolean(this.toggles?.includes(toggleName));
      };
      Utils.copyUserInfoInto(ctx, user);

      ctx.logger.info(`Exporting expenses for orgID: ${job.orgID}`);

      await ExportExpenses.download(ctx, job, jobRoot);

      await ExportExpenses.convert(ctx, job);

      ctx.logger.info("Export completed!");
    } catch (error) {
      // @ts-expect-error TS2339
      if (error?.message === "Empty data") {
        // @ts-expect-error TS2339
        ctx.logger.info(error?.message);
        return;
      } else {
        await Utils.updateJobStatus(ctx, job, {
          ID: job.ID,
          orgID: job.orgID,
          status: JobStatus.failed,
          error,
        });
      }
      ctx.logger.error("Failed Export with error:", { error });
      throw error;
    }
  }
}
