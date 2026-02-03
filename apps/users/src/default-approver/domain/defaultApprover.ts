import { type DefaultApprover } from "@core/center-sdk";

export type DefaultApproverScheduleInput = DefaultApprover & {
  effectiveDate: string;
};

/**
 * Event structure received by the Lambda function for updating default approver.
 *
 * @interface
 * @property {string} userID - The identifier for the user who updated the default approver.
 * @property {string} orgID - The identifier for the organization within which the default approver change takes place.
 * @property {DefaultApproverStatus} status - A status of Default Approver Record.
 */
export type DefaultApproverUpsertRequest = {
  defaultApprover: UserDefaultApprover;
  orgID: string;
  userID: string;
};

type DefaultApproverBulkUpdateRequestItem = {
  approverID: string;
  approverName: string;
  schedule: Schedule[];
  userID: string;
};

/**
 * Default Approver Bulk Update Request.
 *
 * @interface
 * @property {string} items - The identifier for the user who updated the default approver.
 * @property {DefaultApproverStatus} status - A status of Default Approver Record.
 */
export type DefaultApproverBulkUpdateRequest = {
  items: DefaultApproverBulkUpdateRequestItem[];
};

export type UserDefaultApprover = {
  defaultApproverID: string | null;
  userID: string;
  approverName?: string;
  schedule?: Schedule[];
};

export type Schedule = {
  defaultApproverID: string | null;
  effectiveDate: string;
  fromEffectiveDate: boolean;
  ID?: string;
  approverName?: string;
};

export type DefaultApproverEventBridgeSQSMessage = {
  record: unknown;
};
