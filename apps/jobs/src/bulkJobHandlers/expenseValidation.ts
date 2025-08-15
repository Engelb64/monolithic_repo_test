import { BulkJobScope, type IBulkJobHandler } from "../types";

export const expenseValidation: IBulkJobHandler = {
  getOperationID: (operationData) => operationData.orgID,
  service: "utils",
  method: "POST",
  url: "/v3.0/validation/expenses/{orgID}",
  prepareRequest: (request, operationData, ctx) => {
    ctx.user.orgID = operationData.orgID;
    request.pathParams = operationData;
  },
  jobScope: BulkJobScope.global,
  maxConcurrentOperations: 1,
};
