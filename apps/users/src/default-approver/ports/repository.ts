import { type DefaultApprover } from "@core/center-sdk";

import { type GetDefaultApproverInput } from "../adapters/repositories/dynamodb/defaultApprover";

/**
 * `IRepository` provides an abstraction over a data repository,
 * offering methods to update information related to default approvers.
 */
export type IRepository = {
  /**
   * Creates default approver in the repository.
   *
   * @param DefaultApprover - The request for updating default approver record.
   * @returns A promise that resolves to the updated `DefaultApprover` object.
   */
  createDefaultApprover: (request: DefaultApprover) => Promise<DefaultApprover>;

  getCurrentDefaultApproverRecord: ({
    orgID,
    userID,
  }: GetDefaultApproverInput) => Promise<DefaultApprover | null>;

  getCurrentManualDefaultApproverRecord: ({
    orgID,
    userID,
  }: GetDefaultApproverInput) => Promise<DefaultApprover | null>;

  getPendingScheduleDefaultApproverRecords: ({
    orgID,
    userID,
  }: GetDefaultApproverInput) => Promise<DefaultApprover[]>;

  /**
   * Add "Delete" default approver to transaction.
   *
   * @param DefaultApprover - The request for updating default approver record.
   * @returns return the TransactionBuilder.
   */
  transactionDelete: (item: DefaultApprover) => DefaultApprover;

  /**
   * Get items for default approver transaction to db.
   *
   * @returns return the TransactionBuilder.
   */
  transactionGetItems: () => DefaultApprover[];

  /* Add "Put" default approver to transaction.
   *
   * @param DefaultApprover - The request for updating default approver record.
   * @returns return the TransactionBuilder.
   */
  transactionPut: (item: DefaultApprover) => DefaultApprover;

  /**
   * Write default approver transaction to db.
   *
   * @returns return the TransactionBuilder.
   */
  transactionWrite: () => Promise<void>;

  /**
   * Updates default approver in the repository.
   *
   * @param DefaultApprover - The request for updating default approver record.
   * @returns A promise that resolves to the updated `DefaultApprover` object.
   */
  updateDefaultApprover: (request: DefaultApprover) => Promise<DefaultApprover>;

  /**
   * Updates a default approver record in DynamoDB from PENDING to PROCESSED status.
   * @param defaultApproverRecord - The default approver record to be created.
   * @returns A Promise that resolves to the created default approver record.
   */
  updateDefaultApproverStatusToProcessed: (
    defaultApprover: DefaultApprover,
  ) => Promise<DefaultApprover>;
};
