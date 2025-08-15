import { Utils, type IContext, type ILambdaServiceRequest } from "@core/common";

export class ExpenseRequests {
  static deleteAllExpenses(orgID: string, ctx: IContext): ILambdaServiceRequest {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "DELETE",
      "/v3.0/cleanUp/{orgID}/private",
      ctx,
    );

    request.pathParams = { orgID };

    return request;
  }
}
