import { BulkJobScope, type IBulkJobHandler } from "../types";

export const reimbursementRateChange: IBulkJobHandler = {
  getOperationID: (operationData) => operationData.ID,
  service: "expenses",
  method: "PUT",
  url: "/v3.0/{expenseID}",
  prepareRequest: (request, operationData) => {
    request.pathParams = { expenseID: operationData.ID };
    request.body = { amount: operationData.amount };
  },
  jobScope: BulkJobScope.org,
  maxConcurrentOperations: 1,
  getResponsePayload: (response) => ({
    ID: response.ID,
    responseTimeStamp: response.responseTimeStamp,
  }),
};
