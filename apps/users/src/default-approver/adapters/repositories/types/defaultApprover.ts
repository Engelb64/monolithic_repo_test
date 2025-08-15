import { type DefaultApprover } from "@core/center-sdk";

import type { BaseEntity, DynamoRecord, DynamoRecordGSI1 } from "./base";

export const DEFAULT_APPROVER_ENTITY_TYPE = "DEFAULT_APPROVER";
export const DEFAULT_APPROVER_USERID_KEY_CONST = "USERID";
export const DEFAULT_APPROVER_ID_KEY_CONST = "ID";
export const DEFAULT_APPROVER_STATUS_KEY_CONST = "STATUS";
export const DEFAULT_APPROVER_UPDATED_AT_KEY_CONST = "UPDATEDDATE";

export const DEFAULT_APPROVER_EFFECTIVE_DATE_KEY_CONST = "EFFECTIVEDATE";

export type DefaultApproverRecord = DefaultApprover & DynamoRecord & DynamoRecordGSI1 & BaseEntity;
