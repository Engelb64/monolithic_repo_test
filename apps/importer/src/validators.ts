import { Validators } from "@core/service";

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
}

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

export type IScheduledJob = {
  compositeKey: string;
  orgID: string;
  status: JobStatus;
  subType: string;
  timeStamp: string;
  // generated
  type: ScheduledJobType;
  // tie logging together
  ID?: string;
  dependencies?: string[];
  // url of result
  env?: string;
  log?: string;
  requestID?: string;
  // url of log
  result?: string;
};

export type IImportJob = {
  isDeleted: boolean;
  key: string;
  orgID: string;
  subType: string;
  data?: {
    fileName: string;
    operations: {
      ID: string;
      name: ImportJobSteps;
      response: any;
      status: JobStatus;
      userID: string;
      progress?: {};
    }[];
    bucket?: string;
    deactivateExistingItems?: boolean;
    orgID?: string;
    usersCount?: number;
  };
  endDate?: string;
  name?: string;
  requestedByUser?: string;
  startDate?: string;
} & IScheduledJob;

export type IExportJobResults = {
  ID: string;
  status: JobStatus;
  changeCount?: number;
  childID?: string;
  error?: {};
  path?: string;
  warning?: string;
};

export type ICardsResult = {
  downloadURI: string;
  erroredCards: any[];
  hasError: boolean;
  newCards: any[];
};

export class ImportJobValidator extends Validators.RequestValidator {
  constructor() {
    super({
      type: "object",
      properties: {
        requestID: { type: "string" },
        ID: { type: "string" },
        type: ScheduledJobType,
        status: JobStatus,
        timeStamp: { type: "string", minLength: 24, maxLength: 24 },
        orgID: { type: "string" },
        dependencies: {
          type: "array",
          minItems: 1,
          items: { type: "string" },
          uniqueItems: true,
        },
        log: { type: "string" },
      },
      required: ["type", "status", "timeStamp", "orgID"],
    });
  }
}
