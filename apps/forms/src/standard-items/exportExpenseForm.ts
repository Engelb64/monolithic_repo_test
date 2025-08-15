import { CanBeUsedOnType, FormFieldItemType, Status } from "../Snapshots";

export const exportExpenseForm = {
  lockedFields: [],
  isDeleted: false,
  name: "Export Form",
  description: "Default export form",
  isUserDefined: false,
  formSelectionConditions: null,
  fields: [
    {
      property: "userFullName",
    },
    {
      property: "employeeID",
    },
    {
      property: "cardLast4",
    },
    {
      property: "amount",
    },
    {
      property: "merchant.name",
    },
    {
      property: "postedDateTime",
    },
    {
      property: "costCenterName",
    },
    {
      property: "expenseTypeName",
    },
    {
      property: "glCode",
    },
    {
      property: "transactionID",
    },
    {
      property: "ID",
    },
    {
      property: "isPersonal",
    },
    {
      property: "status",
    },
    {
      property: "isOOP",
    },
    {
      property: "card.type",
    },
    {
      property: "purpose",
    },
    {
      property: "notes",
    },
    {
      property: "dateTime",
    },
    {
      property: "approvedDateTime",
    },
    {
      property: "hasReceipts",
    },
    {
      property: "receiptAffidavit.receiptAffidavitAvailable",
    },
    {
      property: "fields.forex.exchangeRate",
    },
    {
      property: "fields.forex.originatingCurrency.name",
    },
    {
      property: "fields.forex.originatingCurrency.amountRaw",
    },
  ],
  type: FormFieldItemType.EXPORT_FORM,
  canBeUsedOn: [CanBeUsedOnType.Export],
  status: Status.Active,
};
