/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2023 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */
import { ApiResponse, RoleCode, type Api, type IContext, type IDependencies } from "@core/common";
import { LambdaApi } from "@core/service";

import packageJSON from "../package.json";
import { ExpensesClient } from "./ExpensesClient";
import { ToolsClient } from "./ToolsClient";

type IRequest = Api.IRequest;

/* istanbul ignore next */
export class API extends LambdaApi {
  constructor(dependencies: IDependencies) {
    super(packageJSON, dependencies);

    this.on(
      "POST",
      "/v3.0/spenddata",
      async function initSpendData(request: IRequest, ctx: IContext) {
        try {
          const orgID = API.getRequestedOrgID(request, ctx);
          if (!orgID) throw ApiResponse.parameterRequired("orgid");

          await ExpensesClient.deleteAll(orgID, ctx);

          //Get the JWT from the request so we can pass it on to the Tools service.
          const accessToken = API.getJWTFromRequest(request);
          if (!accessToken) throw new Error("Access token not found in request");

          const response = await ToolsClient.generateSyntheticExpenses(accessToken, orgID, ctx);
          if (response.status > 299) {
            //TODO: What do we do if the API call was unsuccessful?
          }

          return ApiResponse.noContent();
        } catch (error) {
          ctx.logger.error("Error while processing '/v3.0/spenddata'", { error });
          throw ApiResponse.serverError();
        }
      },
    );
  }

  static getJWTFromRequest(request: IRequest): string | undefined {
    const authorization = request.headers.Authorization || request.headers.authorization;
    if (!authorization) return;

    const [, jwt] = authorization.split(" ");

    return jwt;
  }

  static getRequestedOrgID(request: IRequest, ctx: IContext): string | undefined {
    const { orgID } = ctx.user;
    if (ctx.user?.hasRole(RoleCode.CR)) {
      ctx.logger.info("Endpoint invoked by CR...");
      return request.queryParams?.orgid;
    }

    return orgID;
  }
}
