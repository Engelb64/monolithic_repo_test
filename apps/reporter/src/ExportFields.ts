import _ from "lodash";

import {
  FieldUIType,
  TravelInsightsViewName,
  type IExpense,
  type IFieldRecord,
} from "@core/center-sdk";
import { Time, Utils, type IContext } from "@core/common";

import { TravelInsights } from "./TravelInsights";
import { Util, type IExportExpense } from "./util";
import { ExportFormat, type IExportJob } from "./validators";

type CharacterLimit = {
  end: number;
  start: number;
};

type IExportDecorations = {
  characterLimit?: CharacterLimit;
  delimiter?: string;
  fieldIDs?: string[];
  parentOnly?: boolean;
  subfield?: {
    index?: number;
    properties?: [string];
  };
};

export type IExportFormField = {
  decorations?: Partial<IFieldRecord & IExportDecorations>;
  referenceID?: string;
} & IFieldRecord;

type ExpenseToCSVRowInput = {
  expense: IExpense;
  addNewLine?: boolean;
  job?: IExportJob;
};

type GetSpecificFieldValueByPropertyAndTypeInput = {
  expense: IExportExpense;
  field: IExportFormField;
  job?: IExportJob;
};

let exportFields: IExportFormField[] = [];
let expenseFieldsMap: Record<string, IExportFormField> = {};
const newLine = "\r\n";
const delimiter = ",";

// Regex finds return chars
const notesCleanRe = /(\r\n|\n|\r)/gm;

export class ExportFields {
  static readonly currencyRegex = /^(\$?[0-9-]+)\.([0-9]{2})$/g;
  static readonly nonConvertibleLists = ["amount"];

  static async getExportForms(ctx: IContext, orgID: string) {
    const request = Utils.getLambdaServiceRequest("forms", 3, 0, "GET", "/v3.0/exportforms", ctx);

    request.queryParams = {
      orgid: orgID,
      embedfieldproperties: "true",
      showcentermanagedfields: "true",
      draft: "false",
    };
    const exportForms = await request.send();
    ctx.logger.verbose(`GET Export forms for orgID ${orgID} got forms.`, exportForms);

    if (!Array.isArray(exportForms) || exportForms.length === 0) {
      const errorMessage = `Export forms for orgID ${orgID} not found`;
      ctx.logger.warn(errorMessage);
      throw new Error(errorMessage);
    }

    ctx.logger.info(`GET Export forms for orgID ${orgID} got ${exportForms.length} forms.`);
    return exportForms;
  }

  static async getExpenseFields(ctx: IContext, orgID: string) {
    const fieldsRequest = Utils.getLambdaServiceRequest("forms", 3, 0, "GET", "/v3.0/fields", ctx);

    fieldsRequest.queryParams = { orgid: orgID, showcentermanagedfields: "true" };
    const expenseFields = await fieldsRequest.send();
    ctx.logger.verbose(`GET Expense fields for orgID ${orgID} got fields.`, expenseFields);

    if (!_.isNil(expenseFields)) {
      ctx.logger.info(`GET Expense fields for orgID ${orgID} got ${expenseFields.length} fields.`);
      expenseFieldsMap = _.keyBy(expenseFields, "ID");
    }
    return expenseFields;
  }

