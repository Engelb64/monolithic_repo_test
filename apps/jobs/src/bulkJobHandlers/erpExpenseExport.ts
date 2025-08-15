import { BulkJobScope, type IBulkJobHandler } from "../types";

export const erpExpenseExport: IBulkJobHandler = {
  getOperationID: (operationData) => operationData.expenseID,
  service: "erpconnectors",
  method: "POST",
  url: "/v3.0/changeset",
  prepareRequest: (request, operationData) => {
    request.body = operationData;
  },
  jobScope: BulkJobScope.org,
  maxConcurrentOperations: 1,
  lambdaMaxRetries: 0, // no retry, it can cause duplicate expenses in the customer's ERP
  // 15 minutes — if it times out erp connectors is still running, it can create a race condition,
  // so it's important to give it a safe amount of time.
  lambdaTimeout: 60_000 * 15,
  // Expense objects can get large, so keep an eye on batch size to avoid creating records
  // too large for DynamoDB to store.
  maxOperationsPerRecord: 100,
};
