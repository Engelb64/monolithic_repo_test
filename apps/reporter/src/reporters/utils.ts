import { Transform } from "stream";
import _ from "lodash";

import { Utils as CloudUtils, Time, type IContext, type IUserExternal } from "@core/common";

import { ExportFields } from "../ExportFields";
import { Util, type IExportExpense } from "../util";
import type { IExportJob, IExportJobResults } from "../validators";

const CUSTOM_FIELDS_FILENAME = "custom-fields.json";
const DEV_CID_CONFIG_BUCKET = "cid-dev-config-bucket-cd665cef-e301-4cad-92df-ad1468cb3ec4";
const STAGE_CID_CONFIG_BUCKET = "cid-stage-config-bucket-cd665cef-e301-4cad-92df-ad1468cb3ec4";
const PROD_CID_CONFIG_BUCKET = "tsid-prod-config-bucket-cd665cef-e301-4cad-92df-ad1468cb3ec4";

export const exportFields = (currencyCode) => [
  "Name",
  "Employee ID",
  "Last 4 of card",
  `Amount (${currencyCode})`, // TODO Use org's currencyCode
  "Merchant",
  "Date",
  "Cost Center",
  "Expense Type",
  "GL Code",
  "Transaction ID",
  "ID",
  "Personal",
  "Status",
  "Reimbursable",
  "Reimbursement Status",
  "Source",
  "Business Purpose",
  "Notes",
];

export type ICustomField = {
  columnName: string;
  property: string;
};

type CreateTransformCsvStreamInput = {
  customFields: ICustomField[];
  fieldsForExport: string[];
  job?: IExportJob;
};

// Regex finds return chars
const notesCleanRe = /(\r\n|\n|\r)/gm;

export class Utils {
  static async updateJobStatus(ctx: IContext, job: IExportJob, results: IExportJobResults) {
    try {
      await Util.writeEvent(ctx, {
        eventType: "jobStatusUpdate",
        orgID: job.orgID,
        value: results,
      });
    } catch (err) {
      ctx.logger.error("Failed to update job status", err);
      throw err;
    }
  }

  static async getCustomFieldsIn(ctx: IContext, orgID: string): Promise<ICustomField[]> {
    try {
      let configBucket = DEV_CID_CONFIG_BUCKET;
      if (ctx.env === "prod") {
        configBucket = PROD_CID_CONFIG_BUCKET;
      } else if (ctx.env === "stage") {
        configBucket = STAGE_CID_CONFIG_BUCKET;
      }
      const params = { Bucket: configBucket, Key: CUSTOM_FIELDS_FILENAME };
      ctx.logger.info(`Getting ${CUSTOM_FIELDS_FILENAME} from S3...`, params);

      if (!ctx.params?.s3UtilsV2) {
        throw new Error("Missing S3UtilsV2 or reports bucket");
      }

      const data = await ctx.params.s3UtilsV2.readFile(configBucket, CUSTOM_FIELDS_FILENAME);

      // @ts-expect-error TS18048
      const allOrgsCustomFields = JSON.parse(data.Body.toString());

      let allCustomFieldsInOrg: ICustomField[] = [];
      const orgEntry = _.find(allOrgsCustomFields.orgs, (org) => {
        return org.ID === orgID;
      });
      if (orgEntry?.fields) {
        allCustomFieldsInOrg = orgEntry.fields;
      }
      ctx.logger.info(`Got ${CUSTOM_FIELDS_FILENAME} from S3...`);

      return allCustomFieldsInOrg;
    } catch (err) {
      ctx.logger.error(`Error retrieving ${CUSTOM_FIELDS_FILENAME} from S3.`, err);
      return Promise.resolve([]);
    }
  }

  static async getUserByID(ctx: IContext, ID = ""): Promise<IUserExternal> {
    try {
      const request = CloudUtils.getLambdaServiceRequest(
        "users",
        3,
        0,
        "GET",
        "/v3.0/{userID}/private",
        ctx,
      );

      request.pathParams = { userID: ID };
      request.queryParams = { getaccessdata: "true" };

      return await request.send();
    } catch (err) {
      ctx.logger.error(`Failed to get user with ID ${ID} that requested the job.`, err);
      throw err;
    }
  }

