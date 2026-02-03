import assert from "assert";
import jsonSchema from "jsonschema";
import _ from "lodash";
import moment from "moment";

import { APPROVED_STATUSES, FieldUIType, Forms, type IExpenseForExport } from "@core/center-sdk";
import { CIDError, Time, type IContext } from "@core/common";

import * as swagger from "../../swagger.json";
import { GeneralLedger } from "../clients/GeneralLedger";
import type { IFormField } from "../clients/IFormField";
import type { ExportSettings } from "../connectors/base/ExportSettings";
import type {
  IInstanceExportSettings,
  TMemoFieldSettings,
} from "../connectors/base/IImportExportSettings";
import type { ISourceType } from "../connectors/base/ISourceType";

export type IChangeData = {
  amount: number;
  businessPurpose: string;
  customRecordFieldList: Record<string, string>;
  expenseAccount: {
    code: string;
    externalID: string;
    name: string;
  };
  isOOP: boolean;
  isPersonal: boolean;
  merchantName: string;
  paymentAccount: {
    code: string;
    externalID: string;
    name: string;
  };
  postingDate: string;
  spender: {
    ID: string;
    firstName: string;
    lastName: string;
    name: string;
    employeeID?: string;
  };
  transactionDate: string;
  approved?: boolean;
  costCenter?: {
    ID: string;
    externalID: string;
    name: string;
  };
  // Custom set of data fields be placed in the Credit Memo field (CV3-22640 | CV3-22586)
  creditMemo?: string;
  customFields?: Record<string, string>;
  // Custom set of data fields be placed in the Debit Memo field (CV3-22640 | CV3-22586)
  debitMemo?: string;
  dueDate?: string;
  expenseID?: string;
  formID?: string | number;
  isNegative?: boolean;
  splitID?: string;
};

export type IChange = {
  data: IChangeData;
  entityType: string;
  target: string;
};

export type IChangeSet = {
  changes: IChange[];
  errors: string[];
  expenseID: string;
  splitID?: string;
};

export type IEmployeeIntacct = {
  ID: string;
  name: string;
};

type ChangeListConstructorInput = {
  allAccounts: Record<string, unknown>[];
  allCards: Record<string, unknown>[];
  allCostCenters: Record<string, unknown>[];
  allExpenseTypes: Record<string, unknown>[];
  allFields: IFormField[];
  allUsers: Record<string, unknown>[];
  exportSettings: ExportSettings;
  exportableFields: IFormField[];
  postingDate: string;
  includeAlreadyExported?: boolean;
  sourceTypes?: ISourceType[];
};

type AddChangeInput = {
  changeSet: IChangeSet;
  data: IChangeData;
  entityType: string;
  target: string;
};

export class ChangeList {
  allAccounts: Record<string, unknown>[];
  allCostCenters: Record<string, unknown>[] | null = null;
  allExpenseTypes: Record<string, unknown>[];
  allUsers: Record<string, unknown>[];
  allFields: Record<string, IFormField>;
  allCards: Record<string, unknown>[] | null = null;

  // Exportable Form Fields, keyed by property. The fields have had their values added to them.
  exportableFieldsMap: Record<string, IFormField>;
  exportSettings: ExportSettings;
  postingDate: string;
  sourceTypes: ISourceType[];
  includeAlreadyExported: boolean;

  constructor({
    postingDate,
    allExpenseTypes,
    allAccounts,
    allCostCenters,
    allUsers,
    allFields,
    allCards,
    exportableFields,
    exportSettings,
    sourceTypes,
    includeAlreadyExported = false,
  }: ChangeListConstructorInput) {
    assert(postingDate, "Missing postingDate.");
    assert(allExpenseTypes, "Missing allExpenseTypes.");
    assert(allAccounts, "Missing allAccounts.");
    //assert(allCostCenters, "Missing allCostCenters.");
    assert(allUsers, "Missing allUsers.");
    assert(exportSettings, "Missing exportSettings.");

    this.postingDate = postingDate;
    this.allAccounts = allAccounts;
    this.allCostCenters = allCostCenters;
    this.allExpenseTypes = allExpenseTypes;
    this.allUsers = allUsers;
    this.allFields = _.keyBy(allFields, "ID");
    this.allCards = allCards;
    this.exportableFieldsMap = _.keyBy(exportableFields, "property");
    this.exportSettings = exportSettings;
    this.sourceTypes = sourceTypes || [];
    this.includeAlreadyExported = includeAlreadyExported;
  }

