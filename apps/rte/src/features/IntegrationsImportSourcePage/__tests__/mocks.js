import { ERP_TYPE_CODE } from "../../../utils/erp";

export const connectorMock = {
  ID: "1",
  authorizationURL: "",
  connected: true,
  configured: true,
  name: "Quickbooks Online",
  shortName: "Quickbooks",
  type: ERP_TYPE_CODE.quickbooks,
  __typename: "ERPConnector",
  areCredentialsValid: true,
};

export const expenseTypesMock = [
  {
    ID: "cc738657-bdb7-4d5f-9e22-45c8a1bbd779",
    externalID: null,
    name: "Advertising Services",
    isDeleted: false,
    glCode: null,
    __typename: "ExpenseType",
  },
  {
    ID: "dc738657-bdb7-4d5f-9e22-45c8a1bbd779",
    externalID: "4",
    name: "Hardware",
    isDeleted: false,
    glCode: {
      ID: "123415",
      externalID: "4",
      code: "0",
      name: "Hardware",
      isDeleted: false,
      __typename: "GeneralLedgerAccount",
    },
    __typename: "ExpenseType",
  },
];

export const erpAccountsMock = [
  {
    ID: "1",
    name: "Airfare",
    centerName: "Airfare",
    code: 111,
    type: "Original",
    __typename: "ERPAccount",
  },
  {
    ID: "2",
    name: "Hardware",
    centerName: "Hardware",
    code: 444,
    type: "Original",
    __typename: "ERPAccount",
  },
  {
    ID: "3",
    name: "Meal",
    centerName: "Meal",
    code: null,
    type: "Original",
    __typename: "ERPAccount",
  },
  {
    ID: "4",
    name: "Transportation",
    centerName: "Transportation",
    code: 333,
    type: "Original",
    __typename: "ERPAccount",
  },
];

export const generalLedgerAccountsMock = {
  items: [
    {
      ID: "123415",
      externalID: "4",
      code: "0",
      name: "Hardware",
      isDeleted: false,
      connectorID: "1",
      connectorTypeCode: "Quickbooks",
      __typename: "GeneralLedgerAccount",
    },
  ],
  __typename: "GeneralLedgerAccounts",
};

export const costCentersMock = [
  {
    ID: "1",
    name: "Root",
    externalID: null,
    parentID: null,
    spenders: [],
    __typename: "CostCenter",
  },
];

export const erpCostCentersMock = [
  {
    ID: "2",
    name: "Transportation",
    parentID: null,
    __typename: "ERPCostCenter",
  },
  {
    ID: "3",
    name: "Airfare",
    parentID: "2",
    __typename: "ERPCostCenter",
  },
  {
    ID: "4",
    name: "Meal",
    parentID: "3",
    __typename: "ERPCostCenter",
  },
  {
    ID: "5",
    name: "Bus",
    parentID: "2",
    __typename: "ERPCostCenter",
  },
  {
    ID: "6",
    name: "Other",
    parentID: null,
    __typename: "ERPCostCenter",
  },
];