  static copyUserInfoInto(ctx: IContext, fromUser: IUserExternal) {
    ctx.user.ID = fromUser.ID;
    ctx.user.orgID = fromUser.orgID;
    ctx.user["toggles"] = fromUser.toggles;
    ctx.user.roles = fromUser.roles;
    ctx.user.permissions = fromUser.permissions;
    ctx.user.constraints = fromUser.constraints;
    ctx.user.insightsViewerOf = fromUser.insightsViewerOf;
  }

  static async getExportFieldsAsPerFeatureToggles(ctx: IContext, orgID: string) {
    const orgData = await Util.getOrganizationByID(ctx, orgID).catch((err) => {
      ctx.logger.error("Error forming headers", err);
    });
    const currencyCode = orgData?.currencyCode;
    const headers = exportFields(currencyCode || "USD");
    const exportFieldsClone = _.clone(headers);

    if (!ctx.user.hasToggle("expense.export.employeeID")) {
      // Removing Employee ID column
      _.remove(exportFieldsClone, function (field) {
        return field === "Employee ID";
      });
    }

    if (!ctx.user.hasToggle("expense.export.cardLast4")) {
      // Removing Last 4 of Card column
      _.remove(exportFieldsClone, function (field) {
        return field === "Last 4 of card";
      });
    }

    if (!ctx.user.hasToggle("expenses.reimbursement.direct")) {
      // Removing Employee ID column
      _.remove(exportFieldsClone, function (field) {
        return field === "Reimbursement Status";
      });
    }
    return exportFieldsClone;
  }

  static createExpenseArray(ctx: IContext, expense: IExportExpense, customFields: ICustomField[]) {
    const date = Time.toFormattedDate(expense?.postedDateTime) ?? "";
    const amount: number = expense.amount ?? Number.NaN;
    const amountString = CloudUtils.toUSD(amount, false);
    const expenseArray = [expense.userFullName];
    let statusCode: string = expense?.status ?? "";

    switch (statusCode) {
      case "readyToSubmit":
      case "unsubmitted":
      case "pendingSettlement":
        statusCode = "incomplete";
        break;
      case "submitted":
        statusCode = "pending approval";
        break;
      case "rejected":
        statusCode = "denied";
        break;
      default:
        break;
    }

    const isPersonal = expense.isPersonal === true ? "Yes" : "No";

    let reimbursable = "N/A";
    let reimbursementStatus = "N/A";
    let source = "";
    if (expense.isOOP) {
      source = "Out Of Pocket";
      if (["submitted", "approved"].includes(expense.status)) {
        reimbursable = "Yes";
      } else if (expense.status === "rejected") {
        reimbursable = "No";
      } else if (expense.status === "readyToPost") {
        // Expense is archived, check if it has rejectedDateTime
        reimbursable = expense.rejectedDateTime ? "No" : "Yes";
      }

      if (expense.fields?.reimbursement) {
        const { reimbursement } = expense.fields;
        reimbursementStatus = reimbursement.status;

        if (!reimbursement.isReimbursable && reimbursable === "Yes") {
          reimbursable = "No";
        }
      }
    } else {
      // If we are in this block that means expense is not OOP so check for whether card field is present
      // If expense does not have card field we can assume the source is Debit
      source = expense.card?.type ? _.startCase(expense.card.type) : "Debit";
    }

    if (expense.notes === null) {
      expense.notes = " ";
    }

    const notes = (expense?.notes ?? "").replace(notesCleanRe, " ");

    if (ctx.user.hasToggle("expense.export.employeeID")) {
      expenseArray.push(expense.employeeID);
    }

    if (ctx.user.hasToggle("expense.export.cardLast4")) {
      expenseArray.push(expense.cardLast4);
    }

    expenseArray.push(
      amountString,
      expense?.merchant?.name ?? "",
      date,
      expense?.costCenterName ?? "",
      expense?.expenseTypeName ?? "",
      expense?.glCode ?? "",
      expense?.transactionID ?? "",
      expense?.ID ?? "",
      isPersonal,
      statusCode,
      reimbursable,
    );

    if (ctx.user.hasToggle("expenses.reimbursement.direct")) {
      expenseArray.push(reimbursementStatus);
    }

    expenseArray.push(source, expense?.purpose ?? "", notes);

    customFields.forEach((customField) => {
      // Here we should maintain same order as in columns names of these fields
      const customFieldValue = _.get(expense.customFields, String(customField.property), "");
      expenseArray.push(customFieldValue);
    });

    return expenseArray;
  }