  init(expenses: IExpenseForExport[]): {
    changeSets: IChangeSet[];
    totalAmountInPennies: number;
    workList: any[];
  } {
    const changeSets: IChangeSet[] = [];
    const workList = [];
    let totalAmountInPennies = 0;

    //Remove any rejected expenses from the results, since we never want to export those to the ERP.
    const adjustedExpenses =
      expenses?.filter((expense) => {
        const isRejected = moment(expense.rejectedDateTime, moment.ISO_8601, true).isValid();
        return !isRejected;
      }) ?? [];

    //Add a changeset to the changelist for each expense.
    for (const expense of adjustedExpenses) {
      const changeSet = changeSets?.find((set) => set.expenseID === expense.ID);
      if (!changeSet) changeSets.push({ expenseID: expense.ID, changes: [], errors: [] });
    }

    const memoFieldSettings = this.exportSettings.getMemoFieldSettings();

    for (const expense of adjustedExpenses) {
      totalAmountInPennies += expense.amount;

      if (
        (expense?.splits ?? []).length === 0 ||
        expense.areSplitsInDraft === true ||
        expense.status === "readyToSubmit" ||
        expense.status === "unsubmitted"
      ) {
        // @ts-expect-error TS2345
        workList.push({
          expenseID: expense.ID,
          amount: expense.amount,
          businessPurpose: expense.purpose || "Not specified",
          costCenterID: expense.costCenterID,
          costCenterName: expense.costCenterName,
          dateTime: expense.dateTime,
          expenseTypeID: expense.expenseTypeID,
          isOOP: expense.isOOP,
          isPersonal: expense.isPersonal,
          isSplit: false,
          merchant: expense.merchant,
          status: expense.status,
          userID: expense.userID,
          userFullName: expense.userFullName,
          customFields: expense.customFields,
          creditMemo: this.getCustomMemoFieldValue(memoFieldSettings?.creditMemo, expense),
          debitMemo: this.getCustomMemoFieldValue(memoFieldSettings?.debitMemo, expense),
        });
      } else {
        for (const split of expense.splits) {
          if (ChangeList.shouldSkipExpense(split, this.includeAlreadyExported)) {
            continue;
          }

          //NOTE: We may need to addChange data from the parent to the split to make processing easier.
          // @ts-expect-error TS2345
          workList.push({
            expenseID: expense.ID,
            amount: split.amount,
            businessPurpose: split.purpose || expense.purpose || "Not specified",
            costCenterID: split.costCenterID,
            costCenterName: split.costCenterName,
            dateTime: expense.dateTime,
            expenseTypeID: split.expenseTypeID,
            isOOP: split.isOOP,
            isPersonal: split.isPersonal,
            isSplit: true,
            merchant: expense.merchant,
            splitID: split.ID,
            status: expense.status,
            userID: expense.userID,
            userFullName: expense.userFullName,
            customFields: split.customFields,
            creditMemo: this.getCustomMemoFieldValue(memoFieldSettings?.creditMemo, expense, split),
            debitMemo: this.getCustomMemoFieldValue(memoFieldSettings?.debitMemo, expense, split),
          });
        }
      }
    }

    return {
      changeSets,
      totalAmountInPennies,
      workList,
    };
  }

  addChange({ changeSet, target, entityType, data }: AddChangeInput): IChange {
    assert(changeSet, "Missing changeSet");
    assert(target, "Missing target.");
    assert(entityType, "Missing entityType.");
    assert(data, "Missing data.");

    const change = { target: target.toUpperCase(), entityType, data };
    changeSet.changes.push(change);
    return change;
  }

  addError(changeSet: IChangeSet, splitID: string, reason: string) {
    assert(changeSet, "Missing changeSet");
    assert(reason, "Missing reason");
    const prefix = splitID ? `Split ${splitID}` : "Expense";
    changeSet.errors.push(`${prefix} could not be exported: ${reason}`);
  }

