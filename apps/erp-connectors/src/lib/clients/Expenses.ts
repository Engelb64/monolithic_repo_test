import _ from "lodash";

import type { IExpense, IExpenseForExport } from "@core/center-sdk";
import {
  getLambdaServiceRequest,
  Time,
  type IContext,
  type IPaginatedResponse,
} from "@core/common";

export type SyncErrors = {
  errors: string[];
  splitsErrors: Record<string, string[]>;
};

type GetPageInput = {
  expenseStatusCodes: string[];
  fromDateTime: string;
  toDateTime: string;
  forExport?: boolean;
  limit?: number;
  offset?: string;
};

type GetAllInput = {
  expenseStatusCodes: string[];
  fromDateTime: string;
  toDateTime: string;
  forExport?: boolean;
  limit?: number;
};

export const Expenses = {
  async archive(expenseID: string, ctx: IContext): Promise<void> {
    try {
      const status = await Expenses.setStatus(expenseID, "readyToPost", ctx);
      ctx.logger.verbose("Expense archived successfully.");

      return status;
    } catch (error) {
      ctx.logger.error("Error while archiving expense.", { error });
    }
  },

  /**
   * This function, and underlying API call, is saying "Get me N number of expenses, starting at ID foo,
   * where the date is between A and B, and it's status is one of the values in expenseStatusCodes".
   *
   * Note: return type will be IExpenseForExport if forExport is true, otherwise IExpense
   */
  async getPage<T extends IExpense | IExpenseForExport = IExpense>(
    ctx: IContext,
    { forExport, fromDateTime, toDateTime, expenseStatusCodes, offset, limit }: GetPageInput,
  ): Promise<IPaginatedResponse<T>> {
    const request = getLambdaServiceRequest("expenses", 3, 0, "GET", "/v3.0", ctx);
    request.queryParams = {
      filter: `status[eq]:${expenseStatusCodes
        .toString()
        .trim()};postedDateTime[range]:${fromDateTime},${toDateTime};isTransactionSettled[eq]:true`,
    };
    if (forExport) {
      request.queryParams.forexport = "true";
    }
    if (limit) {
      request.queryParams.limit = limit;
    }
    if (offset) {
      request.queryParams.offset = offset;
    }

    return await request.send();
  },

  /**
   * Note: return type will be IExpenseForExport if forExport is true, otherwise IExpense
   */
  async getAll<T extends IExpense | IExpenseForExport = IExpense>(
    ctx: IContext,
    { forExport, fromDateTime, toDateTime, expenseStatusCodes, limit = 500 }: GetAllInput,
  ): Promise<T[]> {
    const results: T[] = [];
    let offset: string | undefined;
    let page = 0;

    let moreToGet = true;
    while (moreToGet) {
      const response = await Expenses.getPage<T>(ctx, {
        forExport,
        fromDateTime,
        toDateTime,
        expenseStatusCodes,
        offset,
        limit,
      });

      if (response.items.length !== 0) {
        results.push(...response.items);
      }

      page++;
      offset = response?.pagination?.offset ?? undefined;
      if (response.pagination.pages === page || !offset) {
        moreToGet = false;
      }
    }
    return results;
  },

  async setStatus(expenseID: string, status: string, ctx: IContext): Promise<void> {
    const request = getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "PUT",
      "/v3.0/{expenseID}/status",
      ctx,
    );

    request.pathParams = { expenseID };
    request.body = { status };
    await request.send();
  },

  async updateExportStatus(
    ctx: IContext,
    { expenseID, allErrors }: { allErrors: SyncErrors; expenseID: string },
  ): Promise<void> {
    const request = getLambdaServiceRequest("expenses", 3, 0, "PUT", "/v3.0/{expenseID}", ctx);

    request.pathParams = { expenseID };
    _.set(request, "body.exportInfo", {
      errors: allErrors.errors,
      splitsErrors: allErrors.splitsErrors,
      exportDateTime: Time.now(),
    });
    await request.send();
  },
};
