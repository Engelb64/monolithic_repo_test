import { BulkJobScope, type IBulkJobHandler } from "../types";

export const cardsLimitChange: IBulkJobHandler = {
  getOperationID: (operationData) => operationData.ID,
  service: "cards",
  method: "PUT",
  url: "/v3.0/{cardID}/limit",
  prepareRequest: (request, operationData) => {
    request.pathParams = { cardID: operationData.ID };
    request.body = { limit: operationData.limit, changeMethod: "bulk action" };
  },
  jobScope: BulkJobScope.org,
  maxConcurrentOperations: 100,
  maxOperationsPerRecord: 1,
};
