import { BulkJobScope, type IBulkJobHandler } from "../types";

export const expensePolicyRun: IBulkJobHandler = {
  getOperationID: (operationData) => operationData.expenseID,
  service: "expenses",
  method: "POST",
  url: "/v3.0/{expenseID}/policyrun",
  prepareRequest: (request, operationData) => {
    request.pathParams = { expenseID: operationData.expenseID };
    request.queryParams = { clearcache: operationData.clearCache };
  },
  jobScope: BulkJobScope.none,
  maxConcurrentOperations: 1,
  maxOperationsPerRecord: 10,
  lambdaTimeout: 30000,
};

export const expensePolicyRunGlobal: IBulkJobHandler = {
  getOperationID: (operationData) => operationData.expenseID,
  service: "expenses",
  method: "POST",
  url: "/v3.0/{expenseID}/policyrun",
  prepareRequest: (request, operationData) => {
    request.pathParams = { expenseID: operationData.expenseID };
    request.queryParams = { clearcache: operationData.clearCache };
  },
  jobScope: BulkJobScope.org,
  maxConcurrentOperations: 1,
  maxOperationsPerRecord: 10,
  lambdaTimeout: 30000,
};
