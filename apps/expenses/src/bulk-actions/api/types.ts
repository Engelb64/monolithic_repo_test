import * as Const from "../consts";

export const BulkActionToggleMap = new Map<string, string>([
  ["APPROVE", Const.TOGGLE_BULK_APPROVE],
  ["ARCHIVE", Const.TOGGLE_BULK_ARCHIVE],
  ["UNMARK_AS_PERSONAL", Const.TOGGLE_BULK_MARK_AS_NOT_PERSONAL],
  ["MARK_AS_PERSONAL", Const.TOGGLE_BULK_MARK_AS_PERSONAL],
  ["BULK_PRINT", Const.TOGGLE_BULK_PRINT],
  ["BULK_REIMBURSEMENT", Const.TOGGLE_BULK_REIMBURSEMENT],
  ["BULK_UNARCHIVE", Const.TOGGLE_BULK_UNARCHIVE],
]);

export enum BulkActionsEntityState {
  PROCESSING = "PROCESSING",
  FAILED = "FAILED",
  PROCESSED_UNLOCK_FAILURE = "PROCESSED_UNLOCK_FAILURE",
  SUCCESS = "SUCCESS",
  CANCELLED = "CANCELLED",
}

export enum BulkActions {
  APPROVE = "APPROVE",
  MARK_AS_PERSONAL = "MARK_AS_PERSONAL",
  UNMARK_AS_PERSONAL = "UNMARK_AS_PERSONAL",
  ARCHIVE = "ARCHIVE",
  UNARCHIVE = "UNARCHIVE",
}

export type CreateBulkActionRequest = {
  action: "APPROVE" | "MARK_AS_PERSONAL" | "UNMARK_AS_PERSONAL" | "ARCHIVE";
  entities: string[];
};

export type GetBulkActionResponse = {
  ID: string;
  action: string;
  bulkEntityType: string;
  completedAtUnix: number;
  entities: Record<string, string>;
  entityType: string;
  startedAtUnix: number;
  stepFunctionExecutionARN: string;
  updatePayload: string;
  userID: string;
};

export type BulkActionInfo = {
  ID: string;
  PK: string;
  SK: string;
  action: string;
  bulkEntityType: string;
  entities: Record<string, string>;
  entityType: string;
  startedAtUnix: number;
  stepFunctionExecutionARN: string;
  updatePayload: string;
  userID: string;
  alias?: string;
  completedAtUnix?: number;
};