  async build(
    expenses: IExpenseForExport[],
    ctx: IContext,
  ): Promise<{
    changeSets: IChangeSet[];
    totalAmountInPennies: number;
  }> {
    //Initialize the service.
    const { workList, changeSets, totalAmountInPennies } = this.init(expenses);
    ctx.logger.verbose("Worklist", { workList });

    await this.prepareCustomFields(workList, ctx);
    ctx.logger.verbose("Worklist (after prepareCustomFields)", { workList });

    // When we create expenses or vendor bills, we create one for each expense.
    // When we create journal entries, they are aggregated into a single journal
    // entry with multiple line items.

    for (const item of workList) {
      const changeSet = changeSets.find((set) => set.expenseID === item.expenseID);
      if (!changeSet) {
        // Passing an empty changeSet to addError() would just trigger an assertion error,
        // so we might as well throw an error here if we have bad data.
        throw new CIDError(`Couldn't find changeset for expenseID ${item.expenseID}`, {
          details: { splitID: item.splitID },
        });
      }

      // In most cases, the account to be credited is account selected for business expenses.
      // For reimbursable expenses, the account to be credited is an Accounts Payable account,
      // and it is specified in the export settings for reimbursable expenses.
      let creditAccount: IInstanceExportSettings["accountToCredit"] | undefined;

      //Get the expense account based on the expense type on the expense.
      let debitAccount: IInstanceExportSettings["accountToCredit"] | undefined;

      try {
        debitAccount = GeneralLedger.getAccountFromExpense(
          this.allAccounts,
          this.allExpenseTypes,
          item,
        );
      } catch (err) {
        // Enhanced logging for split expense type mapping errors
        if (item.splitID) {
          ctx.logger.error("Split expense type mapping error", {
            splitID: item.splitID,
            expenseID: item.expenseID,
            expenseTypeID: item.expenseTypeID,
            userID: item.userID,
            error: (err as Error).message,
            availableExpenseTypes: this.allExpenseTypes?.map((et) => ({
              ID: et.ID,
              name: et.name,
            })),
          });
        }

        this.addError(changeSet, item.splitID, (err as Error).message);
        continue;
      }
      let exportType: string | undefined;
      let formID: string | number | undefined;
      // Status of journal entries sent to netsuite
      let approved: boolean | undefined;

      if (item.isPersonal) {
        //Personal expenses
        if (!APPROVED_STATUSES.includes(item.status)) {
          this.addError(changeSet, item.splitID, "Expense is reimbursable, but not approved.");
          continue;
        }

        const exportSettings = this.exportSettings.getExportSettings("personal");
        exportType = exportSettings?.exportType;
        formID = exportSettings?.form?.ID;

        //The payment account for personal expenses is the same as for business expenses.
        creditAccount = this.exportSettings.allExportSettings.businessExpenses.accountToCredit;

        //For personal expenses, the company doesn't really care about what was purchased,
        //and as a result doesn't need to know what expense account to debit. Instead, the company
        //just needs to know that the spender owes the company money. So the FM needs to specify
        //an Accounts Receivable account as the account for the debit entry.
        debitAccount = exportSettings.accountToCredit;
        approved = exportSettings?.approved;
      } else if (item.isOOP) {
        //Reimbursable expenses
        const exportSettings = this.exportSettings.getExportSettings("reimbursable");
        exportType = exportSettings?.exportType;
        creditAccount = exportSettings.accountToCredit;
        formID = exportSettings?.form?.ID;
        approved = exportSettings?.approved;
      } else {
        //Business expenses
        const exportSettings = this.exportSettings.getExportSettings("business");
        exportType = exportSettings?.exportType;
        creditAccount = this.exportSettings.allExportSettings.businessExpenses.accountToCredit;
        formID = exportSettings?.form?.ID;
        approved = exportSettings?.approved;
      }

      if (!creditAccount) {
        this.addError(changeSet, item.splitID, "creditAccount should not be undefined.");
        continue;
      }
      if (!debitAccount) {
        this.addError(changeSet, item.splitID, "debitAccount should not be undefined.");
        continue;
      }

      const costCenter = this.allCostCenters?.find((cc) => cc.ID === item.costCenterID);

      const spender = this.allUsers?.find(({ ID }) => ID === item?.userID);

      // The follow code is a placeholder that we added in order to keep Deployed Resources from dropping us.
      // We have not yet figured out how this feature will work in general, we don't import Name ("entities" in
      // the NetSuite API) from NetSuite and we don't currently know how we will allow customers to set
      // one field in multiple different places on an expense (configuration? mapping rule?).
      //
      // This is code that is only relevant to Deployed Resources and Deployed Services. It should be carefully
      // removed once we have a standard, general method that they can use that will set Name (entities) to match
      // whatever Project Code was set to. In essense: they want to set one imported field to the same value as
      // another imported field.
      //
      // TODO: Remove this code when we have a feature that allows customers to do this kind of mapping AND
      // we have made sure that Deployed Services and Deployed Resources and configured to continue behaving
      // in this way.
      if (ctx.user.hasToggle("erpconnector.deployed.projectCodeToName")) {
        const { projects } = item.customFields;

        if (projects) {
          item.customFields.entities = projects;
        }
      }

      const mappedField = this.sourceTypes.find((st) => st.isNameField === true);
      if (mappedField) {
        item.customFields.entities = item.customFields[mappedField.sourceType];
      }

      const amountInPennies = item?.amount ?? 0;
      const merchantName = item?.merchant?.merchantFriendlyName ?? item?.merchant?.name;

      const change: IChangeData = {
        amount: amountInPennies,
        businessPurpose: item.businessPurpose,
        customFields: item.customFields,
        expenseAccount: {
          externalID: debitAccount.externalID,
          name: debitAccount.name,
          code: debitAccount.code,
        },
        isOOP: item.isOOP,
        isPersonal: item.isPersonal,
        merchantName,
        paymentAccount: {
          externalID: creditAccount.externalID,
          name: creditAccount.name,
          code: creditAccount.code,
        },
        postingDate: this.postingDate,
        spender: {
          ID: item?.userID,
          name: item?.userFullName,
          firstName: spender?.firstName,
          lastName: spender?.lastName,
        },
        customRecordFieldList: item.customRecordFieldList,
        transactionDate: item.dateTime,
        formID,
        approved,
        ...(item.creditMemo && { creditMemo: item.creditMemo }),
        ...(item.debitMemo && { debitMemo: item.debitMemo }),
      };

      //If the expense amount is negative, then we want to debit and credit the opposite accounts,
      //and with a positive amount.
      if (exportType === "journalEntry" && amountInPennies < 0) {
        change.amount = -change.amount;

        change.expenseAccount.externalID = creditAccount.externalID;
        change.expenseAccount.name = creditAccount.name;
        change.expenseAccount.code = creditAccount.code;

        change.paymentAccount.externalID = debitAccount.externalID;
        change.paymentAccount.name = debitAccount.name;
        change.paymentAccount.code = debitAccount.code;
        change.isNegative = true;
      }

      if (item.splitID) change.splitID = item.splitID;

      if (costCenter?.externalID)
        _.set(change, "costCenter", {
          ID: costCenter.ID,
          externalID: costCenter.externalID,
          name: costCenter.name,
        });

      if (changeSet) {
        this.addChange({
          changeSet,
          target: "ERP",
          entityType: exportType,
          data: change,
        });
      }
    }

    return {
      totalAmountInPennies,
      changeSets,
    };
  }

