import { BulkJobScope, type IBulkJobHandler } from "../types";

export const cardsChangeStatus: IBulkJobHandler = {
  getOperationID: (operationData) => operationData.ID,
  service: "cards",
  method: "PUT",
  url: "/v3.0/{cardID}/status",
  prepareRequest: (request, operationData) => {
    request.pathParams = { cardID: operationData.ID };
    request.body = {
      statusCode: operationData.statusCode,
      isAdminLocked: operationData.isAdminLocked,
    };
  },
  jobScope: BulkJobScope.org,
  maxConcurrentOperations: 100,
  maxOperationsPerRecord: 1,
};
