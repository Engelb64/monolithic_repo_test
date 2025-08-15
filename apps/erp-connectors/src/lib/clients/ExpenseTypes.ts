import { getLambdaServiceRequest, type IContext } from "@core/common";

export const ExpenseTypes = {
  async getAll(ctx: IContext): Promise<Record<string, unknown>[]> {
    const request = getLambdaServiceRequest("expenses", 3, 0, "GET", "/v3.0/expensetypes", ctx);

    request.queryParams = {
      showdeleted: true,
      showhidden: true,
    };

    return await request.send();
  },
};