  /**
   * prepareCustomFields takes a list of custom fields from an expense and replaces each exportable custom field name
   * with the correct name of the ERP dimension that was imported, and replaces the values with the external ID of the
   * value that was set on the expense.
   * @param workList the custom fields from an expense to be prepared
   * @returns an object whose keys are the names of the ERP dimension that was synced, and whose values are the external
   * IDs of the values that were set on the expense for that field.
   */
  private async prepareCustomFields(workList: any[], ctx: IContext) {
    // Convert list of objects (workList.customFields) to dictionary of sets (searchParams.listItems)
    // Input: [{ customFields: { 'location': 'l1', 'project': 'p1' }}, { customFields: { 'location': 'l2', 'project': 'p2' }}]
    // Output: { 'location': { listItems: ['l1', 'l2'] }, 'project': { listItems: ['p1', 'p2'] } }
    const searchParamsDict: Record<string, any> = workList.reduce((result, item) => {
      for (const key of Object.keys(item.customFields || {})) {
        const value = item.customFields[key];
        const field = this.exportableFieldsMap[`customFields.${key}`];
        if (field && value) {
          result[key] ??= {
            property: field?.property,
            fieldID: field?.ID,
            listItems: new Set(),
          };
          result[key].listItems.add(value);
        }
      }
      return result;
    }, {});
    const searchParams = Object.values(searchParamsDict).map((item) => ({
      ...item,
      listItems: [...item.listItems], // Convert Set into Array
    }));

    if (!_.isEmpty(searchParams)) {
      const response = await Forms.searchListItems(ctx, {
        searchParams,
        showDeleted: true,
      });
      // Spread returned list items into appropriate fields
      for (const item of response) {
        // @ts-expect-error TS2538
        const field = this.exportableFieldsMap[item.fieldProperty];
        if (field) {
          field.values ??= {};
          field.values[item.name] = item;
        }
      }
    }

    const customRecordFieldSettings = this.exportSettings.getCustomRecordFieldSettings();

    for (const workItem of workList) {
      workItem.customRecordFieldList = {};
      workItem.customFields = Object.keys(workItem.customFields || {}).reduce(
        (result, customFieldName) => {
          const property = `customFields.${customFieldName}`;
          const value = workItem.customFields[customFieldName]; // the value set on the expense
          const field = this.exportableFieldsMap[property];

          let connectorDimension: string; // connectorDimension will be the new key
          let externalID: string; // external ID will be the new value

          // If this is an exportable field...
          if (field) {
            // @ts-expect-error TS2322
            externalID = field.values?.[value]?.externalID;
            // @ts-expect-error TS2322
            connectorDimension = field?.connectorDimension;
          }

          if (field?.ID && customRecordFieldSettings?.[field.ID]?.scriptID) {
            const { scriptID } = customRecordFieldSettings[field.ID] as { scriptID: string };
            workItem.customRecordFieldList[scriptID] =
              value === null || value === undefined ? null : String(value);
          }

          // ...and if the field value has an external ID...
          // @ts-expect-error TS2454
          if (externalID) {
            // @ts-expect-error TS2454
            result[connectorDimension] = externalID; // ...set the new field!
          }
          return result;
        },
        {},
      );
    }
  }

