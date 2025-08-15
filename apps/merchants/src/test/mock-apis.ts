import * as _ from "lodash";
import { expect } from "vitest";

import type { IMerchant, TPostMerchantQuery } from "@core/center-sdk";
import { RoleCode, type IContext, type IPaginatedResponse } from "@core/common";
import { type allMCCs, type MCC, type MCCGroups } from "@core/merchants-sdk";
import { Expect, testLog, type IApiCaller, type IApiRequest } from "@core/test-utils";

export class MerchantsApi {
  constructor(
    private ctx: IContext,
    private callAPI: IApiCaller,
  ) {}

  public async create({
    body,
    expectedStatusCode,
  }: {
    body: IApiRequest["body"];
    expectedStatusCode: number;
  }) {
    const request: IApiRequest = {
      httpMethod: "POST",
      url: "/v3.0",
      body,
      queryParams: {
        orgid: this.ctx.user.roles.includes(RoleCode.CR) ? this.ctx.user.orgID : undefined,
      },
    };

    const response = await this.callAPI<IMerchant>(request);
    try {
      expect(response.statusCode).to.equal(expectedStatusCode);
    } catch (err) {
      testLog(JSON.stringify({ request, response }, null, 2));
      throw err;
    }

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  public async search({
    body,
    expectedStatusCode,
    queryParams,
  }: {
    body: TPostMerchantQuery;
    expectedStatusCode: number;
    queryParams?: Record<string, unknown>;
  }) {
    const request: IApiRequest<TPostMerchantQuery> = {
      httpMethod: "POST",
      url: "/v3.0/search",
      body,
      queryParams: {
        ...queryParams,
        orgid: this.ctx.user.roles.includes(RoleCode.CR) ? this.ctx.user.orgID : undefined,
      },
    };

    const response = await this.callAPI<IPaginatedResponse<IMerchant>>(request);
    try {
      expect(response.statusCode).to.equal(expectedStatusCode);
    } catch (err) {
      testLog(JSON.stringify({ request, response }, null, 2));
      throw err;
    }
    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
    }

    return response;
  }

  async getByID(merchantID, expectedStatusCode) {
    const request: IApiRequest = {
      httpMethod: "GET",
      url: "/v3.0/{merchantID}",
      pathParams: { merchantID },
      queryParams: {
        orgid: this.ctx.user.roles.includes(RoleCode.CR) ? this.ctx.user.orgID : undefined,
      },
    };

    const response = await this.callAPI<IMerchant>(request);
    try {
      expect(response.statusCode).to.equal(expectedStatusCode);
    } catch (err) {
      testLog(JSON.stringify({ request, response }, null, 2));
      throw err;
    }

    if (expectedStatusCode === 200) {
      expect(response.body).to.exist;
      expect(response.body?.ID).to.equal(merchantID);
    }

    return response;
  }

  public async getAll({
    limit,
    offset,
    prefix,
    mcc,
    searchAll = false,
    keywords = undefined,
    expectedStatusCode = 200,
  }: {
    expectedStatusCode?: number;
    keywords?: string[];
    limit?: number;
    mcc?: string;
    offset?: string;
    prefix?: string;
    searchAll?: boolean;
  }) {
    const request: IApiRequest = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: _.omitBy(
        {
          limit,
          offset,
          mcc,
          prefix,
          search_all: searchAll ? "true" : undefined,
          keywords: keywords ? keywords.join(",") : undefined,
          // orgid is required for CR requests
          orgid: this.ctx.user.roles.includes(RoleCode.CR) ? this.ctx.user.orgID : undefined,
        },
        _.isNil,
      ),
    };

    const response = await this.callAPI<IPaginatedResponse<IMerchant>>(request);
    try {
      expect(response.statusCode).to.equal(expectedStatusCode);
    } catch (err) {
      testLog(JSON.stringify({ request, response }, null, 2));
      throw err;
    }

    if (expectedStatusCode === 200) {
      Expect.exists(response.body?.items);
    }

    return response;
  }

  public async getMCCs({ expectedStatusCode = 200 }: { expectedStatusCode?: number }) {
    const request: IApiRequest = {
      httpMethod: "GET",
      url: "/v3.0/mcc",
    };

    const response = await this.callAPI<typeof allMCCs>(request);
    try {
      expect(response.statusCode).to.equal(expectedStatusCode);
    } catch (err) {
      testLog(JSON.stringify({ request, response }, null, 2));
      throw err;
    }

    return response;
  }

  public async getMCC({
    mcc,
    expectedStatusCode = 200,
  }: {
    mcc: string;
    expectedStatusCode?: number;
  }) {
    const request: IApiRequest = {
      httpMethod: "GET",
      url: "/v3.0/mcc/{mcc}",
      pathParams: { mcc },
    };

    const response = await this.callAPI<MCC>(request);
    try {
      expect(response.statusCode).to.equal(expectedStatusCode);
    } catch (err) {
      testLog(JSON.stringify({ request, response }, null, 2));
      throw err;
    }

    return response;
  }

  public async getMCCGroups({ expectedStatusCode = 200 }: { expectedStatusCode?: number }) {
    const request: IApiRequest = {
      httpMethod: "GET",
      url: "/v3.0/mcc/groups",
    };

    const response = await this.callAPI<typeof MCCGroups>(request);
    try {
      expect(response.statusCode).to.equal(expectedStatusCode);
    } catch (err) {
      testLog(JSON.stringify({ request, response }, null, 2));
      throw err;
    }

    return response;
  }
}