  static expenseToCSV(ctx: IContext, expense: IExportExpense, customFields: ICustomField[] = []) {
    if (!expense) {
      let blank = "";

      // just return the commas that would seperate the items if they existed.
      for (let i = 0; i < exportFields.length + customFields.length - 1; i++) {
        blank += " ,";
      }

      return blank;
    }
    const delimiter = ",";
    return Utils.createExpenseArray(ctx, expense, customFields)
      .map(Util.quoteValue)
      .join(delimiter);
  }

  static expenseToXLS(ctx: IContext, expense: IExportExpense, customFields: ICustomField[] = []) {
    if (!expense) return [];
    return Utils.createExpenseArray(ctx, expense, customFields);
  }

  static createTransformCsvStream(
    ctx: IContext,
    { customFields, fieldsForExport, job }: CreateTransformCsvStreamInput,
  ) {
    let rowCount = 0;
    ctx.logger.info("Start transform CSV stream");
    return new Transform({
      objectMode: true,
      transform(data: IExportExpense, _encoding, callback) {
        try {
          if (rowCount % 5000 === 0) {
            ctx.logger.info(`CSV Transform process: done ${rowCount} items.`);
          }
          let statementString: string;
          if (ctx.user.hasToggle("expense.export.formDriven")) {
            if (rowCount === 0) {
              rowCount += 1;
              statementString = ExportFields.getExportFieldsHeaderString();
              const expenseString = ExportFields.expenseToCSVRow(ctx, {
                expense: data,
                addNewLine: true,
                job,
              });

              statementString = `${Util.BOM}${statementString}${expenseString}`;
              callback(null, statementString);
            } else {
              rowCount += 1;
              const expenseString = ExportFields.expenseToCSVRow(ctx, {
                expense: data,
                addNewLine: true,
                job,
              });

              callback(null, expenseString);
            }
          } else {
            const newLine = "\r\n";
            let customFieldsColumns = "";
            if (rowCount === 0) {
              rowCount += 1;
              if (customFields.length !== 0) {
                const customFieldsNames: string[] = _.map(
                  customFields,
                  (customField: ICustomField): string => {
                    return customField.columnName;
                  },
                );
                customFieldsColumns = ", " + customFieldsNames.join(", ");
              }
              statementString = fieldsForExport.join(", ") + customFieldsColumns + newLine;
              const expenseString = Utils.expenseToCSV(ctx, data, customFields) + newLine;
              statementString = `${Util.BOM}${statementString}${expenseString}`;
              callback(null, statementString);
            } else {
              rowCount += 1;
              const expenseString = Utils.expenseToCSV(ctx, data, customFields) + newLine;
              callback(null, expenseString);
            }
          }
        } catch (err) {
          ctx.logger.error("Error when transform Expenses to CSV: ", err);
          // @ts-expect-error TS2345
          callback(err);
        }
      },
    });
  }

  static createTransformXlsStream(
    ctx: IContext,
    customFields: ICustomField[],
    job?: IExportJob,
  ): Transform {
    let rowCount = 0;
    ctx.logger.info("Start transform XLS stream");
    return new Transform({
      objectMode: true,
      transform(data, encoding, callback) {
        try {
          if (rowCount % 5000 === 0) {
            ctx.logger.info(`XLS Transform process: done ${rowCount} items.`);
          }
          if (ctx.user.hasToggle("expense.export.formDriven")) {
            rowCount += 1;
            const expenseArray = ExportFields.expenseToXLSRow(data, ctx, job);
            callback(null, expenseArray);
          } else {
            rowCount += 1;
            const expenseArray = Utils.expenseToXLS(ctx, data, customFields);
            callback(null, expenseArray);
          }
        } catch (err) {
          ctx.logger.error("Error when transform Expenses to XSL: ", err);
          // @ts-expect-error TS2345
          callback(err);
        }
      },
    });
  }

  static generateHeaderForXlsFile(
    ctx: IContext,
    fieldsForExport: string[],
    customFields: ICustomField[],
  ): string[] {
    if (ctx.user.hasToggle("expense.export.formDriven")) {
      return ExportFields.getExportFieldsHeaderArray();
    }

    const customFieldsColumns = customFields?.map((customField) => customField.columnName) ?? [];

    return [...fieldsForExport, ...customFieldsColumns];
  }
}
