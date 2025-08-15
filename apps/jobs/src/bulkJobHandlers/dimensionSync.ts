import { BulkJobScope, type IBulkJobHandler } from "../types";

export const dimensionSync: IBulkJobHandler = {
  getOperationID: (operationData, ctx) => {
    ctx.user.orgID = operationData.orgID;
    return `${operationData.orgID}-${operationData.dimensionType}`;
  },
  service: "erpconnectors",
  method: "POST",
  url: "/v3.0/dimensions/{dimensionType}",
  prepareRequest: (request, operationData) => {
    request.pathParams = { dimensionType: operationData.dimensionType };
  },
  jobScope: BulkJobScope.org,
  maxConcurrentOperations: 1,
  maxOperationsPerRecord: 10,
};
