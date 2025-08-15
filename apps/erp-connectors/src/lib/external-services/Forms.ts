// TODO: This whole file should be moved into ../clients where it will replace the old Forms
// 		 file that's already there. The external_services directory should be removed since
//		 that's what clients is.

import type { IContext, Lambda } from "@core/common";

type IFieldValueBody = {
  externalID: string;
  isDeleted: boolean;
  name: string;
  ruleIDs?: string[];
};

export type IFieldValue = {
  ID: string;
} & IFieldValueBody;

export type IField = {
  ID: string;
  canBeUsedOn: string[];
  connectorDimension: string;
  connectorTypeCode: string;
  createdDateTime: string;
  creatorID: string;
  description: string;
  isDeleted: boolean;
  isUserDefined: boolean;
  name: string;
  property: string;
  uiType: string;
  updatedDateTime: string;
  useMultiSetMap: boolean;
};
export type IFieldInput = {
  connectorDimension: string;
  connectorTypeCode: string;
  description: string;
  name: string;
  uiType: string;
  useMultiSetMap: boolean;
  canBeUsedOn?: string[];
  values?: IFieldValueBody[];
};

const PATH_FIELDS = "/v3.0/fields";
const PATH_FIELD_VALUES = "/v3.0/fields/{fieldID}/values";
const PATH_FIELD_VALUES_SEARCH = "/v3.0/fields/{fieldID}/values/list";

export class Forms {
  ctx: IContext;
  lambdaFunction: string;
  request: new (
    fn: string,
    method: string,
    path: string,
    ctx: IContext,
  ) => Lambda.ILambdaServiceRequest;

  constructor(ctx: IContext) {
    this.ctx = ctx;
    this.lambdaFunction = `forms-v3-0-${ctx.env.toLocaleLowerCase()}`;
    // @ts-expect-error TS2322
    this.request = ctx.params.LambdaServiceRequest;
  }

  public async createField(newField: IFieldInput) {
    const request = new this.request(this.lambdaFunction, "POST", PATH_FIELDS, this.ctx);
    request.body = newField;

    return await request.send();
  }

  public async createFieldValues(fieldID: string, values: IFieldValueBody[]) {
    const request = new this.request(this.lambdaFunction, "POST", PATH_FIELD_VALUES, this.ctx);
    request.pathParams = { fieldID };
    request.body = { values };

    return await request.send();
  }

  public async getFieldsByDimension(dimension: string, typeCode) {
    const request = new this.request(this.lambdaFunction, "GET", PATH_FIELDS, this.ctx);
    const filter = `connectorDimension[eq]:${dimension};connectorTypeCode[eq]:${typeCode}`;
    const showdeleted = "true";
    request.queryParams = { filter, showdeleted };

    return await request.send();
  }

  public async getFormFieldValues(ID: string): Promise<IFieldValue[]> {
    const showdeleted = "true";
    const showhidden = "true"; // visibility rules can cause field values to not show up
    const limit = "1000";

    const queryParams: Record<string, string> = { showdeleted, showhidden, limit };
    const pathParams = { fieldID: ID };

    return await this.getAllFieldValues(pathParams, queryParams);
  }

  public async getFormFieldValuesByExternalIDs(
    ID: string,
    externalIDs: string[],
  ): Promise<IFieldValue[]> {
    const pathParams = { fieldID: ID };
    const requestBody: Record<string, string | string[] | boolean | number> = {
      showdeleted: true,
      showhidden: true,
      limit: 1000,
      externalids: externalIDs,
    };

    return await this.searchFieldValues(pathParams, requestBody);
  }

  public async updateFieldValues(fieldID: string, listItems: IFieldValueBody[]) {
    const request = new this.request(this.lambdaFunction, "PUT", PATH_FIELD_VALUES, this.ctx);
    request.pathParams = { fieldID };
    request.body = { listItems };

    return await request.send();
  }

  private async getAllFieldValues(
    pathParams: Record<string, string>,
    queryParams: Record<string, string>,
  ) {
    const items: IFieldValue[] = [];
    let results;

    do {
      const request = new this.request(this.lambdaFunction, "GET", PATH_FIELD_VALUES, this.ctx);

      request.queryParams = queryParams;
      request.pathParams = pathParams;

      results = await request.send();

      if (!Array.isArray(results.items)) {
        this.ctx.logger.error("Received an error from Forms Service", { error: request });

        throw new Error("An error occurred while getting field item values");
      }

      items.push(...results.items);

      queryParams.offset = results.pagination.offset;
    } while (results.pagination.next);

    return items;
  }

  private async searchFieldValues(
    pathParams: Record<string, string>,
    requestBody: Record<string, string | string[] | boolean | number>,
  ) {
    const body = requestBody;
    const items: IFieldValue[] = [];
    let results;

    do {
      const request = new this.request(
        this.lambdaFunction,
        "POST",
        PATH_FIELD_VALUES_SEARCH,
        this.ctx,
      );

      request.body = body;
      request.pathParams = pathParams;

      results = await request.send();

      if (!Array.isArray(results.items)) {
        this.ctx.logger.error("Received an error from Forms Service", { error: results });

        throw new Error("An error occurred while getting field item values");
      }

      items.push(...results.items);

      body.offset = results.pagination.offset;
    } while (results.pagination.next);

    return items;
  }
}
