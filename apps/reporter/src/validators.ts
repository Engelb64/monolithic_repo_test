import type { CardProgramType } from "@core/cards-sdk";
import type { ExpenseStatusType, TravelInsightsViewName } from "@core/center-sdk";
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

export type IHistoryEntry = {
  activity: JobStatus;
  timeStamp: string;
};

export enum ScheduledJobType {
  statements = "statements",
  creditStatements = "creditstatements",
  pdfCreditStatements = "pdfcreditstatements",
  exports = "exports",
  insights = "insights",
  changeReports = "changereports",
  bulkOperation = "bulkoperation",
  genericBulkOperation = "genericbulkoperation",
  unknown = "unknown",
  verifyListItems = "verifyListItems",
  importUsers = "importUsers",
  verifyMappingRuleItems = "verifyMappingRuleItems",
}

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

export enum StatementFormat {
  pdf = "pdf",
  csv = "csv",
  concurExtract = "concurExtract",
}

// statements generation
export type IStatementJob = {
  cardProgramType: CardProgramType;
  format: StatementFormat;
  subType: string;
  yearAndMonth: string;
  date?: string;
  from?: string;
  // for PDF
  template?: string;
  to?: string;
} & IScheduledJob;

// exports generation
export enum ExportFormat {
  pdf = "pdf",
  csv = "csv",
  xls = "xls",
}

export enum DateType {
  postedDateTime = "postedDateTime",
  approvedDateTime = "approvedDateTime",
  lockedDateTime = "lockedDateTime",
}

export type IExportJob = {
  format: ExportFormat;
  isDeleted: boolean;
  subType: string;
  endDate?: string;
  expenseStatuses?: ExpenseStatusType[];
  filePostingDate?: string;
  filter?: string;
  filterByDate?: DateType;
  isOOP?: boolean;
  name?: string;
  parentRequestID?: string;
  requestedByUser?: string;
  startDate?: string;
  viewName?: TravelInsightsViewName;
  yearAndMonth?: string;
} & IScheduledJob;

type AdditionalInfoGatheringProgress = {
  type: "additional_info_gathering";
};

type ExpenseGatheringProgress = {
  type: "expense_gathering";
  gathered?: number;
  total?: number;
};

type ExportGenerationProgress = {
  type: "export_generation";
};

export type IExportJobResults = {
  orgID: string;
  status: JobStatus;
  ID?: string;
  changeCount?: number;
  childID?: string;
  error?: unknown;
  path?: string;
  progress?: ExpenseGatheringProgress | ExportGenerationProgress | AdditionalInfoGatheringProgress;
  warning?: string;
};

export type IChangeReportJob = {
  isDeleted: boolean;
  subType: string;
  childID?: string;
  parentRequestID?: string;
  requestedByUser?: string;
} & IExportJob;

export type BudgetPeriod = {
  ID: string;
  endDate: string;
  startDate: string;
};

export type BudgetPeriodYear = {
  months: BudgetPeriod[];
  quarters: BudgetPeriod[];
  year: number;
};

export class ScheduledJobValidator extends Validators.RequestValidator {
  constructor() {
    super({
      type: "object",
      properties: {
        requestID: { type: "string" },
        ID: { type: "string" },
        type: {
          enum: [
            ScheduledJobType.statements,
            ScheduledJobType.exports,
            ScheduledJobType.bulkOperation,
            ScheduledJobType.unknown,
            ScheduledJobType.changeReports,
            ScheduledJobType.insights,
          ],
        },
        status: {
          enum: [
            JobStatus.pending,
            JobStatus.pendingChanges,
            JobStatus.active,
            JobStatus.paused,
            JobStatus.complete,
            JobStatus.failed,
            JobStatus.completeWithWarning,
            JobStatus.noOperation,
          ],
        },
        timeStamp: { type: "string", minLength: 24, maxLength: 24 },
        orgID: { type: "string" },
        dependencies: {
          type: "array",
          minItems: 1,
          items: { type: "string" },
          uniqueItems: true,
        },
        history: {
          type: "array",
          items: {
            type: "object",
            properties: {
              timeStamp: { type: "string" },
              activity: {
                enum: [
                  JobStatus.pending,
                  JobStatus.active,
                  JobStatus.paused,
                  JobStatus.complete,
                  JobStatus.failed,
                ],
              },
            },
          },
        },
        log: { type: "string" },
      },
      required: ["type", "status", "timeStamp", "orgID"],
    });
  }
}

export class ExportJobValidator extends Validators.RequestValidator {
  constructor() {
    super({
      type: "object",
      properties: {
        ID: { type: "string" },
        type: { type: "string" },
        subType: { type: "string" },
        startDate: { type: "string" },
        endDate: { type: "string" },
        filePostingDate: { type: "string" },
        format: {
          enum: [ExportFormat.csv, ExportFormat.xls],
        },
        status: {
          enum: [
            JobStatus.pending,
            JobStatus.active,
            JobStatus.paused,
            JobStatus.complete,
            JobStatus.failed,
          ],
        },
        timeStamp: { type: "string", minLength: 24, maxLength: 24 },
        orgID: { type: "string" },
        dependencies: {
          type: "array",
          minItems: 1,
          items: { type: "string" },
          uniqueItems: true,
        },
        history: {
          type: "array",
          items: {
            type: "object",
            properties: {
              timeStamp: { type: "string" },
              activity: {
                enum: [
                  JobStatus.pending,
                  JobStatus.active,
                  JobStatus.paused,
                  JobStatus.complete,
                  JobStatus.failed,
                ],
              },
            },
          },
        },
        log: { type: "string" },
      },
      required: [
        "type",
        "status",
        "timeStamp",
        "orgID",
        "startDate",
        "endDate",
        "subType",
        "format",
      ],
    });
  }
}

export class ChangeReportJobValidator extends Validators.RequestValidator {
  constructor() {
    super({
      type: "object",
      properties: {
        ID: { type: "string" },
        type: { type: "string" },
        subType: { type: "string" },
        format: {
          enum: [ExportFormat.csv, ExportFormat.xls],
        },
        status: {
          enum: [
            JobStatus.pending,
            JobStatus.pendingChanges,
            JobStatus.active,
            JobStatus.paused,
            JobStatus.complete,
            JobStatus.failed,
            JobStatus.completeWithWarning,
            JobStatus.noOperation,
          ],
        },
        timeStamp: { type: "string", minLength: 24, maxLength: 24 },
        orgID: { type: "string" },
        requestID: { type: "string" },
        requestedByUser: { type: "string" },
        parentRequestID: { type: "string" },
        compositeKey: { type: "string" },
      },
      required: [
        "ID",
        "type",
        "status",
        "timeStamp",
        "orgID",
        "subType",
        "format",
        "parentRequestID",
      ],
    });
  }
}
