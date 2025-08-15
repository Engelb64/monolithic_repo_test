import type * as csv from "@fast-csv/format";
import { type S3Event } from "aws-lambda";

export type ExtendedS3Event = S3Event & {
  eventTime: string;
  expiredDays: number;
};

export type S3Object = {
  bucket: {
    name: string;
  };
  object: {
    key: string;
  };
};

export type ISftpItem = {
  ID: string;
  createdDateTime: string;
  orgID: string;
  serverUrl: string;
  sshPublicKeyIds: string[];
  updatedDateTime: string;
};

export type ISftpConfig = {
  role: string;
  serverId: string;
  serverUrl: string;
};

export type IRow = {
  ID: string;
  name: string;
};

export type IFileItem = {
  ID: string;
  date: Date | string;
  fileName: string;
  hasError: boolean;
  originalFilePath: string;
  status: string;
  type: string;
  errorFilePath?: string;
};

export type CsvWriter = csv.CsvFormatterStream<csv.Row, csv.Row>;

export enum FieldUIType {
  list = "input-dropdown-list",
  listSearch = "input-dropdown-list-search",
  textField = "input-text-field",
  toggle = "input-toggle",
  numericField = "input-numeric-field",
  currencyField = "input-currency-field",
  object = "input-object",
}

export const TEMPLATE_NAME = "Center_SFTP_naming_guidelines";

export enum SftpImportTypes {
  USERS = "Users",
  COST_CENTERS = "Cost Centers",
  GL_ACCOUNTS = "General Ledger Accounts",
  EXPENSE_TYPES = "Expense Types",
  APPROVAL_RULES = "Custom Approval Rules",
  CUSTOM_LIST = "Custom List",
  MAPPING_RULES = "Mapping rules",
}

export const DEFAULT_ROWS = [
  {
    // headers
    ID: "File name identifiers",
    name: "Import",
  },
  {
    ID: "users, employees, user, employee",
    name: SftpImportTypes.USERS,
  },
  {
    ID: "costcenters, costcenter, cost center, cost centers",
    name: SftpImportTypes.COST_CENTERS,
  },
  {
    ID: "glaccounts",
    name: SftpImportTypes.GL_ACCOUNTS,
  },
  {
    ID: "expensetypes, expensetype, expense types, expense type",
    name: SftpImportTypes.EXPENSE_TYPES,
  },
  {
    ID: "approvalrules, approval rule, approval rules",
    name: SftpImportTypes.APPROVAL_RULES,
  },
];

export const SftpDirectories = {
  PROCESSED: "processed",
  FAILED: "failed",
  TEMPLATES: "templates",
};

export enum SftpFileStatus {
  SUCCESS = "Success",
  UNKNOWN_TYPE = "Unknown type",
  ERROR = "Errors found",
  ACTIVE_IMPORT_ERROR = "Active Import Error",
}

export enum SftpFileType {
  CUSTOM = "Custom",
  COST_CENTERS = "Cost Centers",
  USERS = "Users",
  UNKNOWN = "Unknown",
}

export enum SftpImportLogicType {
  APPEND = "Append",
  DEACTIVATE_APPEND = "Deactivate & Append",
}

export enum SftpImportEvents {
  IMPORT_USERS = "importUsers",
  IMPORT_USERS_COMPLETED = "importUsersCompleted",
  IMPORT_USERS_FAILED = "importUsersFailed",
  IMPORT_MAPPING_RULES = "importMappingRules",
  IMPORT_MAPPING_RULES_FAILED = "importMappingRulesFailed",
  IMPORT_MAPPING_RULES_COMPLETED = "importMappingRulesCompleted",
  IMPORT_COST_CENTERS = "importCostCenters",
  IMPORT_COST_CENTERS_FAILED = "importCostCentersFailed",
  IMPORT_COST_CENTERS_COMPLETED = "importCostCentersCompleted",
  IMPORT_CUSTOM_LIST = "importCustomList",
  IMPORT_CUSTOM_LIST_FAILED = "importCustomListFailed",
  IMPORT_CUSTOM_LIST_COMPLETED = "importCustomListCompleted",
}

export enum SftpSortingOrder {
  DESCENDING = "desc",
  ASCENDING = "asc",
}

export const DEFAULT_ROWS_V2 = [
  [
    "users_Append, employees_Append, user_Append, employee_Append",
    "Import type not supported",
    SftpImportTypes.USERS,
  ],
  [
    "costcenters_Append, costcenter_Append, cost center_Append, cost centers_Append",
    "Import type not supported",
    SftpImportTypes.COST_CENTERS,
  ],
  ["glaccounts_Append", "Import type not supported", SftpImportTypes.GL_ACCOUNTS],
  [
    "expensetypes_Append, expensetype_Append, expense types_Append, expense type_append",
    "Import type not supported",
    SftpImportTypes.EXPENSE_TYPES,
  ],
  [
    "approvalrules_Append, approval rule_Append, approval rules_Append",
    "Import type not supported",
    SftpImportTypes.APPROVAL_RULES,
  ],
];

export const DEFAULT_ROW_LOOKUP = [
  {
    ID: [
      "users",
      "employees",
      "user",
      "employee",
      "users_Append",
      "employees_Append",
      "user_Append",
      "employee_Append",
    ],
    name: SftpImportTypes.USERS,
  },
  {
    ID: [
      "costcenters",
      "costcenter",
      "cost center",
      "cost centers",
      "costcenters_Append",
      "costcenter_Append",
      "cost center_Append",
      "cost centers_Append",
    ],
    name: SftpImportTypes.COST_CENTERS,
  },
  {
    ID: ["glaccounts", "glaccounts_Append"],
    name: SftpImportTypes.GL_ACCOUNTS,
  },
  {
    ID: [
      "expensetypes",
      "expensetype",
      "expense types",
      "expense type",
      "expensetypes_Append",
      "expensetype_Append",
      "expense types_Append",
      "expense type_Append",
    ],
    name: SftpImportTypes.EXPENSE_TYPES,
  },
  {
    ID: ["approvalrules", "approval rule", "approval rules", "approvalrules_Append"],
    name: SftpImportTypes.APPROVAL_RULES,
  },
];
