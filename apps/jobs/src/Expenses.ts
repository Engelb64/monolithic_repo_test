import { Utils, type IContext } from "@core/common";

import moment = require("moment");

type GetExpensesInput = {
  days: number;
  expenseidsonly: boolean;
  orgID: string;
  status: string;
  filter?: string;
};

export class Expenses {
  static async getExpenses(
    ctx: IContext,
    { orgID, days, expenseidsonly, status, filter }: GetExpensesInput,
  ): Promise<any> {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "GET",
      "/v3.0/search/{orgID}/private",
      ctx,
    );

    const startDate = moment().utc().subtract(days, "days").format();
    const endDate = moment().utc().format();

    request.queryParams = {
      limit: -1,
      status,
      expenseidsonly,
      daterange: `${startDate},${endDate}`,
      filter,
    };
    request.pathParams = { orgID };
    const expenseObjectsOrIDs = await request.send();
    if (expenseObjectsOrIDs.length > 0) {
      ctx.logger.verbose(
        `Get all Expenses response received for orgID: ${orgID}`,
        `${expenseObjectsOrIDs.length} expense(s)`,
      );
      return expenseObjectsOrIDs;
    } else {
      return null;
    }
  }

  static async getExpensePolicyForm(expenseID: string, ctx: IContext): Promise<any> {
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "POST",
      "/v3.0/expense/evaluation",
      ctx,
    );

    request.queryParams = { expenseid: expenseID };
    const policyForm = await request.send();
    return policyForm;
  }
}