  static async init(ctx: IContext, orgID: string, viewName?: TravelInsightsViewName) {
    try {
      const expenseFields = await this.getExpenseFields(ctx, orgID);

      if (viewName && Object.values(TravelInsightsViewName).includes(viewName)) {
        const travelInsightsFields = TravelInsights.getFormFields(expenseFields, viewName);

        const exportForms = await this.getExportForms(ctx, orgID);
        ctx.logger.info("Insights export: validating custom export form fields", {
          orgID,
          viewName,
          exportFormsCount: exportForms.length,
          firstFormFieldsCount: exportForms[0]?.fields?.length || 0,
        });
        const customExportFormFields =
          exportForms[0]?.fields?.filter((field) => field.decorations?.property) || [];

        if (customExportFormFields.length > 0) {
          ctx.logger.info("Insights export: custom export form fields found", {
            orgID,
            viewName,
            customFieldsCount: customExportFormFields.length,
            customFieldsProperties: customExportFormFields.map((f) => ({
              ID: f.ID,
              property: f.decorations?.property,
              name: f.decorations?.name,
              checkParent: f.checkParent,
            })),
          });
        } else {
          ctx.logger.info("Insights export: no custom export form fields found", {
            orgID,
            viewName,
            totalFormFields: exportForms[0]?.fields?.length || 0,
            fieldsWithDecorations:
              exportForms[0]?.fields?.filter((f) => f.decorations)?.length || 0,
            fieldsWithDecorationsProperty:
              exportForms[0]?.fields?.filter((f) => f.decorations?.property)?.length || 0,
          });
        }

        // Combine TravelInsights fields with custom export form fields
        exportFields = [...travelInsightsFields, ...customExportFormFields];
        return exportFields;
      }

      const exportForms = await this.getExportForms(ctx, orgID);

      ctx.logger.info(
        `Form ${exportForms[0].ID} ${exportForms[0].createdDateTime} will be used for org ${orgID}.`,
      );

      if (!exportForms[0].fields?.length) {
        const errorMessage = `There are no fields in the form ${exportForms[0].ID} ${exportForms[0].createdDateTime}s.`;
        ctx.logger.warn(errorMessage);
        throw new Error(errorMessage);
      }

      exportFields = exportForms[0].fields;

      const customFieldsCount = exportFields.filter((field) => field.decorations?.property).length;
      if (customFieldsCount > 0) {
        ctx.logger.info("Export form loaded with custom fields", {
          orgID,
          viewName,
          customFieldsCount,
        });
      }

      return exportFields;
    } catch (err) {
      ctx.logger.error("Get expense forms failed", err);
      throw err;
    }
  }

  static getExportFieldsNames(): string[] {
    return exportFields.map((field) => this.getExportFieldDisplayName(field));
  }

  static getReferencedCustomFieldProperties(): string[] {
    const fieldsPropertiesWithDuplicates = exportFields
      .flatMap((field) => {
        const uiType = field.decorations?.uiType || field.uiType;
        if (uiType === FieldUIType.concatenated) {
          const fieldIDs = field.decorations?.fieldIDs || [];
          return fieldIDs.map((id) => expenseFieldsMap[id]);
        }
        return [field];
      })
      .reduce<string[]>((acc, field) => {
        if (field?.isUserDefined) {
          acc.push(this.getExportFieldProperty(field));
        }

        return acc;
      }, []);

    return [...new Set(fieldsPropertiesWithDuplicates)];
  }

  static getExportFieldDisplayName(field: IExportFormField): string {
    return field.decorations?.name || field.name || "";
  }

  static getExportFieldProperty(field: IExportFormField): string {
    return field.decorations?.property || field.property;
  }

  static getExportFieldHeaderValue(
    item: IExportFormField,
    formatValueFunction: (value: string) => string,
  ): string {
    const { referenceID } = item;
    const name = this.getExportFieldDisplayName(item);
    let field: IExportFormField = item;

    if (referenceID && !name) {
      const referenceField = exportFields.find((f) => f.ID === referenceID);
      field = referenceField || item;
    }
    return formatValueFunction(this.getExportFieldDisplayName(field));
  }

  static getExportFieldsHeaderString(): string {
    return (
      exportFields
        .map((item) =>
          this.getExportFieldHeaderValue(item, (value) => this.getExportFieldHeader(value)),
        )
        .join(delimiter) + newLine
    );
  }

  static getExportFieldsHeaderArray(): string[] {
    return exportFields.map((item) =>
      this.getExportFieldHeaderValue(item, (value) => this.getExportFieldHeaderXLS(value)),
    );
  }

  static getExportFieldHeader(fieldName: string, columnPrefix?: string): string {
    return columnPrefix
      ? Util.quoteValue(`${columnPrefix} ${fieldName}`)
      : Util.quoteValue(fieldName);
  }

  static getExportFieldHeaderXLS(fieldName: string, columnPrefix?: string): string {
    return columnPrefix ? `${columnPrefix} ${fieldName}` : fieldName;
  }

  static expenseToCSVRow(
    ctx: IContext,
    { expense, addNewLine = true, job }: ExpenseToCSVRowInput,
  ): string {
    let csvRowValues = this.expenseToXLSRow(expense, ctx, job);
    if (expense) {
      csvRowValues = csvRowValues.map(Util.quoteValue);
    }

    const rowEnd = addNewLine ? newLine : "";
    return `${csvRowValues.join(delimiter)}${rowEnd}`;
  }