  /**
   * @param changeSet
   * @throws ValidationError
   * @throws Error
   */
  static validateChangeSet(changeSet: IChangeSet) {
    assert(changeSet, "Missing changeSet.");

    //Make sure we have a valid changeset.
    //validate(changeSet, swagger, "ChangeSet");

    const validator = new jsonSchema.Validator();
    const model = swagger.definitions.ChangeSet;
    const results = validator.validate(changeSet, model);
    if (_.get(results, "errors.length", 0) !== 0)
      throw new ValidationError(results.errors[0]?.stack);
  }

  /**
   * Returns true if we are _not_ including already-exported expenses, and the expense was exported successfully.
   */
  static shouldSkipExpense(expense: IExpenseForExport, includeAlreadyExported: boolean) {
    return !includeAlreadyExported && expense?.exportInfo && expense.exportInfo.status !== "error";
  }

  private getCustomMemoFieldValue(
    settings: TMemoFieldSettings["creditMemo"] | TMemoFieldSettings["debitMemo"] | undefined,
    expense: IExpenseForExport,
    split?: IExpenseForExport,
  ) {
    if (!settings?.fieldIDs?.length) return null;

    const values = settings.fieldIDs.map((id: string) => {
      const field = this.allFields[id];
      const property: string | undefined = field?.property;
      const uiType = field?.uiType;
      let value: string | undefined = property ? _.get(split, property) : undefined;
      // Avoid overwriting null properties
      if (value === undefined) {
        // @ts-expect-error TS2769
        value = _.get(expense, property, null);
      }

      if (value && uiType === FieldUIType.dateField) {
        value =
          Time.parseDateTime(value)?.setZone(Time.Zone.ComData)?.toFormat("MM/dd/yyyy") ?? value;
      }
      return value;
    });

    return values.join(settings.delimiter);
  }
}

class ValidationError extends Error {
  constructor(args) {
    super(args);
    this.name = "ValidationError";
  }
}
