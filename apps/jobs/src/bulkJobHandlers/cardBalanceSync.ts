import { BulkJobScope, type IBulkJobHandler } from "../types";

export const cardBalanceSync: IBulkJobHandler = {
  getOperationID: (operationData) => operationData.cardID,
  service: "cards",
  method: "GET",
  url: "/v3.0/{cardID}/spent",
  prepareRequest: (request, operationData) => {
    request.queryParams = {
      orgid: operationData.orgID,
    };

    request.pathParams = {
      cardID: operationData.cardID,
    };
  },
  jobScope: BulkJobScope.global,
  maxConcurrentOperations: 1,
  lambdaTimeout: 30000,
};
