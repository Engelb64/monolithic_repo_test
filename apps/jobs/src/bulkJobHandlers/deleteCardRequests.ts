import { BulkJobScope, type IBulkJobHandler } from "../types";

export const deleteCardRequests: IBulkJobHandler = {
  getOperationID: (operationData) => operationData.ID,
  service: "cards",
  method: "DELETE",
  url: "/v3.0/requests/{cardRequestID}",
  prepareRequest: (request, operationData) => {
    request.pathParams = { cardRequestID: operationData.ID };
  },
  jobScope: BulkJobScope.org,
  maxConcurrentOperations: 100,
  maxOperationsPerRecord: 1,
};
