import { BulkJobScope, type IBulkJobHandler } from "../types";

export const unarchiveExpense: IBulkJobHandler = {
  getOperationID: (operationData) => {
    return operationData.expenseID;
  },
  service: "expenses",
  method: "PUT",
  url: "/v3.0/{expenseID}/unarchive",
  prepareRequest: (request, operationData) => {
    request.pathParams = { expenseID: operationData.expenseID };
  },
  jobScope: BulkJobScope.org,
  maxConcurrentOperations: 1,
};
