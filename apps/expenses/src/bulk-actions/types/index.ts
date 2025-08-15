import type { Api, IContext } from "@core/common";

import * as Const from "../consts";

export const BulkActionToggleMap = new Map<string, string>([
  ["APPROVE", Const.TOGGLE_BULK_APPROVE],
  ["ARCHIVE", Const.TOGGLE_BULK_ARCHIVE],
  ["UNARCHIVE", Const.TOGGLE_BULK_UNARCHIVE],
  ["UNMARK_AS_PERSONAL", Const.TOGGLE_BULK_MARK_AS_NOT_PERSONAL],
  ["MARK_AS_PERSONAL", Const.TOGGLE_BULK_MARK_AS_PERSONAL],
  ["BULK_PRINT", Const.TOGGLE_BULK_PRINT],
  ["BULK_REIMBURSEMENT", Const.TOGGLE_BULK_REIMBURSEMENT],
]);

export enum BulkActionsEntityState {
  PROCESSING = "PROCESSING",
  FAILED = "FAILED",
  PROCESSED_UNLOCK_FAILURE = "PROCESSED_UNLOCK_FAILURE",
  SUCCESS = "SUCCESS",
  CANCELLED = "CANCELLED",
}

export enum BulkActionsInfoStatus {
  STARTED = "STARTED",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
  FAILED_TO_START = "FAILED_TO_START",
}

export enum BulkActions {
  APPROVE = "APPROVE",
  MARK_AS_PERSONAL = "MARK_AS_PERSONAL",
  UNMARK_AS_PERSONAL = "UNMARK_AS_PERSONAL",
  ARCHIVE = "ARCHIVE",
  UNARCHIVE = "UNARCHIVE",
}

export type CreateBulkActionRequest = {
  action: BulkActionsEntityState;
  entities: string[];
};

export type GetBulkActionResponse = {
  ID: string;
  action: string;
  bulkEntityType: string;
  completedAtUnix: number;
  entities: Record<string, BulkActionsEntityState>;
  entityType: string;
  executionID: string;
  startedAtUnix: number;
  updatePayload: string;
  userID: string;
};

export type GenerateBulkActionInfoRecordInput = {
  action: string;
  alias: string;
  ctx: IContext;
  entities: string[];
  executionID?: string;
  status?: BulkActionsInfoStatus;
};

type BulkActionInfoRestricted = {
  alias: string;
  executionID: string;
  updatePayload: string;
  completedAtUnix?: number;
};

export type BulkActionInfoRecord = {
  ID: string;
  PK: string;
  SK: string;
  action: string;
  bulkEntityType: string;
  entities: Record<string, BulkActionsEntityState>;
  entityType: string;
  orgID: string;
  startedAtUnix: number;
  status: BulkActionsInfoStatus;
  userID: string;
  alias?: string;
  completedAtUnix?: number;
  executionID?: string;
  updatePayload?: string;
};

export type BulkActionInfo = BulkActionInfoRecord & BulkActionInfoRestricted;

export type StepFunctionInput = {
  bulkActionInfoRecord: Record<string, any>;
  entityPayload: StepFunctionInputEntityPayload[];
  lambdaPayload: Record<string, any>;
  lambdas: {
    unlockSemaphoreLambdaArn: string;
    updateBulkActionInfoLambdaArn: string;
    updateEntityLambdaArn: string;
  };
  waitDurationSeconds: number;
};

export type StepFunctionInputEntityPayload = {
  pathParams: {
    expenseID: string;
  };
  queryParams: Record<string, unknown>;
  requestBody: Record<string, unknown>;
};

export type StartStepFunctionInput = {
  bulkActionInfoRecord: BulkActionInfoRecord;
  ctx: IContext;
  request: Api.IRequest;
};

export type StopStepFunctionInput = {
  executionID: string;
};

/**
 * DbEventName enum represents the type of events that can occur in DynamoDB.
 *
 * @enum {string}
 *
 * @property {string} INSERT - Represents an insert operation in DynamoDB.
 * @property {string} MODIFY - Represents a modify operation in DynamoDB.
 * @property {string} REMOVE - Represents a remove operation in DynamoDB.
 */
export enum DbEventName {
  INSERT = "INSERT",
  MODIFY = "MODIFY",
  REMOVE = "REMOVE",
}