  static expenseToXLSRow(expense, ctx, job?: IExportJob): string[] {
    // Here we should maintain same order as in columns names of these fields
    return expense
      ? exportFields.map((field) =>
          this.getSpecificFieldValueByPropertyAndType(ctx, {
            expense,
            field,
            job,
          }),
        )
      : Array.from<string>({ length: exportFields.length }).fill("");
  }

  static getSpecificFieldValueByPropertyAndType(
    ctx: IContext,
    { expense, field, job }: GetSpecificFieldValueByPropertyAndTypeInput,
  ): string {
    const property = this.getExportFieldProperty(field);
    let exportFieldValue = _.get(expense, property) ?? "";

    if (
      property &&
      property.includes("[") &&
      property.includes("]") &&
      !exportFieldValue &&
      job?.viewName
    ) {
      const [baseProperty] = property.split("[");
      if (baseProperty) {
        const baseValue = _.get(expense, baseProperty);
        ctx.logger.verbose("Custom export field with array notation - empty value", {
          property,
          baseProperty,
          hasBaseValue: !!baseValue,
          baseValueType: typeof baseValue,
          baseValueIsArray: Array.isArray(baseValue),
          baseValueLength: Array.isArray(baseValue) ? baseValue.length : undefined,
          expenseID: expense?.ID,
          isInsightsExport: !!job.viewName,
        });
      }
    }

    // BY DEFAULT USE only uiType to determine proper value transformation
    const uiType = field.decorations?.uiType || field.uiType;

    switch (uiType) {
      case FieldUIType.dateField: {
        // If property is not set - it is Synthetic Current Date Time field
        if (!property) {
          exportFieldValue = expense?.lastExportDateTime || Time.now();
        }
        exportFieldValue = Time.toFormattedDate(exportFieldValue) ?? exportFieldValue;
        break;
      }
      case FieldUIType.dateRange: {
        exportFieldValue = job
          ? `${Time.toFormattedDate(job.startDate)} - ${Time.toFormattedDate(job.endDate)}`
          : exportFieldValue;
        break;
      }
      case FieldUIType.concatenated: {
        const exportFieldsMap = _.keyBy(exportFields, "ID");
        const fieldIDs = field.decorations?.fieldIDs || [];
        const delim = field.decorations?.delimiter || "";

        exportFieldValue = fieldIDs
          .map((id) => exportFieldsMap[id] || expenseFieldsMap[id])
          .reduce<string[]>((acc, exportField) => {
            if (exportField) {
              acc.push(
                this.getSpecificFieldValueByPropertyAndType(ctx, {
                  expense,
                  field: exportField,
                  job,
                }),
              );
            }

            return acc;
          }, [])
          .join(delim);
        break;
      }
      case FieldUIType.currencyField: {
        exportFieldValue = this.formatCurrencyField(exportFieldValue, property, job?.format);
        break;
      }
      case FieldUIType.textField: {
        // If property is not set - it is Synthetic File Posting Date field
        if (!property) {
          exportFieldValue = job?.filePostingDate ?? exportFieldValue;
        }
        break;
      }
    }

    // This should be eventually replaced with recursive call
    // getSpecificFieldValueByPropertyAndType(exportFieldValue, subfield, ctx, job)
    // to support more then just concatenated subfields with hardcoded ' / ' delimiter
    if (field?.decorations?.subfield) {
      const subfield = field.decorations?.subfield || {};
      exportFieldValue = subfield.properties
        ?.map((prop) => _.get(exportFieldValue, `[${subfield.index}].${prop}`) ?? "")
        // Heuristic date detection here, because we did not specify uiType for each property
        .map((value) => Time.toFormattedDate(value) || value)
        .filter((value) => !!value)
        .join(" / ");
    }

    // Overrides for specific properties. AVOID adding anything here at all costs!
    switch (property) {
      case "status": {
        switch (exportFieldValue) {
          case "readyToSubmit":
          case "unsubmitted":
          case "pendingSettlement":
            exportFieldValue = "Unsubmitted";
            break;
          case "submitted":
            exportFieldValue = "In Review";
            break;
          case "rejected":
            exportFieldValue = "Denied";
            break;
          case "readyToPost":
            exportFieldValue = "Archived";
            break;
          case "approved":
            exportFieldValue = "Reviewed";
            break;
          default:
            break;
        }
        break;
      }
      // TODO: Handle boolean type more generically
      case "isPersonal": {
        exportFieldValue = exportFieldValue === true ? "Yes" : "No";
        break;
      }
      case "isOOP": {
        // TODO: Any way to avoid all the complexity below?
        let reimbursable = "N/A";
        if (expense.isOOP) {
          const reallyReimbursable =
            Object.keys(expense.fields?.reimbursement ?? {}).length === 0 ||
            expense.fields?.reimbursement?.isReimbursable
              ? "Yes"
              : "No";
          if (["submitted", "approved"].includes(expense.status)) {
            reimbursable = reallyReimbursable;
          } else if (expense.status === "rejected") {
            reimbursable = "No";
          } else if (expense.status === "readyToPost") {
            // Expense is archived, check if it has rejectedDateTime
            reimbursable = expense.rejectedDateTime ? "No" : reallyReimbursable;
          }
        }
        exportFieldValue = reimbursable;
        break;
      }
      case "fields.reimbursement.status": {
        if (exportFieldValue === "") {
          exportFieldValue = "N/A";
        } else if (
          exportFieldValue === "Unpaid" &&
          !!expense.fields?.reimbursement?.scheduledPaymentDateTime
        ) {
          exportFieldValue = "Pending Transfer";
        }
        break;
      }
      case "card.type": {
        let source = "";

        // If we are in this block that means expense is not OOP so check for whether card field is present
        if (expense.card?.type) {
          source = _.startCase(expense.card.type);
        } else {
          // If expense does not have card field we can assume the source is Debit
          source = expense.isOOP ? "Out Of Pocket" : "Debit";
        }

        exportFieldValue = source;
        break;
      }
      case "notes": {
        if (exportFieldValue === null) {
          exportFieldValue = " ";
        }

        exportFieldValue = exportFieldValue.replace(notesCleanRe, " ");
        break;
      }
      // TODO: Handle boolean type more generically
      case "hasReceipts": {
        exportFieldValue = expense.hasReceipts ? "Yes" : "No";
        break;
      }
      // TODO: Handle boolean type more generically
      case "receiptAffidavit.receiptAffidavitAvailable": {
        exportFieldValue =
          !expense.hasReceipts && expense.receiptAffidavit?.receiptAffidavitAvailable
            ? "Yes"
            : "No";
        break;
      }
      case "amount": {
        // Overriding should be avoided if the value has already been handled by the FieldUIType.currencyField case
        // Note that RegExp.test is stateful when used with g flag (it updates RegExp.lastIndex on every call)
        // https://stackoverflow.com/questions/1520800/why-does-a-regexp-with-global-flag-give-wrong-results
        // For that reason, this should NOT be changed from `String.match` to RegExp.test
        exportFieldValue = String(exportFieldValue).match(ExportFields.currencyRegex)
          ? exportFieldValue
          : this.formatCurrencyField(exportFieldValue, property, job?.format);
        break;
      }
      case "ID": {
        const parentOnly = field?.decorations?.parentOnly;
        exportFieldValue = _.isBoolean(parentOnly)
          ? this.getExpenseIDForCustomField(exportFieldValue, parentOnly)
          : ExportFields.truncateFieldValue(exportFieldValue, field.decorations?.characterLimit);
        break;
      }
    }

    if (job?.viewName) {
      exportFieldValue = TravelInsights.overrideTravelInsightsValueByProperty(
        expense,
        exportFieldValue,
        property,
      );
    }

    if (this.nonConvertibleLists.includes(property) && job?.format === ExportFormat.xls) {
      return exportFieldValue;
    }

    return _.isString(exportFieldValue) ? exportFieldValue : JSON.stringify(exportFieldValue);
  }

  static truncateFieldValue(field: string, limit?: CharacterLimit): string {
    const start = Number(limit?.start) || 0;

    const end = Number(limit?.end) || 0;
    if (!(start + end)) return field;
    return field.slice(start - 1, end || field.length);
  }

  static getExpenseIDForCustomField(ID: string, parentOnly: boolean): string {
    const ids = ID.split(" : ");
    if (ids.length === 2) {
      // @ts-expect-error TS2322
      return parentOnly ? ids[0] : ids[1];
    }
    return ID;
  }

  static formatCurrencyField(value: string, property: string, format?: ExportFormat): string {
    let currencyFieldValue: string | number = Number.parseInt(value);
    if (Number.isNaN(currencyFieldValue)) {
      currencyFieldValue = "";
    } else {
      currencyFieldValue = (currencyFieldValue * 0.01).toFixed(2);
      if (property === "amount" && format !== ExportFormat.xls) {
        currencyFieldValue = `$${currencyFieldValue}`;
      }
    }
    return currencyFieldValue;
  }
}
