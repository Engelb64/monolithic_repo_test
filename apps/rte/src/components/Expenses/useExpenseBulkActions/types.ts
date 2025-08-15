export type ExpenseBulkActionStatus =
  | "APPROVE"
  | "MARK_AS_PERSONAL"
  | "UNMARK_AS_PERSONAL"
  | "ARCHIVE"
  | "UNARCHIVE";

export type BulkActionResponse = {
  createExpenseBulkAction: {
    ID: string;
    executionID?: string;
  };
};

export type CancelBulkActionResponse = {
  cancelExpenseBulkAction: {
    deleted: boolean;
  };
};

export type CancelExpenseBulkActionVariables = {
  bulkActionExecutionID: string;
  bulkActionInfoID: string;
};

export type CreateExpenseBulkActionVariables = {
  bulkAction: ExpenseBulkActionStatus;
  entities: string[];
  prioritizeRole: string;
};

export type MessageVerbs = { gerund: string; past: string };

export type EntityStatus =
  | "PROCESSING"
  | "FAILED"
  | "PROCESSED_UNLOCK_FAILURE"
  | "SUCCESS"
  | "CANCELLED";

export type BulkActionEntity = {
  ID: string;
  state: EntityStatus;
};

export type BulkActionInfoStatus = "CREATED" | "CANCELLED" | "COMPLETED" | "FAILED_TO_START";

export type BulkActionInfo = {
  ID: string;
  action: ExpenseBulkActionStatus;
  bulkEntityType: string;
  completedAtUnix: number;
  entities: BulkActionEntity[];
  entityType: string;
  startedAtUnix: number;
  status: BulkActionInfoStatus;
  stepFunctionExecutionARN: string;
  userID: string;
};
