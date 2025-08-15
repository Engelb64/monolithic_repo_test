import { Utils, type IContext, type IPaginatedResponse } from "@core/common";
import { ApiResponse } from "@core/service";

import type { ExpenseTypeRequestParams } from "./Types";

type IGLCode = {
  ID: string;
  code: string;
  isDelete: boolean;
  name: string;
};

export class ExpenseTypes {
  static async get(
    orgID: string,
    params: ExpenseTypeRequestParams,
    ctx: IContext,
  ): Promise<IExpenseType[]> {
    const expenseTypes = await ExpenseTypes.getExpenseTypesFromES(orgID, ctx, params);

    if (params.includeGLCodes) {
      const glCodes: IGLCode[] = await ExpenseTypes.getGLCodes(ctx, orgID);

      // augment with GL codes for return
      const GLCodeMap: Record<string, IGLCode> = glCodes.reduce(
        (acc, glCode) => ((acc[glCode.ID] = glCode), acc),
        {},
      );
      expenseTypes.forEach((expenseType) => {
        const glCode = GLCodeMap[expenseType.glCodeID];
        if (glCode) {
          expenseType.glCode = {
            ID: glCode.ID,
            name: glCode.name,
            code: glCode.code,
          };
        }
      });
    }

    ctx.logger.verbose("Returning expense types..", { expenseTypes });

    return params.sortByName
      ? expenseTypes.sort((item1, item2) => (item1.name || "").localeCompare(item2.name || ""))
      : expenseTypes;
  }

  static async getBatch(
    ctx: IContext,
    {
      orgID,
      expenseTypeIDs,
      params,
    }: {
      expenseTypeIDs: string[];
      orgID: string;
      params: ExpenseTypeRequestParams;
    },
  ): Promise<IExpenseType[]> {
    const allExpenseTypes = await ExpenseTypes.get(orgID, params, ctx);

    const matches: IExpenseType[] = [];

    allExpenseTypes.forEach((et: IExpenseType) => {
      if (expenseTypeIDs.includes(et.ID)) matches.push(et);
    });

    return matches;
  }

  static async getByID(orgID, expenseTypeID, ctx): Promise<IExpenseType> {
    const expenseTypes: any = await ExpenseTypes.get(
      orgID,
      {
        showDeleted: true,
        showHidden: true,
        includeGLCodes: true,
        sortByName: false,
      },
      ctx,
    );
    return expenseTypes.find((expenseType) => expenseType.ID === expenseTypeID);
  }

  static async getGLCodes(ctx: IContext, orgID: string): Promise<IGLCode[]> {
    const DEFAULT_LIMIT = 5000;
    ctx.logger.verbose("Getting GL codes");
    const request = Utils.getLambdaServiceRequest(
      "generalledger",
      3,
      0,
      "GET",
      "/v3.0/private",
      ctx,
    );
    request.queryParams = { limit: DEFAULT_LIMIT }; // CV3-5253 we need them all
    if (ctx.user.hasRole("CR")) {
      request.queryParams.orgid = orgID;
    }
    const response: IPaginatedResponse<IGLCode> = await request.send();
    if (response) {
      if (response.pagination?.next) {
        ctx.logger.warn(
          `Org with more than ${DEFAULT_LIMIT} GL codes will not see fully populated ExpenseTypes`,
        );
      }
      return response.items;
    } else {
      // @ts-expect-error TS2322
      return null;
    }
  }

  static async getExpenseTypesFromES(
    orgID: string,
    ctx: IContext,
    params: ExpenseTypeRequestParams,
  ): Promise<IExpenseType[]> {
    const DEFAULT_LIMIT = 5000;
    ctx.logger.verbose(`Getting Expense types from forms service... for org ${orgID}`);
    const request = Utils.getLambdaServiceRequest("forms", 3, 0, "GET", "/v3.0/values", ctx);
    request.queryParams = {
      limit: DEFAULT_LIMIT,
      property: "expenseTypeID",
      showdeleted: params.showDeleted.toString(),
      showhidden: params.showHidden.toString(),
    };
    if (params.visibilityRuleIDs) {
      request.queryParams.ruleids = params.visibilityRuleIDs;
    }
    if (ctx.user.hasRole("CR")) {
      request.queryParams.orgid = orgID;
    }
    ctx.logger.verbose(`getExpenseTypesFromES for orgID: ${ctx.user.orgID} queryParams`, {
      queryParams: request.queryParams,
    });
    const response = await request.send();
    if (response) {
      if (response.pagination?.next) {
        ctx.logger.warn(`Org with more than ${DEFAULT_LIMIT} expense types`);
      }
      return response.items ?? [];
    } else {
      return [];
    }
  }

  static async saveExpenseTypesToES(ctx: IContext, body): Promise<any> {
    const fieldID = await ExpenseTypes.getExpenseTypeFieldID(ctx);
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "POST",
      "/v3.0/fields/{fieldID}/values/private",
      ctx,
    );
    request.pathParams = { fieldID };
    request.body = {
      values: [body],
    };
    const response = await request.send();
    ctx.logger.verbose("Response from form service", { response });
    return response && response.length === 1
      ? ApiResponse.ok(response[0])
      : ApiResponse.invalidRequest("Something went wrong");
  }

  static async updateExpenseTypesInES(ctx: IContext, body, listItemID: string): Promise<any> {
    ctx.logger.verbose(`Updating expense type ${listItemID}`);
    const fieldID = await ExpenseTypes.getExpenseTypeFieldID(ctx);
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "PUT",
      "/v3.0/fields/{fieldID}/values/{listItemID}",
      ctx,
    );
    request.pathParams = { fieldID, listItemID };
    request.body = {
      ID: listItemID,
      ...body,
    };
    const response = await request.send();
    ctx.logger.verbose("Response from form service", { response });
    return response.ID
      ? ApiResponse.noContent()
      : ApiResponse.invalidRequest("The expense type cannot be updated");
  }

  static async markETAsDeletedInES(ctx, expenseTypeID) {
    const fieldID = await ExpenseTypes.getExpenseTypeFieldID(ctx);
    const request = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "PUT",
      "/v3.0/fields/{fieldID}/values/status",
      ctx,
    );
    request.pathParams = { fieldID };
    request.body = {
      listItemIDs: [expenseTypeID],
      isDeleted: true,
    };
    const response = await request.send();
    ctx.logger.verbose("Response from form service", { response });
    return ApiResponse.noContent();
  }

  static async getExpenseTypeFieldID(ctx) {
    ctx.logger.verbose("Getting Expense type field...");
    const request = Utils.getLambdaServiceRequest("forms", 3, 0, "GET", "/v3.0/fields", ctx);
    request.queryParams = {
      filter: "property[eq]:expenseTypeID",
    };
    const response = await request.send();
    if (!response || response.length === 0) {
      throw ApiResponse.notFound("Expense type field has not been found.");
    }

    return response[0].ID;
  }
}

export type IExpenseType = {
  ID: string;
  externalID: string;
  glCode: {
    ID: string;
    code: string;
    name: string;
  };
  // deprecated - use glCode.ID instead
  glCodeID: string;
  group: {
    ID: string;
    name: string;
  };
  isDeleted: boolean;
  name: string;
  parentID: string;
  // deprecated - Expense Types do not have children
  children?: IExpenseType[];
  mccs?: string[];
};
