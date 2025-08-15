import { BulkJobScope, type IBulkJobHandler } from "../types";

export const notificationCheck: IBulkJobHandler = {
  getOperationID: (operationData) => operationData.orgID,
  service: "notifications",
  method: "POST",
  url: "/v3.0/sending/private",
  prepareRequest: (request, operationData) => {
    request.queryParams = {
      orgid: operationData.orgID,
    };

    if (operationData.types) {
      request.body = {
        types: operationData.types,
      };
    }
  },
  jobScope: BulkJobScope.global,
  maxConcurrentOperations: 10,
};
