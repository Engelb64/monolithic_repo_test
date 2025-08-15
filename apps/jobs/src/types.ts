import type { TravelInsightsViewName } from "@core/center-sdk";
import type { IContext, IUser, Lambda } from "@core/common";

export enum BulkOperationStatus {
  pending = "pending",
  active = "in progress",
  completed = "completed",
  failed = "failed",
}

export enum BulkJobScope {
  global = "global",
  org = "org",
  user = "user",
  none = "none",
}

export type HandleSNSMessageInput = {
  jobRecords: IJobRecord[];
  message: any;
  snsMessage: string;
};

export type ISNSEventHandler = {
  handleSNSMessage(
    ctx: IContext,
    { snsMessage, message, jobRecords }: HandleSNSMessageInput,
  ): Promise<void>;
  snsTopics: string[];
};

export type IBulkJobHandler = {
  // Extract ID from operation data to be used to report operation status
  getOperationID(operationData: any, ctx: IContext): string;

  // Whether to limit to single job globally, per org or per user
  jobScope: BulkJobScope;

  // Number of operations withing single job that can be started simultaneously
  maxConcurrentOperations: number;

  method: string;

  prepareRequest(
    request: Lambda.ILambdaServiceRequest,
    operationData: any,
    ctx: IContext,
  ): Promise<void> | void;

  // Parameters of request to external service
  service: string;

  url: string;
  // If operations list not provided job may provide default list
  // return empty list for complete job immediately as no operation
  // Or all entities within job scope, etc.
  getDefaultOperations?(ctx: IContext): Promise<unknown>;
  // Trim response to store in the job record
  getResponsePayload?(operationData: any): Record<string, unknown>;
  // Set max retries for making the lambda call. Calls to export to a customer's ERP,
  // for instance, should not retry if they fail since there is a risk of exporting
  // duplicate expenses into a customers ERP.
  lambdaMaxRetries?: number;

  // Set timeout for making the lambda call. Calls to export to a customer's ERP,
  // for instance, should have a longer timeout since that call is sometimes subject to
  // slowdowns on othe ERP side.
  lambdaTimeout?: number;

  // Number of operations stored in every chunk
  maxOperationsPerRecord?: number;
  // For operations waiting for external SNS event to be completed
  // number of milliseconds after initial response from external service
  // after which operation is considered failed with timeout
  operationTimeout?: number;
};

export type IBulkJobHandlerMap = Record<string, IBulkJobHandler>;

export type IOperationContext = {
  jobHandler: IBulkJobHandler;
  operation: any;
  userID: string;
  user?: IUser;
};

export enum ImportJobSteps {
  importUsers = "importUsers",
  importDefaultApprover = "importDefaultApprover",
  processDelegates = "processDelegates",
  orderCards = "orderCards",
  processEmail = "processEmail",
  createTmcUsers = "createTmcUsers",
  updateUsersData = "updateUsersData",
  updateCardsData = "updateCardsData",
  updateTmcUsers = "updateTmcUsers",
}

export type IJobRecord = {
  childJobKey: string;
  compositeKey: string;
  // type and subtype specific data object
  data: any;
  key: string;
  orgID: string;
  requestID: string;
  status: JobStatus;
  subType: string;
  timeStamp: string;
  type: ScheduledJobType;
  error?: unknown;
  expiryDate?: number;
  isDeleted?: boolean;
  lastEventTimeStamp?: string;
  requestedByUser?: string;
};

export enum ScheduledJobType {
  statements = "statements",
  creditStatements = "creditstatements",
  pdfCreditStatements = "pdfcreditstatements",
  exports = "exports",
  changeReports = "changereports",
  bulkOperation = "bulkoperation",
  genericBulkOperation = "genericbulkoperation",
  unknown = "unknown",
  verifyListItems = "verifyListItems",
  importUsers = "importUsers",
  verifyMappingRuleItems = "verifyMappingRuleItems",
  importCostCenters = "importCostCenters",
  exportUsers = "exportUsers",
  exportRuleItems = "exportRuleItems",
  insights = "insights",
  exportVirtualCards = "exportVirtualCards",
}

export enum JobStatus {
  pending = "pending",
  pendingChanges = "pendingChanges", // A job which has a change report being run on it
  active = "active",
  paused = "paused",
  complete = "complete",
  completeWithWarning = "completeWithWarning",
  noOperation = "noOperation", // An empty export or change report
  failed = "failed",
}

export const jobTypeMap = {
  approveAll: "expenses.approveAll",
  archiveAll: "expenses.archiveAll",
  exports: "expenses.exports",
  changeReports: "expenses.exports.changes",
  insights: "expenses.exports.insights",
};

export type IChangeReportJob = {
  isDeleted: boolean;
  subType: string;
  childID?: string;
  parentRequestID?: string;
  requestedByUser?: string;
} & IExportJob;

export type IExportJob = {
  format: ExportFormat;
  isDeleted: boolean;
  subType: string;
  endDate?: string;
  expenseStatuses?: string[];
  filePostingDate?: string;
  filter?: string;
  filterByDate?: DateType;
  isOOP?: boolean;
  name?: string;
  requestedByUser?: string;
  startDate?: string;
  viewName?: TravelInsightsViewName;
} & IScheduledJob;

export type IScheduledJob = {
  compositeKey: string;
  orgID: string;
  status: JobStatus;
  subType: string;
  timeStamp: string;
  type: ScheduledJobType;
  // generated
  ID?: string;
  dependencies?: string[];
  env?: string;
  history?: IHistoryEntry[];
  // url of log
  log?: string;
  // tie logging together
  requestID?: string;
  // url of result
  result?: string;
};

export enum ExportFormat {
  pdf = "pdf",
  csv = "csv",
  xls = "xls",
}

export enum DateType {
  postedDateTime = "postedDateTime",
  dateTime = "dateTime",
  approvedDateTime = "approvedDateTime",
  lockedDateTime = "lockedDateTime",
}

export type IHistoryEntry = {
  activity: JobStatus;
  timeStamp: string;
};

export type IExpenseChangeReport = {
  ID: string;
  timeStamp: string;
  changeCount?: number;
  result?: string;
  uri?: string;
};

export type IExpenseExportJob = {
  ID: string;
  changeReports: IExpenseChangeReport[];
  endDate: string;
  format: string;
  name: string;
  startDate: string;
  timeStamp: string;
  filter?: string;
  result?: string;
  uri?: string;
};

type AdditionalInfoGatheringProgress = {
  type: "additional_info_gathering";
};

type ExpenseGatheringProgress = {
  type: "expense_gathering";
  current?: number;
  total?: number;
};

type ExportGenerationProgress = {
  type: "export_generation";
};

export type IExportJobResults = {
  ID: string;
  status: JobStatus;
  changeCount?: number;
  childID?: string;
  error?: unknown;
  path?: string;
  progress?: ExpenseGatheringProgress | ExportGenerationProgress | AdditionalInfoGatheringProgress;
  warning?: string;
  failedExpenses?: Array<{
    expenseID: string;
    error: string;
    reason?: string;
    details?: any;
  }>;
  failedExpensesCount?: number;
};
